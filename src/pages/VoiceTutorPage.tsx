import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  BookOpen,
  Clock,
  GraduationCap,
  History,
  Languages,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { AppSelect } from '../components/CustomSelect';
import { VoiceAudioEngine, formatMicPermissionError } from '../lib/voiceAudio';
import {
  fetchVoicePresets,
  fetchVoiceStatus,
  requestVoiceSessionTicket,
} from '../lib/voiceApi';
import {
  createVoiceSessionRecord,
  deleteAllVoiceSessions,
  deleteVoiceSessionRecord,
  listVoiceSessions,
  listVoiceTurns,
  saveVoiceTurnRecord,
  updateVoiceSessionStats,
  type VoiceSessionRecord,
  type VoiceTurnRecord,
} from '../lib/voiceDb';
import {
  FALLBACK_VOICE_PRESETS,
  VOICE_EDUCATION_LEVELS,
  VOICE_LANGUAGES,
  VOICE_LEARNING_MODES,
  VOICE_SPEED_OPTIONS,
  VOICE_SUBJECTS,
  resolveVoiceWsUrl,
  type VoiceEducationLevelId,
  type VoiceLanguageCode,
  type VoiceLearningModeId,
  type VoicePresetDef,
  type VoiceServerMessage,
  type VoiceStatusResponse,
  type VoiceTranscriptTurn,
} from '../shared/voiceTutorTypes';
import { isLikelyStaticHost } from '../shared/apiBase';
import {
  buildLocalVoiceReply,
  getBrowserVoiceGreeting,
  type LocalVoiceQuizState,
} from '../shared/offlineVoiceTutor';

type SessionPhase = 'idle' | 'connecting' | 'listening' | 'speaking' | 'muted' | 'reconnecting' | 'error';

function formatClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function makeTurnId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function appendTranscriptText(prev: string, incoming: string): string {
  if (!prev) return incoming.trimStart();
  if (!incoming) return prev;
  const needsSpace =
    !/\s$/.test(prev) &&
    !/^[\s.,!?;:)'"\]]/.test(incoming);
  return needsSpace ? `${prev} ${incoming}` : `${prev}${incoming}`;
}

function mapDefaultEducationLevel(raw?: string): VoiceEducationLevelId {
  if (!raw) return 'S1–S4';
  if (/^P[1-4]/i.test(raw)) return 'P1–P4';
  if (/^P[5-7]/i.test(raw)) return 'P5–P7';
  if (/^S[5-6]/i.test(raw)) return 'S5–S6';
  return 'S1–S4';
}

export function VoiceTutorPage() {
  const { user, profile, signingIn, signInWithGoogle } = useAuth();

  // Configuration state
  const [mode, setMode] = useState<VoiceLearningModeId>('student_tutor');
  const [subject, setSubject] = useState<string>('Mathematics');
  const [educationLevel, setEducationLevel] = useState<VoiceEducationLevelId>(() =>
    mapDefaultEducationLevel(profile?.classLevel)
  );
  const [language, setLanguage] = useState<VoiceLanguageCode>('en');
  const [voiceName, setVoiceName] = useState<string>('Zephyr');
  const [speed, setSpeed] = useState<number>(1.0);
  const [voices, setVoices] = useState<VoicePresetDef[]>(FALLBACK_VOICE_PRESETS);
  const [saveTranscript, setSaveTranscript] = useState<boolean>(true);
  const [showControlsDrawer, setShowControlsDrawer] = useState<boolean>(false);

  // Live session state
  const [phase, setPhase] = useState<SessionPhase>('idle');
  const [backendStatus, setBackendStatus] = useState<VoiceStatusResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [browserVoiceMode, setBrowserVoiceMode] = useState<boolean>(false);
  const [micMuted, setMicMuted] = useState<boolean>(false);
  const [aiSpeaking, setAiSpeaking] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [expiryWarningSec, setExpiryWarningSec] = useState<number | null>(null);
  const [textInput, setTextInput] = useState<string>('');
  const [waveformBars, setWaveformBars] = useState<number[]>(() => new Array<number>(28).fill(0.1));

  // Live transcript & saved history state
  const [transcript, setTranscript] = useState<VoiceTranscriptTurn[]>([]);
  const [activeTab, setActiveTab] = useState<'transcript' | 'history'>('transcript');
  const [historySessions, setHistorySessions] = useState<VoiceSessionRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [selectedHistorySession, setSelectedHistorySession] = useState<VoiceSessionRecord | null>(null);
  const [selectedHistoryTurns, setSelectedHistoryTurns] = useState<VoiceTurnRecord[]>([]);
  const [loadingTurns, setLoadingTurns] = useState<boolean>(false);
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);

  // Refs for real-time audio/WS callbacks (never stale closures)
  const audioRef = useRef<VoiceAudioEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<number | null>(null);
  const pingRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const sessionStartedAtRef = useRef<number>(0);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const currentUserTurnIdRef = useRef<string | null>(null);
  const currentAssistantTurnIdRef = useRef<string | null>(null);
  const currentUserTextRef = useRef<string>('');
  const currentAssistantTextRef = useRef<string>('');
  const firestoreSessionIdRef = useRef<string | null>(null);
  const persistedTurnCountRef = useRef<number>(0);
  const saveTranscriptRef = useRef<boolean>(saveTranscript);
  const userEndedRef = useRef<boolean>(false);
  const phaseRef = useRef<SessionPhase>(phase);
  const aiSpeakingRef = useRef<boolean>(aiSpeaking);
  const micMutedRef = useRef<boolean>(micMuted);
  const userRef = useRef(user);
  const speedRef = useRef(speed);
  const transcriptLengthRef = useRef(0);
  const browserVoiceModeRef = useRef(false);
  const browserQuizRef = useRef<LocalVoiceQuizState | null>(null);
  const recognitionRef = useRef<{ start: () => void; stop: () => void; abort?: () => void } | null>(null);
  const browserWaveTimerRef = useRef<number | null>(null);

  saveTranscriptRef.current = saveTranscript;
  phaseRef.current = phase;
  aiSpeakingRef.current = aiSpeaking;
  micMutedRef.current = micMuted;
  userRef.current = user;
  speedRef.current = speed;
  transcriptLengthRef.current = transcript.length;
  browserVoiceModeRef.current = browserVoiceMode;

  const activeModeDef = useMemo(
    () => VOICE_LEARNING_MODES.find((m) => m.id === mode) ?? VOICE_LEARNING_MODES[0],
    [mode]
  );
  const activeLanguageDef = useMemo(
    () => VOICE_LANGUAGES.find((l) => l.code === language) ?? VOICE_LANGUAGES[0],
    [language]
  );

  const isSessionActive =
    phase === 'connecting' ||
    phase === 'listening' ||
    phase === 'speaking' ||
    phase === 'muted' ||
    phase === 'reconnecting';

  // Auto-sync user education level when profile loads (only while idle)
  useEffect(() => {
    if (profile?.classLevel && phase === 'idle') {
      setEducationLevel(mapDefaultEducationLevel(profile.classLevel));
    }
    if (profile?.role === 'teacher' && phase === 'idle') {
      setEducationLevel('Teacher');
    }
  }, [profile?.classLevel, profile?.role, phase]);

  // Check backend availability & load dynamic voices
  useEffect(() => {
    const ac = new AbortController();
    fetchVoiceStatus(ac.signal).then((st) => setBackendStatus(st));
    return () => ac.abort();
  }, []);

  useEffect(() => {
    if (!user) return;
    const ac = new AbortController();
    fetchVoicePresets(ac.signal).then((list) => {
      setVoices(list);
      if (list.length > 0 && !list.some((v) => v.id === voiceName)) {
        setVoiceName(list[0].id);
      }
    });
    return () => ac.abort();
  }, [user]);

  // Scroll transcript to latest turn
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [transcript]);

  // Load saved text history
  const refreshHistory = useCallback(async () => {
    const activeUser = userRef.current;
    if (!activeUser || !activeUser.emailVerified) {
      setHistorySessions([]);
      return;
    }
    setHistoryLoading(true);
    try {
      const list = await listVoiceSessions(activeUser.uid, 30);
      setHistorySessions(list);
    } catch {
      // Quietly keep existing list if temporarily offline
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user && activeTab === 'history') {
      void refreshHistory();
    }
  }, [user, activeTab, refreshHistory]);

  // Flush an active partial turn to Firestore (text only — never audio)
  const flushTurnToFirestore = useCallback(async (role: 'user' | 'assistant') => {
    const text = (role === 'user' ? currentUserTextRef.current : currentAssistantTextRef.current).trim();
    if (role === 'user') {
      currentUserTurnIdRef.current = null;
      currentUserTextRef.current = '';
    } else {
      currentAssistantTurnIdRef.current = null;
      currentAssistantTextRef.current = '';
    }
    if (!text) return;

    // Finalize partial flag in UI
    setTranscript((prev) =>
      prev.map((item) => (item.isPartial && item.role === role ? { ...item, isPartial: false } : item))
    );

    const activeUser = userRef.current;
    const sessionId = firestoreSessionIdRef.current;
    if (!activeUser || !activeUser.emailVerified || !sessionId || !saveTranscriptRef.current) {
      return;
    }
    try {
      const savedId = await saveVoiceTurnRecord(activeUser.uid, sessionId, { role, text });
      if (savedId) {
        persistedTurnCountRef.current += 1;
        const durationSec = Math.max(
          0,
          Math.round((Date.now() - sessionStartedAtRef.current) / 1000)
        );
        await updateVoiceSessionStats(sessionId, {
          durationSec,
          turnCount: persistedTurnCountRef.current,
          ...(role === 'user' && persistedTurnCountRef.current === 1
            ? { title: text.slice(0, 72) }
            : {}),
        });
      }
    } catch {
      // Never interrupt a live voice conversation if background history save fails
    }
  }, []);

  const stopLoops = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (pingRef.current !== null) {
      window.clearInterval(pingRef.current);
      pingRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const cleanupSession = useCallback(
    async (opts?: { notifyServer?: boolean; nextPhase?: SessionPhase; message?: string }) => {
      stopLoops();
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        if (opts?.notifyServer && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'end' }));
          } catch {
            // Ignore close send failures
          }
        }
        try {
          ws.close();
        } catch {
          // Ignore close errors
        }
      }

      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort?.();
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors
        }
        recognitionRef.current = null;
      }
      if (browserWaveTimerRef.current !== null) {
        window.clearInterval(browserWaveTimerRef.current);
        browserWaveTimerRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore synth cancel errors
        }
      }
      browserVoiceModeRef.current = false;
      browserQuizRef.current = null;
      setBrowserVoiceMode(false);

      if (audioRef.current) {
        audioRef.current.dispose();
        audioRef.current = null;
      }

      await flushTurnToFirestore('user');
      await flushTurnToFirestore('assistant');

      const sessionId = firestoreSessionIdRef.current;
      if (sessionId && saveTranscriptRef.current && userRef.current?.emailVerified) {
        const durationSec = sessionStartedAtRef.current
          ? Math.max(0, Math.round((Date.now() - sessionStartedAtRef.current) / 1000))
          : 0;
        updateVoiceSessionStats(sessionId, {
          durationSec,
          turnCount: persistedTurnCountRef.current,
        }).catch(() => {});
      }
      firestoreSessionIdRef.current = null;
      sessionStartedAtRef.current = 0;

      setAiSpeaking(false);
      setMicMuted(false);
      setExpiryWarningSec(null);
      setWaveformBars(new Array<number>(28).fill(0.1));
      setPhase(opts?.nextPhase ?? 'idle');
      if (opts?.message) setNoticeMsg(opts.message);
    },
    [flushTurnToFirestore, stopLoops]
  );

  // Guaranteed cleanup on unmount or tab backgrounding cleanup for pagehide
  useEffect(() => {
    const onPageHide = () => {
      if (wsRef.current || audioRef.current) {
        void cleanupSession({ notifyServer: true });
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      void cleanupSession({ notifyServer: true });
    };
  }, [cleanupSession]);

  // Waveform animation loop reading real AnalyserNode levels
  const startWaveformLoop = useCallback(() => {
    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    let lastDraw = 0;
    const tick = (now: number) => {
      if (now - lastDraw >= 55) {
        lastDraw = now;
        const engine = audioRef.current;
        if (engine) {
          const drawMode = aiSpeakingRef.current ? 'ai' : 'user';
          setWaveformBars(engine.getWaveformLevels(drawMode, 28));
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, []);

  // Upsert streaming transcript text cleanly
  const appendTurnDelta = useCallback((role: 'user' | 'assistant', chunk: string) => {
    const textRef = role === 'user' ? currentUserTextRef : currentAssistantTextRef;
    const idRef = role === 'user' ? currentUserTurnIdRef : currentAssistantTurnIdRef;
    textRef.current = appendTranscriptText(textRef.current, chunk);

    if (!idRef.current) {
      const newId = makeTurnId(role === 'user' ? 'u' : 'a');
      idRef.current = newId;
      const newTurn: VoiceTranscriptTurn = {
        id: newId,
        role,
        text: textRef.current,
        timestampMs: Date.now(),
        isPartial: true,
      };
      setTranscript((prev) => [...prev, newTurn]);
    } else {
      const targetId = idRef.current;
      const latestText = textRef.current;
      setTranscript((prev) =>
        prev.map((item) =>
          item.id === targetId ? { ...item, text: latestText, isPartial: true } : item
        )
      );
    }
  }, []);

  const startBrowserRecognition = useCallback(
    (onSpeech: (text: string) => void) => {
      const win = window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
          onerror: ((ev: { error?: string }) => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
          abort: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
          onerror: ((ev: { error?: string }) => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
          abort: () => void;
        };
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!SpeechRec) {
        setNoticeMsg(
          'Browser dictation is not available on this device — type your question below and the tutor will answer aloud!'
        );
        return false;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
      }
      try {
        const rec = new SpeechRec();
        rec.lang = language === 'sw' ? 'sw-KE' : language === 'lg' ? 'en-UG' : 'en-GB';
        rec.continuous = false;
        rec.interimResults = false;
        rec.onresult = (ev) => {
          let spoken = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            if (ev.results[i]?.isFinal) {
              spoken += ` ${ev.results[i][0]?.transcript || ''}`;
            }
          }
          const clean = spoken.trim();
          if (clean) onSpeech(clean);
        };
        rec.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setMicMuted(true);
            setPhase('muted');
            setNoticeMsg('Microphone access was blocked. Allow microphone permission or type below.');
          }
        };
        rec.onend = () => {
          if (
            browserVoiceModeRef.current &&
            !userEndedRef.current &&
            !micMutedRef.current &&
            !aiSpeakingRef.current
          ) {
            window.setTimeout(() => {
              if (
                browserVoiceModeRef.current &&
                !userEndedRef.current &&
                !micMutedRef.current &&
                !aiSpeakingRef.current
              ) {
                try {
                  rec.start();
                } catch {
                  // Ignore duplicate start race
                }
              }
            }, 250);
          }
        };
        recognitionRef.current = rec;
        rec.start();
        return true;
      } catch {
        setNoticeMsg('Tap Unmute or type your question below to talk with Browser Voice Practice Mode.');
        return false;
      }
    },
    [language]
  );

  const speakBrowserText = useCallback(
    (text: string, onResumeListen: () => void) => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
      }
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setAiSpeaking(false);
        setPhase(micMutedRef.current ? 'muted' : 'listening');
        onResumeListen();
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = speedRef.current;
      utter.lang = language === 'sw' ? 'sw-KE' : language === 'lg' ? 'en-UG' : 'en-GB';
      utter.onstart = () => {
        setAiSpeaking(true);
        if (browserVoiceModeRef.current && !userEndedRef.current) setPhase('speaking');
      };
      utter.onend = () => {
        setAiSpeaking(false);
        if (browserVoiceModeRef.current && !userEndedRef.current) {
          setPhase(micMutedRef.current ? 'muted' : 'listening');
          onResumeListen();
        }
      };
      utter.onerror = () => {
        setAiSpeaking(false);
        if (browserVoiceModeRef.current && !userEndedRef.current) {
          setPhase(micMutedRef.current ? 'muted' : 'listening');
          onResumeListen();
        }
      };
      setAiSpeaking(true);
      setPhase('speaking');
      window.speechSynthesis.speak(utter);
    },
    [language]
  );

  const handleBrowserUserTurnRef = useRef<(text: string) => void>(() => {});

  const handleBrowserUserTurn = useCallback(
    (message: string) => {
      const clean = message.trim();
      if (!clean || !browserVoiceModeRef.current) return;
      const userTurnId = makeTurnId('u');
      setTranscript((prev) => [
        ...prev,
        { id: userTurnId, role: 'user', text: clean, timestampMs: Date.now() },
      ]);
      if (saveTranscriptRef.current && userRef.current?.emailVerified && firestoreSessionIdRef.current) {
        saveVoiceTurnRecord(userRef.current.uid, firestoreSessionIdRef.current, {
          role: 'user',
          text: clean,
        }).catch(() => {});
      }

      const reply = buildLocalVoiceReply({
        userText: clean,
        mode,
        subject,
        educationLevel,
        quizState: browserQuizRef.current,
      });
      browserQuizRef.current = reply.quizState;
      const assistantTurnId = makeTurnId('a');
      setTranscript((prev) => [
        ...prev,
        { id: assistantTurnId, role: 'assistant', text: reply.text, timestampMs: Date.now() },
      ]);
      if (saveTranscriptRef.current && userRef.current?.emailVerified && firestoreSessionIdRef.current) {
        persistedTurnCountRef.current += 2;
        saveVoiceTurnRecord(userRef.current.uid, firestoreSessionIdRef.current, {
          role: 'assistant',
          text: reply.text,
        }).catch(() => {});
        const durationSec = Math.max(
          0,
          Math.round((Date.now() - sessionStartedAtRef.current) / 1000)
        );
        updateVoiceSessionStats(firestoreSessionIdRef.current, {
          durationSec,
          turnCount: persistedTurnCountRef.current,
        }).catch(() => {});
      }

      speakBrowserText(reply.text, () => {
        if (!micMutedRef.current && browserVoiceModeRef.current && !userEndedRef.current) {
          startBrowserRecognition((spoken) => handleBrowserUserTurnRef.current(spoken));
        }
      });
    },
    [educationLevel, mode, speakBrowserText, startBrowserRecognition, subject]
  );

  handleBrowserUserTurnRef.current = handleBrowserUserTurn;

  const startBrowserVoiceSession = useCallback(async () => {
    setBrowserVoiceMode(true);
    browserVoiceModeRef.current = true;
    setMicMuted(false);
    setElapsedSec(0);
    setExpiryWarningSec(null);
    setActiveTab('transcript');
    sessionStartedAtRef.current = Date.now();
    persistedTurnCountRef.current = 0;
    setPhase('listening');
    setNoticeMsg(
      'Browser Voice Practice Mode active (uses your device microphone & speaker directly on GitHub Pages).'
    );

    if (saveTranscriptRef.current && userRef.current?.emailVerified) {
      createVoiceSessionRecord(userRef.current.uid, {
        title: `${activeModeDef.shortLabel}: ${subject} (Browser Voice)`,
        mode,
        subject,
        educationLevel,
        language,
        voiceName: 'Browser Speech',
      })
        .then((id) => {
          firestoreSessionIdRef.current = id;
        })
        .catch(() => {});
    }

    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    if (browserWaveTimerRef.current !== null) window.clearInterval(browserWaveTimerRef.current);
    browserWaveTimerRef.current = window.setInterval(() => {
      const p = phaseRef.current;
      if (p === 'speaking' || p === 'listening') {
        const amp = p === 'speaking' ? 0.65 : 0.3;
        setWaveformBars((bars) =>
          bars.map((_, idx) =>
            Math.max(0.1, Math.min(0.95, amp * (0.35 + Math.abs(Math.sin(Date.now() / 180 + idx * 0.6)))))
          )
        );
      } else {
        setWaveformBars((bars) => bars.map(() => 0.1));
      }
    }, 140);

    const greeting = getBrowserVoiceGreeting({
      mode,
      subject,
      educationLevel,
      language,
    });
    browserQuizRef.current = greeting.quizState;
    setTranscript([
      {
        id: makeTurnId('a'),
        role: 'assistant',
        text: greeting.text,
        timestampMs: Date.now(),
      },
    ]);
    speakBrowserText(greeting.text, () => {
      if (!micMutedRef.current && browserVoiceModeRef.current && !userEndedRef.current) {
        startBrowserRecognition((spoken) => handleBrowserUserTurnRef.current(spoken));
      }
    });
  }, [
    activeModeDef.shortLabel,
    educationLevel,
    language,
    mode,
    speakBrowserText,
    startBrowserRecognition,
    subject,
  ]);

  const handleStartConversation = useCallback(async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    userEndedRef.current = false;

    if (isLikelyStaticHost() || (backendStatus && !backendStatus.available)) {
      await startBrowserVoiceSession();
      return;
    }

    if (!user) {
      await signInWithGoogle();
      return;
    }

    setPhase('connecting');
    setElapsedSec(0);
    setExpiryWarningSec(null);
    setActiveTab('transcript');
    persistedTurnCountRef.current = 0;

    // 1. Initialize Web Audio playback & capture inside the user tap gesture (required for iOS/Android)
    const engine = new VoiceAudioEngine((speaking) => {
      setAiSpeaking(speaking);
      setPhase((curr) => {
        if (curr === 'idle' || curr === 'connecting' || curr === 'error') return curr;
        if (speaking) return 'speaking';
        return micMutedRef.current ? 'muted' : 'listening';
      });
    });
    engine.setPlaybackRate(speedRef.current);
    audioRef.current = engine;

    try {
      await engine.preparePlaybackContext();
    } catch {
      // Continue; getUserMedia check will report any fatal issue
    }

    // 2. Request microphone permission early so the user knows immediately if denied
    let ws: WebSocket | null = null;
    try {
      await engine.startMicrophone((pcmBase64) => {
        const socket = wsRef.current;
        if (socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'audio', data: pcmBase64 }));
        }
      });
    } catch (err) {
      engine.dispose();
      audioRef.current = null;
      setErrorMsg(formatMicPermissionError(err));
      setPhase('error');
      return;
    }

    // 3. Mint a single-use short-lived backend session ticket (API key stays strictly on server)
    try {
      const paceHint = speedRef.current <= 0.9 ? 'slower' : speedRef.current >= 1.15 ? 'faster' : 'normal';
      const ticketRes = await requestVoiceSessionTicket({
        mode,
        subject,
        educationLevel,
        language,
        voiceName,
        paceHint,
      });

      const wsUrl = resolveVoiceWsUrl(ticketRes.wsPath, ticketRes.ticket);
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        let msg: VoiceServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as VoiceServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'ready': {
            sessionStartedAtRef.current = Date.now();
            setPhase('listening');
            setNoticeMsg(
              `Connected with ${msg.voiceName}. Speak naturally anytime — interrupt whenever you have a question.`
            );
            startWaveformLoop();

            if (timerRef.current !== null) window.clearInterval(timerRef.current);
            timerRef.current = window.setInterval(() => {
              setElapsedSec(Math.floor((Date.now() - sessionStartedAtRef.current) / 1000));
            }, 1000);

            if (pingRef.current !== null) window.clearInterval(pingRef.current);
            pingRef.current = window.setInterval(() => {
              if (wsRef.current?.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({ type: 'ping' }));
              }
            }, 25_000);

            // Create optional owner-private transcript doc (text only, zero audio bytes)
            if (saveTranscriptRef.current && userRef.current?.emailVerified) {
              createVoiceSessionRecord(userRef.current.uid, {
                title: `${subject} — ${activeModeDef.shortLabel}`,
                mode,
                subject,
                educationLevel,
                language,
                voiceName: msg.voiceName,
              })
                .then((id) => {
                  firestoreSessionIdRef.current = id;
                })
                .catch(() => {
                  firestoreSessionIdRef.current = null;
                });
            }
            break;
          }
          case 'audio': {
            // Whenever tutor starts speaking, finalize the user's preceding turn transcript
            if (currentUserTextRef.current.trim()) {
              void flushTurnToFirestore('user');
            }
            audioRef.current?.enqueueOutputAudio(msg.data);
            break;
          }
          case 'inputTranscript': {
            appendTurnDelta('user', msg.text);
            break;
          }
          case 'outputTranscript': {
            appendTurnDelta('assistant', msg.text);
            break;
          }
          case 'interrupted': {
            audioRef.current?.interruptPlayback();
            void flushTurnToFirestore('assistant');
            break;
          }
          case 'turnComplete': {
            void flushTurnToFirestore('user');
            void flushTurnToFirestore('assistant');
            break;
          }
          case 'expiring': {
            setExpiryWarningSec(msg.secondsLeft);
            setNoticeMsg(
              `This session will end automatically in ${msg.secondsLeft} seconds to keep sessions fresh. You can start a new conversation right away.`
            );
            break;
          }
          case 'error': {
            setErrorMsg(msg.message);
            if (msg.fatal) {
              void cleanupSession({ notifyServer: false, nextPhase: 'error' });
            }
            break;
          }
          case 'closed': {
            if (!userEndedRef.current) {
              const friendly =
                msg.reason === 'session_expired'
                  ? 'Your 15-minute live session ended. Start a new conversation anytime to continue.'
                  : msg.reason === 'idle_timeout'
                    ? 'The session closed after 3 minutes of silence to save battery and data.'
                    : 'The live voice conversation ended. Tap Start Conversation to reconnect.';
              void cleanupSession({ notifyServer: false, nextPhase: 'idle', message: friendly });
            }
            break;
          }
          case 'pong':
          default:
            break;
        }
      };

      ws.onerror = () => {
        if (!userEndedRef.current) {
          setErrorMsg(
            'Could not maintain the live voice connection. Please check your internet connection and tap Retry.'
          );
          void cleanupSession({ notifyServer: false, nextPhase: 'error' });
        }
      };

      ws.onclose = () => {
        if (!userEndedRef.current && phaseRef.current !== 'idle' && phaseRef.current !== 'error') {
          void cleanupSession({
            notifyServer: false,
            nextPhase: 'idle',
            message: 'Connection closed. Tap Start Conversation whenever you are ready to talk again.',
          });
        }
      };
    } catch (err) {
      await cleanupSession({ notifyServer: false, nextPhase: 'error' });
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not start the Voice AI Tutor right now. Please try again.'
      );
    }
  }, [
    activeModeDef.shortLabel,
    appendTurnDelta,
    backendStatus,
    cleanupSession,
    educationLevel,
    flushTurnToFirestore,
    language,
    mode,
    signInWithGoogle,
    startBrowserVoiceSession,
    startWaveformLoop,
    subject,
    user,
    voiceName,
  ]);

  const handleEndConversation = useCallback(async () => {
    userEndedRef.current = true;
    await cleanupSession({
      notifyServer: true,
      nextPhase: 'idle',
      message: 'Conversation ended and microphone released.',
    });
    if (activeTab === 'history' || saveTranscriptRef.current) {
      void refreshHistory();
    }
  }, [activeTab, cleanupSession, refreshHistory]);

  const handleToggleMute = useCallback(() => {
    setMicMuted((prev) => {
      const next = !prev;
      if (browserVoiceModeRef.current) {
        if (next) {
          try {
            recognitionRef.current?.stop();
          } catch {
            // Ignore
          }
        } else if (!aiSpeakingRef.current) {
          startBrowserRecognition((spoken) => handleBrowserUserTurnRef.current(spoken));
        }
      } else {
        audioRef.current?.setMuted(next);
      }
      setPhase((curr) => {
        if (curr === 'listening' || curr === 'muted') {
          return next ? 'muted' : 'listening';
        }
        return curr;
      });
      return next;
    });
  }, [startBrowserRecognition]);

  const handleInterruptAi = useCallback(() => {
    if (browserVoiceModeRef.current) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setAiSpeaking(false);
      setPhase(micMutedRef.current ? 'muted' : 'listening');
      if (!micMutedRef.current) {
        startBrowserRecognition((spoken) => handleBrowserUserTurnRef.current(spoken));
      }
      return;
    }
    audioRef.current?.interruptPlayback();
    void flushTurnToFirestore('assistant');
  }, [flushTurnToFirestore, startBrowserRecognition]);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    setSpeed(nextSpeed);
    audioRef.current?.setPlaybackRate(nextSpeed);
  }, []);

  const handleSendText = useCallback(
    (overrideText?: string) => {
      const message = (overrideText ?? textInput).trim();
      if (!message) return;
      if (browserVoiceModeRef.current) {
        handleBrowserUserTurnRef.current(message);
        if (!overrideText) setTextInput('');
        return;
      }
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        setNoticeMsg('Start a voice conversation first, then speak or send a prompt.');
        return;
      }
      ws.send(JSON.stringify({ type: 'text', text: message }));
      setTranscript((prev) => [
        ...prev,
        { id: makeTurnId('u'), role: 'user', text: message, timestampMs: Date.now() },
      ]);
      if (saveTranscriptRef.current && userRef.current?.emailVerified && firestoreSessionIdRef.current) {
        saveVoiceTurnRecord(userRef.current.uid, firestoreSessionIdRef.current, {
          role: 'user',
          text: message,
        }).catch(() => {});
      }
      if (!overrideText) setTextInput('');
    },
    [textInput]
  );

  const handleOpenHistorySession = useCallback(async (session: VoiceSessionRecord) => {
    if (!user) return;
    setSelectedHistorySession(session);
    setLoadingTurns(true);
    try {
      const turns = await listVoiceTurns(user.uid, session.id);
      setSelectedHistoryTurns(turns);
    } catch {
      setSelectedHistoryTurns([]);
    } finally {
      setLoadingTurns(false);
    }
  }, [user]);

  const handleDeleteHistorySession = useCallback(
    async (sessionId: string) => {
      if (!user) return;
      try {
        await deleteVoiceSessionRecord(user.uid, sessionId);
        setHistorySessions((prev) => prev.filter((s) => s.id !== sessionId));
        if (selectedHistorySession?.id === sessionId) {
          setSelectedHistorySession(null);
          setSelectedHistoryTurns([]);
        }
      } catch {
        setErrorMsg('Could not delete that conversation. Please try again.');
      }
    },
    [selectedHistorySession?.id, user]
  );

  const handleDeleteAllHistory = useCallback(async () => {
    if (!user) return;
    try {
      await deleteAllVoiceSessions(user.uid);
      setHistorySessions([]);
      setSelectedHistorySession(null);
      setSelectedHistoryTurns([]);
      setConfirmClearAll(false);
      setNoticeMsg('All saved voice conversation transcripts have been deleted.');
    } catch {
      setErrorMsg('Could not delete all voice history right now. Please try again.');
    }
  }, [user]);

  const phaseMeta = useMemo(() => {
    switch (phase) {
      case 'connecting':
        return {
          label: 'Connecting live voice...',
          dotClass: 'bg-amber-400 animate-pulse',
          ringClass: 'border-amber-300/60 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200',
        };
      case 'listening':
        return {
          label: 'Listening — speak naturally',
          dotClass: 'bg-emerald-500 animate-pulse',
          ringClass: 'border-emerald-300/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200',
        };
      case 'speaking':
        return {
          label: 'CBC AI Tutor is speaking',
          dotClass: 'bg-sky-500 animate-pulse',
          ringClass: 'border-sky-300/70 bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-sky-200',
        };
      case 'muted':
        return {
          label: 'Microphone muted',
          dotClass: 'bg-slate-400',
          ringClass: 'border-slate-300 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200',
        };
      case 'reconnecting':
        return {
          label: 'Reconnecting...',
          dotClass: 'bg-amber-500 animate-pulse',
          ringClass: 'border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200',
        };
      case 'error':
        return {
          label: 'Connection paused',
          dotClass: 'bg-red-500',
          ringClass: 'border-red-300 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200',
        };
      default:
        return {
          label: 'Ready for a voice lesson',
          dotClass: 'bg-slate-400',
          ringClass: 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200',
        };
    }
  }, [phase]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0d6a45] dark:text-emerald-400">
            <AudioLines className="h-4 w-4" />
            <span>Real-Time Spoken Learning</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0b1d36] dark:text-white">
            Voice AI Tutor
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Have a natural two-way voice conversation aligned with Uganda&apos;s Competence-Based Curriculum. Ask follow-up questions freely or interrupt anytime.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowControlsDrawer((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Settings</span>
          </button>
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium ${phaseMeta.ringClass}`}
            role="status"
            aria-live="polite"
          >
            <span className={`h-2 w-2 rounded-full ${phaseMeta.dotClass}`} />
            <span>{phaseMeta.label}</span>
          </div>
        </div>
      </header>

      {/* Sign-in gate notice */}
      {!user && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#0b1d36] dark:text-white">
              Sign in to start a live voice conversation
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Your Google sign-in protects voice session access and keeps your optional text transcript history strictly private to your account.
            </p>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInWithGoogle()}
            className="px-4 py-2 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] disabled:opacity-60 text-white text-xs font-semibold shrink-0 transition-colors"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      )}

      {/* Static host / browser voice practice mode banner */}
      {(isLikelyStaticHost() || (backendStatus && !backendStatus.available)) && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300/80 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 p-4 flex items-start gap-3 text-xs text-emerald-950 dark:text-emerald-100"
        >
          <Volume2 className="h-4 w-4 shrink-0 mt-0.5 text-[#0d6a45] dark:text-emerald-400" />
          <div className="space-y-1">
            <p className="font-semibold">Browser Voice Practice Mode is ready on GitHub Pages</p>
            <p className="leading-relaxed">
              GitHub Pages only serves static files, so it cannot host the live WebSocket backend itself. Tap <strong>Start Conversation</strong> below to talk using your device&apos;s built-in microphone and speaker with CBC study explanations and spoken quizzes — or set <code className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60">VITE_API_BASE_URL</code> (and <code className="px-1 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60">ALLOWED_ORIGINS</code> on the server) to connect full real-time Gemini Live voice.
            </p>
          </div>
        </div>
      )}

      {/* Error banner */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex items-start justify-between gap-3 text-xs text-red-900 dark:text-red-100"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <p className="leading-relaxed">{errorMsg}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
            className="p-1 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 rounded"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Subtle status notice */}
      {noticeMsg && !errorMsg && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
          <span>{noticeMsg}</span>
          <button
            type="button"
            onClick={() => setNoticeMsg(null)}
            aria-label="Dismiss notice"
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Learning Mode Selector */}
      <section aria-label="Learning mode" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {VOICE_LEARNING_MODES.map((m) => {
          const selected = m.id === mode;
          return (
            <button
              key={m.id}
              type="button"
              disabled={isSessionActive}
              onClick={() => setMode(m.id)}
              className={`text-left p-3.5 rounded-xl border transition-all disabled:opacity-70 ${
                selected
                  ? 'border-[#0d6a45] bg-[#f2fbf6] dark:bg-emerald-950/30 shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#0b1d36] dark:text-white">
                  {m.shortLabel}
                </span>
                {selected && (
                  <span className="h-2 w-2 rounded-full bg-[#0d6a45] dark:bg-emerald-400 shrink-0" />
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-snug">
                {m.description}
              </p>
            </button>
          );
        })}
      </section>

      {/* Main Two-Column Voice Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Voice Stage + Transcript/History */}
        <div className="lg:col-span-8 space-y-6">
          {/* Voice Stage Card */}
          <section className="rounded-2xl bg-[#0b1d36] text-white p-5 sm:p-7 shadow-sm border border-white/10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-medium text-white">
                  <GraduationCap className="h-4 w-4 text-emerald-400" />
                  {subject}
                </span>
                <span className="text-slate-500">·</span>
                <span>{educationLevel}</span>
                <span className="text-slate-500">·</span>
                <span>{activeLanguageDef.label}</span>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-300">
                {isSessionActive && (
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      expiryWarningSec !== null ? 'text-amber-300 font-semibold' : ''
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {formatClock(elapsedSec)}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <Volume2 className="h-3.5 w-3.5" />
                  {voiceName}
                </span>
              </div>
            </div>

            {/* Real-Time Animated Audio Waveform */}
            <div
              className="h-32 sm:h-36 rounded-xl bg-slate-950/45 border border-white/10 px-4 flex flex-col items-center justify-center gap-3"
              aria-label={aiSpeaking ? 'Tutor audio waveform' : 'Microphone audio waveform'}
            >
              <div className="flex items-center justify-center gap-1 sm:gap-1.5 h-16 w-full max-w-lg">
                {waveformBars.map((level, idx) => {
                  const pct = isSessionActive ? Math.round(Math.max(12, level * 100)) : 12;
                  const barColor =
                    phase === 'speaking'
                      ? 'bg-sky-400'
                      : phase === 'listening'
                        ? 'bg-emerald-400'
                        : phase === 'connecting'
                          ? 'bg-amber-300'
                          : 'bg-slate-600';
                  return (
                    <span
                      key={idx}
                      className={`w-1.5 sm:w-2 rounded-full transition-all duration-75 ${barColor}`}
                      style={{ height: `${pct}%` }}
                    />
                  );
                })}
              </div>
              <p className="text-xs text-slate-300 text-center">
                {phase === 'idle' &&
                  'Tap Start Conversation, allow microphone access, and begin speaking in your own words.'}
                {phase === 'connecting' && 'Opening secure real-time voice channel...'}
                {phase === 'listening' &&
                  'Microphone is active — ask your question or answer the tutor aloud.'}
                {phase === 'speaking' &&
                  'CBC AI Tutor is speaking — start talking anytime to interrupt.'}
                {phase === 'muted' && 'Your microphone is muted. Tap Unmute to speak again.'}
                {phase === 'error' && 'Voice session stopped. Tap Start Conversation to try again.'}
              </p>
            </div>

            {/* Primary Controls */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              {!isSessionActive ? (
                <button
                  type="button"
                  onClick={() => void handleStartConversation()}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl bg-[#128557] hover:bg-[#0d6a45] disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors"
                >
                  <Mic className="h-4 w-4" />
                  <span>{phase === 'error' ? 'Retry Conversation' : 'Start Conversation'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors ${
                      micMuted
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 hover:bg-amber-500/30'
                        : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                    }`}
                  >
                    {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    <span>{micMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
                  </button>

                  {aiSpeaking && (
                    <button
                      type="button"
                      onClick={handleInterruptAi}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500/20 border border-sky-400/50 text-sky-100 hover:bg-sky-500/30 text-sm font-semibold transition-colors"
                    >
                      <VolumeX className="h-4 w-4" />
                      <span>Stop Speaking</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleEndConversation()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors"
                  >
                    <PhoneOff className="h-4 w-4" />
                    <span>End Conversation</span>
                  </button>
                </>
              )}
            </div>

            {/* Active Mic & Privacy Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Audio is streamed live and never recorded or saved.
              </span>
              {isSessionActive && !micMuted && (
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  Mic active
                </span>
              )}
            </div>
          </section>

          {/* Transcript / History Card */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between px-4 sm:px-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('transcript')}
                  className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-semibold border-b-2 transition-colors ${
                    activeTab === 'transcript'
                      ? 'border-[#0d6a45] text-[#0d6a45] dark:text-emerald-400 dark:border-emerald-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Live Transcript</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-semibold border-b-2 transition-colors ${
                    activeTab === 'history'
                      ? 'border-[#0d6a45] text-[#0d6a45] dark:text-emerald-400 dark:border-emerald-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>History</span>
                </button>
              </div>

              {activeTab === 'transcript' && transcript.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTranscript([])}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Clear view
                </button>
              )}

              {activeTab === 'history' && user && historySessions.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshHistory()}
                    aria-label="Refresh history"
                    className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                  {!confirmClearAll ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(true)}
                      className="text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline"
                    >
                      Delete all
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDeleteAllHistory()}
                        className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-semibold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="text-[11px] text-slate-500 hover:text-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {activeTab === 'transcript' ? (
              <div className="p-4 sm:p-5 space-y-4">
                <div className="min-h-60 max-h-96 overflow-y-auto space-y-3 pr-1">
                  {transcript.length === 0 ? (
                    <div className="py-8 text-center space-y-4">
                      <Sparkles className="h-6 w-6 mx-auto text-emerald-600/70 dark:text-emerald-400/70" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#0b1d36] dark:text-white">
                          Your spoken transcript will appear here
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                          Try saying one of these ideas aloud once connected, or tap one during a live session:
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-center gap-2 max-w-lg mx-auto">
                        {activeModeDef.starterPrompts.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => {
                              if (isSessionActive) {
                                handleSendText(prompt);
                              } else {
                                setNoticeMsg('Tap Start Conversation first, then ask this aloud or tap it again.');
                              }
                            }}
                            className="text-left text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-[#0d6a45] transition-colors"
                          >
                            &ldquo;{prompt}&rdquo;
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    transcript.map((turn) => (
                      <div
                        key={turn.id}
                        className={`flex flex-col ${
                          turn.role === 'user' ? 'items-end' : 'items-start'
                        }`}
                      >
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1 px-1">
                          {turn.role === 'user' ? 'You' : 'CBC AI Tutor'}
                          {turn.isPartial ? ' · speaking…' : ''}
                        </span>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                            turn.role === 'user'
                              ? 'bg-[#0b1d36] text-white rounded-br-sm'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                          }`}
                        >
                          {turn.text}
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={transcriptEndRef} />
                </div>

                {/* Optional typed follow-up (secondary to voice) */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendText();
                  }}
                  className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800"
                >
                  <input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    disabled={!isSessionActive}
                    placeholder={
                      isSessionActive
                        ? 'Optional: type a formula or word for the tutor…'
                        : 'Optional typed follow-up unlocks during a live session'
                    }
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0d6a45]/40 disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={!isSessionActive || !textInput.trim()}
                    aria-label="Send follow-up note"
                    className="p-2 rounded-lg bg-[#0d6a45] hover:bg-[#0a5236] disabled:opacity-40 text-white transition-colors"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            ) : (
              <div className="p-4 sm:p-5 space-y-4">
                {!user ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Sign in with Google to view or delete your saved voice conversation transcripts.
                  </p>
                ) : selectedHistorySession ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0b1d36] dark:text-white truncate">
                          {selectedHistorySession.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {selectedHistorySession.subject} · {selectedHistorySession.educationLevel} ·{' '}
                          {formatClock(selectedHistorySession.durationSec || 0)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedHistorySession(null);
                          setSelectedHistoryTurns([]);
                        }}
                        className="text-xs font-medium text-[#0d6a45] dark:text-emerald-400 hover:underline shrink-0"
                      >
                        Back to list
                      </button>
                    </div>
                    {loadingTurns ? (
                      <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading transcript...
                      </div>
                    ) : selectedHistoryTurns.length === 0 ? (
                      <p className="text-xs text-slate-500 py-6 text-center">
                        No text turns were saved for this session.
                      </p>
                    ) : (
                      <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
                        {selectedHistoryTurns.map((t) => (
                          <div
                            key={t.id}
                            className={`flex flex-col ${t.role === 'user' ? 'items-end' : 'items-start'}`}
                          >
                            <span className="text-[10px] uppercase tracking-wide text-slate-400 mb-0.5">
                              {t.role === 'user' ? 'You' : 'CBC AI Tutor'}
                            </span>
                            <div
                              className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                                t.role === 'user'
                                  ? 'bg-[#0b1d36] text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              {t.text}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : historyLoading ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading your saved sessions...
                  </div>
                ) : historySessions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    No saved voice transcripts yet. Turn on &ldquo;Save text transcript&rdquo; in Settings to keep study summaries.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {historySessions.map((s) => (
                      <div
                        key={s.id}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => void handleOpenHistorySession(s)}
                          className="text-left min-w-0 flex-1 group"
                        >
                          <p className="text-sm font-semibold text-[#0b1d36] dark:text-white group-hover:text-[#0d6a45] dark:group-hover:text-emerald-400 truncate">
                            {s.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {s.subject} · {s.educationLevel} · {s.turnCount} turn(s) ·{' '}
                            {formatClock(s.durationSec || 0)}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteHistorySession(s.id)}
                          aria-label={`Delete ${s.title}`}
                          className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right: Settings & Privacy Controls */}
        <aside
          className={`lg:col-span-4 space-y-4 ${
            showControlsDrawer ? 'block' : 'hidden lg:block'
          }`}
        >
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0b1d36] dark:text-white">
                Tutor Settings
              </h2>
              {isSessionActive && (
                <span className="text-[11px] text-slate-500">
                  Speed applies live
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="voice-subject" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Subject
              </label>
              <AppSelect
                id="voice-subject"
                value={subject}
                disabled={isSessionActive}
                onValueChange={(v) => setSubject(v)}
                options={VOICE_SUBJECTS.map((s) => ({ value: s, label: s }))}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="voice-level" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Level
              </label>
              <AppSelect
                id="voice-level"
                value={educationLevel}
                disabled={isSessionActive}
                onValueChange={(v) => setEducationLevel(v as VoiceEducationLevelId)}
                options={VOICE_EDUCATION_LEVELS.map((l) => ({ value: l.id, label: l.label }))}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="voice-language"
                className="text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5"
              >
                <Languages className="h-3.5 w-3.5" />
                Language
              </label>
              <AppSelect
                id="voice-language"
                value={language}
                disabled={isSessionActive}
                onValueChange={(v) => setLanguage(v as VoiceLanguageCode)}
                options={VOICE_LANGUAGES.map((l) => ({
                  value: l.code,
                  label:
                    l.supportStatus === 'experimental'
                      ? `${l.label} (Experimental)`
                      : l.label,
                }))}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {activeLanguageDef.note}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="voice-preset" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Tutor Voice
              </label>
              <AppSelect
                id="voice-preset"
                value={voiceName}
                disabled={isSessionActive}
                onValueChange={(v) => setVoiceName(v)}
                options={voices.map((v) => ({
                  value: v.id,
                  label: v.displayName,
                }))}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="voice-speed" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Speaking Speed
              </label>
              <div className="flex flex-wrap gap-1.5">
                {VOICE_SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSpeedChange(opt.value)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                      speed === opt.value
                        ? 'bg-[#0b1d36] text-white border-[#0b1d36] dark:bg-emerald-600 dark:border-emerald-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {opt.value}×
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Privacy & Safety Panel */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
            <h2 className="text-sm font-bold text-[#0b1d36] dark:text-white inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0d6a45] dark:text-emerald-400" />
              Privacy &amp; Learner Safety
            </h2>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={saveTranscript}
                onChange={(e) => setSaveTranscript(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0d6a45] focus:ring-[#0d6a45]"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
                Save <strong>text transcript</strong> privately to my account history for revision.
              </span>
            </label>

            <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed list-disc pl-4">
              <li>Microphone audio is never recorded or saved to storage.</li>
              <li>You can mute your mic or end the conversation immediately anytime.</li>
              <li>Saved transcripts are private to your account and can be deleted anytime.</li>
              <li>Designed with safe, encouraging guidance suitable for younger learners.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
