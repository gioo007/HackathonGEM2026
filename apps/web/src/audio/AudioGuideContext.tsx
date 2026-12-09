'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type AudioAgeTier = 'kids' | 'teens' | 'adults' | 'seniors';
export type AudioInterestLens =
  | 'royal_power'
  | 'architecture'
  | 'mysteries'
  | 'daily_life'
  | 'craftsmanship'
  | 'general';
export type AudioTrackTargetType = 'gallery' | 'artifact';
export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused';

export interface LocalizedText {
  en: string;
  ar: string;
}

export interface AudioVoiceProfile {
  language: 'en' | 'ar';
  voice_lang_tag: string;
  rate: number;
  pitch: number;
  ambient_bed: 'none' | 'subtle_hall' | 'story_adventure';
  tone_label: LocalizedText;
}

export interface AudioPersona {
  age_tier: AudioAgeTier;
  age_tier_label: LocalizedText;
  interest_lens: AudioInterestLens;
  interest_lens_label: LocalizedText;
  low_sensory_adapted: boolean;
  slower_pace_adapted: boolean;
  voice_profile: AudioVoiceProfile;
}

export interface AudioPreferences {
  enabled: boolean;
  auto_play_on_enter: boolean;
  speech_rate: number;
  captions_enabled: boolean;
  ambient_sound: boolean;
  age_tier_override?: AudioAgeTier;
  interest_lens_override?: AudioInterestLens;
}

export interface UpdateAudioPreferencesRequest {
  enabled?: boolean;
  auto_play_on_enter?: boolean;
  speech_rate?: number;
  captions_enabled?: boolean;
  ambient_sound?: boolean;
  age_tier_override?: AudioAgeTier | null;
  interest_lens_override?: AudioInterestLens | null;
}

export interface AudioScriptSegment {
  id: string;
  kind: 'intro' | 'core_story' | 'interest_hook' | 'closing_prompt';
  text: string;
  est_seconds: number;
}

export interface PersonalizedAudioTrack {
  track_id: string;
  target_type: AudioTrackTargetType;
  target_id: string;
  gallery_id: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  persona: AudioPersona;
  language: 'en' | 'ar';
  duration_est_sec: number;
  script_text: string;
  segments: AudioScriptSegment[];
  provider: 'browser_speech' | 'cloud_tts';
  audio_url?: string;
  already_played: boolean;
  generated_at: string;
}

export interface AudioQueueItem {
  target_type: AudioTrackTargetType;
  target_id: string;
  gallery_id: string;
  title: LocalizedText;
  duration_est_sec: number;
  already_played: boolean;
  is_current_gallery: boolean;
}

export interface AudioGuideQueueResponse {
  session_id: string;
  persona: AudioPersona;
  preferences: AudioPreferences;
  current_gallery_id: string;
  played_count: number;
  queue: AudioQueueItem[];
}

interface AudioGuideContextValue {
  guide: AudioGuideQueueResponse | null;
  currentTrack: PersonalizedAudioTrack | null;
  status: PlaybackStatus;
  activeSegmentIndex: number;
  drawerOpen: boolean;
  error: string | null;
  speechSupported: boolean;
  setDrawerOpen: (open: boolean) => void;
  refreshGuide: () => Promise<void>;
  playTarget: (
    targetType: AudioTrackTargetType,
    targetId: string,
    preview?: { ageTier?: AudioAgeTier; lens?: AudioInterestLens },
  ) => Promise<void>;
  togglePlayPause: () => void;
  stopPlayback: () => void;
  replaySegment: () => void;
  playNextInQueue: () => Promise<void>;
  updatePreferences: (patch: UpdateAudioPreferencesRequest) => Promise<void>;
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:3001';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`Audio API ${res.status}`);
  }
  return (await res.json()) as T;
}

const AudioGuideContext = createContext<AudioGuideContextValue | null>(null);

function pickBestVoice(
  langTag: string,
  voices: SpeechSynthesisVoice[],
  preferredVoiceName?: string,
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  if (preferredVoiceName) {
    const manual = voices.find((v) => v.name === preferredVoiceName);
    if (manual) return manual;
  }

  const normalizedTag = langTag.toLowerCase();
  const prefix = normalizedTag.split('-')[0] ?? 'en';
  const langMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  const pool = langMatches.length ? langMatches : voices;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    let score = 0;
    if (v.lang.toLowerCase() === normalizedTag) score += 20;
    if (name.includes('natural') || name.includes('neural')) score += 50;
    if (name.includes('online')) score += 30;
    if (name.includes('google')) score += 25;
    if (
      name.includes('aria') ||
      name.includes('jenny') ||
      name.includes('emma') ||
      name.includes('samantha') ||
      name.includes('salma') ||
      name.includes('shakir') ||
      name.includes('zira')
    ) {
      score += 18;
    }
    if (name.includes('david') || name.includes('mark')) score -= 5;
    return score;
  };

  return [...pool].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] ?? null;
}

export function AudioGuideProvider({
  sessionId,
  children,
}: {
  sessionId?: string;
  children: ReactNode;
}) {
  const [guide, setGuide] = useState<AudioGuideQueueResponse | null>(null);
  const [currentTrack, setCurrentTrack] = useState<PersonalizedAudioTrack | null>(null);
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [activeSegmentIndex, setActiveSegmentIndex] = useState<number>(0);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const playbackRunIdRef = useRef<number>(0);
  const speakTimerRef = useRef<number | null>(null);
  const currentTrackRef = useRef<PersonalizedAudioTrack | null>(null);
  const activeSegmentRef = useRef<number>(0);
  const voicesRef = useRef<SpeechSynthesisVoice[]>(voices);

  currentTrackRef.current = currentTrack;
  activeSegmentRef.current = activeSegmentIndex;
  voicesRef.current = voices;

  const speechSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  useEffect(() => {
    if (!speechSupported) return;
    const syncVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length) setVoices(list);
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, [speechSupported]);

  const cancelAllSpeech = useCallback(() => {
    playbackRunIdRef.current += 1;
    if (speakTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioElemRef.current) {
      audioElemRef.current.pause();
      audioElemRef.current.currentTime = 0;
    }
  }, []);

  const refreshGuide = useCallback(async () => {
    if (!sessionId) return;
    try {
      const data = await fetchJson<AudioGuideQueueResponse>(
        `/v1/session/${encodeURIComponent(sessionId)}/audio/guide`,
      );
      setGuide(data);
    } catch {
      // Keep previous guide if offline
    }
  }, [sessionId]);

  useEffect(() => {
    if (sessionId) {
      void refreshGuide();
    }
  }, [sessionId, refreshGuide]);

  useEffect(() => {
    return () => {
      cancelAllSpeech();
    };
  }, [cancelAllSpeech]);

  const speakSegmentsFrom = useCallback(
    (track: PersonalizedAudioTrack, startIndex: number) => {
      cancelAllSpeech();
      const runId = playbackRunIdRef.current;

      if (track.audio_url && track.provider === 'cloud_tts') {
        const audio = audioElemRef.current ?? new Audio();
        audioElemRef.current = audio;
        audio.src = track.audio_url;
        audio.playbackRate = track.persona.voice_profile.rate;
        audio.onended = () => {
          if (playbackRunIdRef.current !== runId) return;
          setStatus('idle');
          if (sessionId) {
            void fetchJson(`/v1/session/${encodeURIComponent(sessionId)}/audio/progress`, {
              method: 'POST',
              body: JSON.stringify({
                track_id: track.track_id,
                target_type: track.target_type,
                target_id: track.target_id,
                status: 'completed',
                listened_seconds: track.duration_est_sec,
              }),
            })
              .then(() => refreshGuide())
              .catch(() => undefined);
          }
        };
        setStatus('playing');
        void audio.play().catch(() => {
          setError('Audio playback blocked — tap Play to start.');
          setStatus('paused');
        });
        return;
      }

      if (!speechSupported) {
        setStatus('paused');
        setError('Voice synthesis is unavailable in this browser — reading captions mode.');
        return;
      }

      setError(null);
      setStatus('playing');

      const speakIndex = (idx: number) => {
        if (playbackRunIdRef.current !== runId) return;
        if (idx >= track.segments.length) {
          setStatus('idle');
          setActiveSegmentIndex(0);
          if (sessionId) {
            void fetchJson(`/v1/session/${encodeURIComponent(sessionId)}/audio/progress`, {
              method: 'POST',
              body: JSON.stringify({
                track_id: track.track_id,
                target_type: track.target_type,
                target_id: track.target_id,
                status: 'completed',
                listened_seconds: track.duration_est_sec,
              }),
            })
              .then(() => refreshGuide())
              .catch(() => undefined);
          }
          return;
        }

        const seg = track.segments[idx];
        if (!seg) return;
        setActiveSegmentIndex(idx);

        const utterance = new SpeechSynthesisUtterance(seg.text);
        utterance.lang = track.persona.voice_profile.voice_lang_tag;
        utterance.rate = track.persona.voice_profile.rate;
        utterance.pitch = track.persona.voice_profile.pitch;
        utterance.volume = 1.0;
        const availableVoices = voicesRef.current.length
          ? voicesRef.current
          : window.speechSynthesis.getVoices();
        const voice = pickBestVoice(track.persona.voice_profile.voice_lang_tag, availableVoices);
        if (voice) utterance.voice = voice;

        utterance.onend = () => {
          if (playbackRunIdRef.current !== runId) return;
          speakIndex(idx + 1);
        };
        utterance.onerror = (ev) => {
          if (playbackRunIdRef.current !== runId) return;
          if (ev.error === 'canceled' || ev.error === 'interrupted') return;
          setError(`Voice playback issue (${ev.error}) — tap Play to retry.`);
          setStatus('paused');
        };

        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utterance);
      };

      const targetIdx = Math.max(0, Math.min(startIndex, track.segments.length - 1));
      speakTimerRef.current = window.setTimeout(() => {
        if (playbackRunIdRef.current !== runId) return;
        speakIndex(targetIdx);
      }, 60);
    },
    [cancelAllSpeech, refreshGuide, sessionId, speechSupported],
  );

  const playTarget = useCallback(
    async (
      targetType: AudioTrackTargetType,
      targetId: string,
      preview?: { ageTier?: AudioAgeTier; lens?: AudioInterestLens },
    ) => {
      if (!sessionId) return;
      setError(null);
      setStatus('loading');
      try {
        const params = new URLSearchParams({
          target_type: targetType,
          target_id: targetId,
        });
        if (preview?.ageTier) params.set('preview_age_tier', preview.ageTier);
        if (preview?.lens) params.set('preview_lens', preview.lens);

        const track = await fetchJson<PersonalizedAudioTrack>(
          `/v1/session/${encodeURIComponent(sessionId)}/audio/track?${params.toString()}`,
        );
        setCurrentTrack(track);
        setActiveSegmentIndex(0);

        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: track.language === 'ar' ? track.title.ar : track.title.en,
            artist:
              track.language === 'ar'
                ? `المتحف المصري الكبير · ${track.persona.age_tier_label.ar}`
                : `GEM Smart Headset · ${track.persona.age_tier_label.en}`,
            album:
              track.language === 'ar'
                ? track.persona.interest_lens_label.ar
                : track.persona.interest_lens_label.en,
          });
        }

        void fetchJson(`/v1/session/${encodeURIComponent(sessionId)}/audio/progress`, {
          method: 'POST',
          body: JSON.stringify({
            track_id: track.track_id,
            target_type: track.target_type,
            target_id: track.target_id,
            status: 'started',
          }),
        }).catch(() => undefined);

        speakSegmentsFrom(track, 0);
      } catch (err) {
        setStatus('idle');
        setError(err instanceof Error ? err.message : 'Unable to load audio track');
      }
    },
    [sessionId, speakSegmentsFrom],
  );

  const togglePlayPause = useCallback(() => {
    const track = currentTrackRef.current;
    if (!track) return;

    if (track.audio_url && audioElemRef.current) {
      if (status === 'playing') {
        audioElemRef.current.pause();
        setStatus('paused');
      } else {
        void audioElemRef.current.play();
        setStatus('playing');
      }
      return;
    }

    if (status === 'playing') {
      cancelAllSpeech();
      setStatus('paused');
    } else {
      speakSegmentsFrom(track, activeSegmentRef.current);
    }
  }, [cancelAllSpeech, speakSegmentsFrom, status]);

  const stopPlayback = useCallback(() => {
    cancelAllSpeech();
    setStatus('idle');
    setActiveSegmentIndex(0);
  }, [cancelAllSpeech]);

  const replaySegment = useCallback(() => {
    const track = currentTrackRef.current;
    if (!track) return;
    const prevIdx = Math.max(0, activeSegmentRef.current - 1);
    speakSegmentsFrom(track, prevIdx);
  }, [speakSegmentsFrom]);

  const playNextInQueue = useCallback(async () => {
    if (!guide?.queue.length) return;
    const current = currentTrackRef.current;
    const idx = current
      ? guide.queue.findIndex(
          (item) =>
            item.target_type === current.target_type && item.target_id === current.target_id,
        )
      : -1;
    const nextItem = guide.queue[(idx + 1) % guide.queue.length];
    if (nextItem) {
      await playTarget(nextItem.target_type, nextItem.target_id);
    }
  }, [guide, playTarget]);

  const updatePreferences = useCallback(
    async (patch: UpdateAudioPreferencesRequest) => {
      if (!sessionId) return;
      try {
        const res = await fetchJson<{
          session_id: string;
          preferences: AudioPreferences;
          persona: AudioPersona;
        }>(`/v1/session/${encodeURIComponent(sessionId)}/audio/preferences`, {
          method: 'PATCH',
          body: JSON.stringify(patch),
        });
        setGuide((prev) =>
          prev
            ? {
                ...prev,
                preferences: res.preferences,
                persona: res.persona,
              }
            : prev,
        );
        const active = currentTrackRef.current;
        if (
          active &&
          (patch.age_tier_override !== undefined ||
            patch.interest_lens_override !== undefined ||
            patch.speech_rate !== undefined)
        ) {
          await playTarget(active.target_type, active.target_id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update audio settings');
      }
    },
    [playTarget, sessionId],
  );

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        if (status !== 'playing') togglePlayPause();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (status === 'playing') togglePlayPause();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        void playNextInQueue();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        replaySegment();
      });
    } catch {
      // Some browsers restrict specific Media Session handlers
    }
  }, [playNextInQueue, replaySegment, status, togglePlayPause]);

  return (
    <AudioGuideContext.Provider
      value={{
        guide,
        currentTrack,
        status,
        activeSegmentIndex,
        drawerOpen,
        error,
        speechSupported,
        setDrawerOpen,
        refreshGuide,
        playTarget,
        togglePlayPause,
        stopPlayback,
        replaySegment,
        playNextInQueue,
        updatePreferences,
      }}
    >
      {children}
    </AudioGuideContext.Provider>
  );
}

export function useAudioGuide() {
  const ctx = useContext(AudioGuideContext);
  if (!ctx) {
    throw new Error('useAudioGuide must be used inside AudioGuideProvider');
  }
  return ctx;
}
