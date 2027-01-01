import { useRef, useState } from 'react';
import { Mic, Square, Volume2, Loader2, RotateCcw } from 'lucide-react';
import { callTranscribeApi, callTtsApi } from '../lib/api';
import { isLikelyStaticHost } from '../shared/apiBase';
import type { SupportedLanguage } from '../shared/curriculumData';

export function VoiceInputButton({
  onTranscribed,
  disabled,
}: {
  onTranscribed: (text: string) => void;
  disabled?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  function startBrowserRecognitionFallback(): boolean {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;
    if (!SpeechRec) return false;
    try {
      const rec = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      rec.lang = 'en-UG';
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const text = ev.results?.[0]?.[0]?.transcript || '';
        if (text) onTranscribed(text);
      };
      rec.onerror = () => setRecording(false);
      rec.onend = () => setRecording(false);
      recognitionRef.current = rec;
      rec.start();
      setRecording(true);
      return true;
    } catch {
      return false;
    }
  }

  async function toggleRecording() {
    setError(null);
    if (recording) {
      if (recorderRef.current) {
        recorderRef.current.stop();
        recorderRef.current = null;
      }
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
      setRecording(false);
      return;
    }

    // Use browser speech recognition immediately when offline
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!startBrowserRecognitionFallback()) {
        setError('Offline voice recognition is not supported on this browser.');
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 200) return;
        if (blob.size > 10 * 1024 * 1024) {
          setError('Recording is too long. Please keep each voice question under 1 minute.');
          return;
        }
        setTranscribing(true);
        try {
          const reader = new FileReader();
          const base64 = await new Promise<string>((resolve, reject) => {
            reader.onloadend = () => {
              const str = String(reader.result || '');
              const idx = str.indexOf(',');
              resolve(idx >= 0 ? str.slice(idx + 1) : str);
            };
            reader.onerror = () => reject(new Error('Could not read recorded audio.'));
            reader.readAsDataURL(blob);
          });
          if (isLikelyStaticHost()) {
            if (!startBrowserRecognitionFallback()) {
              setError('Voice transcription needs the full hosted server. Please type your question.');
            }
            return;
          }
          const cleanMime = mimeType.split(';')[0].trim() || 'audio/webm';
          const res = await callTranscribeApi(base64, cleanMime);
          if (res.text) onTranscribed(res.text);
        } catch {
          if (!startBrowserRecognitionFallback()) {
            setError('Could not hear that clearly. Try again or type your question.');
          }
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      if (!startBrowserRecognitionFallback()) {
        setError('Microphone permission denied or unavailable.');
      }
    }
  }

  return (
    <div className="inline-flex flex-col items-center relative">
      <button
        type="button"
        onClick={() => void toggleRecording()}
        disabled={disabled || transcribing}
        title={recording ? 'Stop recording' : 'Ask by voice'}
        className={`h-10 w-10 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
          recording
            ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        } disabled:opacity-50`}
      >
        {transcribing ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : recording ? (
          <Square className="h-3.5 w-3.5 fill-current" />
        ) : (
          <Mic className="h-4 w-4" />
        )}
      </button>
      {error && (
        <span
          role="alert"
          className="absolute bottom-12 left-0 z-20 w-56 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200 shadow-sm"
        >
          {error}
        </span>
      )}
    </div>
  );
}

export function SpeakButton({
  text,
  language,
  showSpeedControl = false,
}: {
  text: string;
  language: SupportedLanguage;
  showSpeedControl?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAudioUrlRef = useRef<string | null>(null);

  function stopAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
  }

  function speakViaBrowser() {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const plain = text.replace(/[#*$`_]/g, '').slice(0, 900);
    const utter = new SpeechSynthesisUtterance(plain);
    utter.rate = rate;
    utter.onend = () => setPlaying(false);
    utter.onerror = () => setPlaying(false);
    setPlaying(true);
    window.speechSynthesis.speak(utter);
  }

  async function handleSpeak(forceReplay = false) {
    if (playing && !forceReplay) {
      stopAudio();
      return;
    }
    if (forceReplay) stopAudio();

    if ((typeof navigator !== 'undefined' && !navigator.onLine) || isLikelyStaticHost()) {
      speakViaBrowser();
      return;
    }

    if (lastAudioUrlRef.current) {
      const audio = new Audio(lastAudioUrlRef.current);
      audio.playbackRate = rate;
      audioRef.current = audio;
      audio.onended = () => setPlaying(false);
      audio.onerror = () => setPlaying(false);
      await audio.play().catch(() => speakViaBrowser());
      setPlaying(true);
      return;
    }

    setLoading(true);
    try {
      const res = await callTtsApi(text, language);
      const url = `data:${res.mimeType};base64,${res.data}`;
      lastAudioUrlRef.current = url;
      const audio = new Audio(url);
      audio.playbackRate = rate;
      audioRef.current = audio;
      audio.onended = () => setPlaying(false);
      audio.onerror = () => setPlaying(false);
      await audio.play();
      setPlaying(true);
    } catch {
      speakViaBrowser();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={() => void handleSpeak(false)}
        disabled={loading}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#0d6a45] dark:hover:text-emerald-400 transition-colors whitespace-nowrap py-1 px-2 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Volume2 className="h-3.5 w-3.5" />}
        <span>{playing ? 'Stop' : 'Listen'}</span>
      </button>
      {lastAudioUrlRef.current && !playing && (
        <button
          type="button"
          onClick={() => void handleSpeak(true)}
          title="Replay explanation"
          className="p-1 text-slate-500 hover:text-[#0d6a45] rounded hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      )}
      {showSpeedControl && (
        <button
          type="button"
          onClick={() => {
            const next = rate === 1 ? 1.25 : rate === 1.25 ? 0.85 : 1;
            setRate(next);
            if (audioRef.current) audioRef.current.playbackRate = next;
          }}
          className="text-[11px] font-mono text-slate-500 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Adjust playback speed"
        >
          {rate}x
        </button>
      )}
    </div>
  );
}
