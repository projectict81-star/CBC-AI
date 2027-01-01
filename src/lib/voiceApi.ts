import {
  STATIC_HOST_405_MESSAGE,
  isLikelyStaticHost,
  isStaticHost405,
  resolveApiUrl,
} from '../shared/apiBase';
import {
  FALLBACK_VOICE_PRESETS,
  type VoiceEducationLevelId,
  type VoiceLanguageCode,
  type VoiceLearningModeId,
  type VoicePresetDef,
  type VoiceSessionTicketResponse,
  type VoiceStatusResponse,
} from '../shared/voiceTutorTypes';
import { ApiError } from './api';
import { auth } from './firebase';

export async function fetchVoiceStatus(signal?: AbortSignal): Promise<VoiceStatusResponse> {
  if (isLikelyStaticHost()) {
    return {
      available: false,
      model: 'gemini-4-live',
      wsPath: '/api/voice/live',
      maxDurationSec: 900,
      inputSampleRate: 16000,
      outputSampleRate: 24000,
      reason: STATIC_HOST_405_MESSAGE,
    };
  }
  try {
    const res = await fetch(resolveApiUrl('/api/voice/status'), { signal });
    if (!res.ok) {
      if (isStaticHost405(res.status) || res.status === 404) {
        return {
          available: false,
          model: 'gemini-4-live',
          wsPath: '/api/voice/live',
          maxDurationSec: 900,
          inputSampleRate: 16000,
          outputSampleRate: 24000,
          reason: STATIC_HOST_405_MESSAGE,
        };
      }
      return {
        available: false,
        model: 'gemini-4-live',
        wsPath: '/api/voice/live',
        maxDurationSec: 900,
        inputSampleRate: 16000,
        outputSampleRate: 24000,
        reason: 'Could not reach the Live Voice backend right now.',
      };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        available: false,
        model: 'gemini-4-live',
        wsPath: '/api/voice/live',
        maxDurationSec: 900,
        inputSampleRate: 16000,
        outputSampleRate: 24000,
        reason: STATIC_HOST_405_MESSAGE,
      };
    }
    return (await res.json()) as VoiceStatusResponse;
  } catch {
    return {
      available: false,
      model: 'gemini-4-live',
      wsPath: '/api/voice/live',
      maxDurationSec: 900,
      inputSampleRate: 16000,
      outputSampleRate: 24000,
      reason: 'Network connection interrupted while checking Live Voice availability.',
    };
  }
}

export async function fetchVoicePresets(signal?: AbortSignal): Promise<VoicePresetDef[]> {
  if (isLikelyStaticHost()) return FALLBACK_VOICE_PRESETS;
  const user = auth.currentUser;
  if (!user) return FALLBACK_VOICE_PRESETS;
  try {
    const idToken = await user.getIdToken();
    const res = await fetch(resolveApiUrl('/api/voice/voices'), {
      headers: { Authorization: `Bearer ${idToken}` },
      signal,
    });
    if (!res.ok) return FALLBACK_VOICE_PRESETS;
    const data = (await res.json()) as { voices?: VoicePresetDef[] };
    return Array.isArray(data.voices) && data.voices.length > 0 ? data.voices : FALLBACK_VOICE_PRESETS;
  } catch {
    return FALLBACK_VOICE_PRESETS;
  }
}

export async function requestVoiceSessionTicket(
  params: {
    mode: VoiceLearningModeId;
    subject: string;
    educationLevel: VoiceEducationLevelId;
    language: VoiceLanguageCode;
    voiceName: string;
    paceHint: 'slower' | 'normal' | 'faster';
  },
  signal?: AbortSignal
): Promise<VoiceSessionTicketResponse> {
  const user = auth.currentUser;
  if (!user) {
    throw new ApiError(
      'Please sign in with Google to start a live Voice AI Tutor conversation.',
      401,
      false,
      'AUTH_REQUIRED'
    );
  }
  const idToken = await user.getIdToken();
  const res = await fetch(resolveApiUrl('/api/voice/session'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(params),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data.error ||
        (isStaticHost405(res.status)
          ? STATIC_HOST_405_MESSAGE
          : `Could not start voice session (${res.status}).`),
      res.status,
      Boolean(data.retryable ?? res.status >= 500),
      data.errorKind || (isStaticHost405(res.status) ? 'STATIC_HOST_NO_BACKEND' : 'SERVER_ERROR')
    );
  }
  return data as VoiceSessionTicketResponse;
}
