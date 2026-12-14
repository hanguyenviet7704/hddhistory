import { spawn } from 'child_process';

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Vietnamese speech synthesis with Kokoro-Vietnamese, served by the small
 * Python process in `video/tools/kokoro_server.py` (ONNX, CPU, no network).
 *
 * Free like Edge but self-hosted: there is no quota and no per-character cost,
 * so none of Vbee's budget machinery applies. What it does share with Vbee is
 * that it is CPU-bound and has its own ceiling, so [VoiceoverService] pools its
 * calls separately from Edge's.
 *
 * The sidecar returns 24 kHz WAV. It is encoded here to the same format Edge
 * produces (24 kHz, mono, 48 kbps mp3) so that clips of different engines can
 * never differ in a way ffmpeg's concat-copy would choke on.
 */

/** The `audio.voices[lang]` prefix that marks a clip as Kokoro's. */
export const KOKORO_VOICE_PREFIX = 'kokoro:';

/** `kokoro:<voice>` → `<voice>`; anything else → null. */
export function parseKokoroVoice(voiceName?: string): string | null {
  if (!voiceName?.startsWith(KOKORO_VOICE_PREFIX)) return null;
  return voiceName.slice(KOKORO_VOICE_PREFIX.length) || null;
}

export function toKokoroVoiceName(voice: string): string {
  return `${KOKORO_VOICE_PREFIX}${voice}`;
}

const MAX_SYNTH_ATTEMPTS = 2;
// A long card on CPU takes tens of seconds; this is the ceiling, not the norm.
const HTTP_TIMEOUT_MS = 180_000;
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';

@Injectable()
export class KokoroTtsService {
  private readonly logger = new Logger(KokoroTtsService.name);

  constructor(private readonly configService: ConfigService) {}

  /** Base URL of the sidecar; empty = Kokoro is not available here. */
  private get baseUrl(): string {
    return (this.configService.get<string>('KOKORO_URL') || '').replace(
      /\/+$/,
      '',
    );
  }

  get isConfigured(): boolean {
    return this.baseUrl.length > 0;
  }

  /** Narrator used for Vietnamese on courses switched to Kokoro. */
  get defaultVoice(): string {
    return this.configService.get<string>('KOKORO_VOICE') || 'diem_trinh';
  }

  /** Concurrent calls. The model is CPU-bound, so keep this low. */
  get concurrency(): number {
    const configured = Number(
      this.configService.get<string>('KOKORO_CONCURRENCY'),
    );
    return Number.isFinite(configured) && configured > 0
      ? Math.floor(configured)
      : 2;
  }

  private get speed(): number {
    const configured = Number(this.configService.get<string>('KOKORO_SPEED'));
    return Number.isFinite(configured) && configured > 0 ? configured : 1;
  }

  async synthesizeMp3(text: string, voice: string): Promise<Buffer> {
    if (!this.isConfigured) {
      throw new Error('Kokoro is not configured (KOKORO_URL)');
    }
    let lastError = new Error('synthesis never ran');
    for (let attempt = 1; attempt <= MAX_SYNTH_ATTEMPTS; attempt++) {
      try {
        return await this.wavToMp3(await this.fetchWav(text, voice));
      } catch (error) {
        lastError = error as Error;
        // A rejected request (bad voice, empty text) will be rejected again.
        if ((error as any).permanent) break;
        if (attempt < MAX_SYNTH_ATTEMPTS) {
          this.logger.warn(
            `Retrying Kokoro synthesis (voice=${voice}): ${lastError.message}`,
          );
        }
      }
    }
    throw new Error(`kokoro failed (voice=${voice}): ${lastError.message}`);
  }

  private async fetchWav(text: string, voice: string): Promise<Buffer> {
    const res = await fetch(`${this.baseUrl}/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice, speed: this.speed }),
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      const error = new Error(`HTTP ${res.status} ${detail.slice(0, 200)}`);
      (error as any).permanent = res.status >= 400 && res.status < 500;
      throw error;
    }
    const wav = Buffer.from(await res.arrayBuffer());
    if (!wav.length) throw new Error('empty audio');
    return wav;
  }

  private wavToMp3(wav: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const ff = spawn(
        FFMPEG,
        ['-v', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', '24000']
          .concat(['-b:a', '48k', '-f', 'mp3', 'pipe:1']),
        { stdio: ['pipe', 'pipe', 'pipe'] },
      );
      const out: Buffer[] = [];
      let err = '';
      ff.stdout.on('data', (chunk: Buffer) => out.push(chunk));
      ff.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()));
      ff.on('error', reject);
      ff.stdin.on('error', () => undefined); // surfaced by the exit code instead
      ff.on('close', (code) => {
        const mp3 = Buffer.concat(out);
        if (code === 0 && mp3.length) return resolve(mp3);
        reject(new Error(`ffmpeg exit ${code}: ${err.slice(0, 200)}`));
      });
      ff.stdin.end(wav);
    });
  }
}
