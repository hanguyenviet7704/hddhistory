import { Injectable, Logger } from '@nestjs/common';

import { Configuration } from '@base/config/configuration';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 60_000;
/** Thấp để câu bám dữ kiện; đúng giá trị đã đo. */
const TEMPERATURE = 0.2;

export class QuestionGenerationError extends Error {}

export interface IQuestionCallResult {
  text: string;
  /** `modelVersion` Gemini trả về (bí danh → phiên bản thật), hoặc tên cấu hình. */
  model: string;
}

/**
 * Một lượt gọi Gemini cho một câu hỏi. `fetch` trần, cùng cách và cùng cấu
 * hình (`GEMINI_API_KEY`, `GEMINI_MODEL` qua `Configuration`) với bộ sinh bài
 * học của learning-import — không có khoá thứ hai, không có SDK.
 */
@Injectable()
export class GeminiQuestionClient {
  private readonly logger = new Logger(GeminiQuestionClient.name);

  constructor(private readonly configuration: Configuration) {}

  private get apiKey(): string | undefined {
    return this.configuration.getGeminiApiKey?.trim() || undefined;
  }

  get model(): string {
    return this.configuration.getGeminiModel?.trim() || 'gemini-flash-latest';
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async generate(prompt: string): Promise<IQuestionCallResult> {
    const apiKey = this.apiKey;
    if (!apiKey) throw new QuestionGenerationError('GEMINI_API_KEY chưa cấu hình');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(
        `${API_BASE}/${encodeURIComponent(this.model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: TEMPERATURE,
              maxOutputTokens: 1024,
              responseMimeType: 'application/json',
            },
          }),
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        this.logger.warn(`Gemini ${response.status}: ${detail.slice(0, 300)}`);
        throw new QuestionGenerationError(`Gemini trả ${response.status}`);
      }

      const body: any = await response.json();
      const text = (body?.candidates?.[0]?.content?.parts ?? [])
        .map((p: { text?: string }) => p.text ?? '')
        .join('');
      if (!text) throw new QuestionGenerationError('Gemini trả rỗng');

      return { text, model: body?.modelVersion || this.model };
    } catch (error) {
      if (error instanceof QuestionGenerationError) throw error;
      throw new QuestionGenerationError(
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
