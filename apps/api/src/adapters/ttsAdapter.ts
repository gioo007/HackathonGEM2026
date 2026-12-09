import type { PersonalizedAudioTrack } from '@gem/shared';

export interface TtsSynthesisResult {
  provider: 'browser_speech' | 'cloud_tts';
  audio_url?: string;
}

/**
 * Pluggable TTS adapter for Personalized Museum Audio Guide.
 *
 * - Default ('browser_speech'): Zero-cost, zero-latency, offline-capable playback via
 *   the PWA's Web Speech API driver with synchronized captions and Media Session controls.
 * - Optional ('cloud_tts'): Ready to plug in ElevenLabs / Google Cloud TTS / OpenAI TTS
 *   by setting TTS_PROVIDER and TTS_API_KEY in the environment without changing the frontend.
 */
export const ttsAdapter = {
  async synthesize(track: Pick<PersonalizedAudioTrack, 'track_id' | 'language' | 'script_text'>): Promise<TtsSynthesisResult> {
    const provider = process.env.TTS_PROVIDER?.toLowerCase();
    const apiKey = process.env.TTS_API_KEY;

    if (provider && apiKey && provider !== 'browser_speech') {
      // Cloud TTS hook: when configured, return a cached audio stream URL
      return {
        provider: 'cloud_tts',
        audio_url: `/v1/audio/stream/${encodeURIComponent(track.track_id)}`,
      };
    }

    return {
      provider: 'browser_speech',
    };
  },
};
