import OpenAI from 'openai';
import config, { SUPPORTED_MODELS } from '../config.js';
import { AppError } from '../errors.js';
import type { ImageAnalysis, ImageMimeType } from '../types.js';
import type { ImageAnalyzer } from './types.js';

export class OpenAIProvider implements ImageAnalyzer {
  private client: OpenAI;

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  async analyze(imageBase64: string, mimeType: ImageMimeType, systemPrompt: string, userPrompt?: string): Promise<ImageAnalysis> {
    let response: OpenAI.Chat.Completions.ChatCompletion;

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: systemPrompt,
      },
      {
        role: 'user',
        content: [
          {
            type: 'image_url',
            image_url: {
              url: `data:${mimeType};base64,${imageBase64}`,
              detail: 'low',
            },
          },
          {
            type: 'text',
            text: 'Analyze this furniture image and return the structured JSON as described in your instructions.',
          },
        ],
      },
    ];

    // Separate user message for text prompt — keeps image analysis and user intent distinct
    if (userPrompt) {
      messages.push({
        role: 'user',
        content: userPrompt,
      });
    }

    // Use the correct token parameter for this model
    const modelInfo = SUPPORTED_MODELS.find((m) => m.id === config.model);
    const tokenParam = modelInfo?.useMaxCompletionTokens
      ? { max_completion_tokens: 1024 }
      : { max_tokens: 1024 };

    try {
      response = await this.client.chat.completions.create({
        model: config.model,
        ...tokenParam,
        response_format: { type: 'json_object' },
        messages,
      }, {
        timeout: config.aiTimeout,
      });
    } catch (err: unknown) {
      return this.handleApiError(err);
    }

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new AppError('AI_PROVIDER_ERROR', 'AI provider returned an empty response.');
    }

    return this.parseResponse(content);
  }

  private parseResponse(content: string): ImageAnalysis {
    try {
      const parsed = JSON.parse(content);
      return this.validateAnalysis(parsed);
    } catch {
      // JSON parsing failed -- try to extract useful info from raw text
      console.error('[OpenAI] Failed to parse JSON response:', content.substring(0, 500));
      throw new AppError(
        'AI_PROVIDER_ERROR',
        'AI provider returned malformed response. Could not parse image analysis.',
        { rawResponse: content.substring(0, 500) }
      );
    }
  }

  private validateAnalysis(raw: Record<string, unknown>): ImageAnalysis {
    // Coerce and validate each field with sensible fallbacks
    const analysis: ImageAnalysis = {
      category: typeof raw.category === 'string' ? raw.category : 'unknown',
      type: typeof raw.type === 'string' ? raw.type : 'unknown',
      style: typeof raw.style === 'string' ? raw.style : '',
      material: typeof raw.material === 'string' ? raw.material : '',
      color: typeof raw.color === 'string' ? raw.color : '',
      sizeEstimate: this.parseSizeEstimate(raw.sizeEstimate),
      searchKeywords: this.parseKeywords(raw.searchKeywords),
      confidence: this.parseConfidence(raw.confidence),
    };
    return analysis;
  }

  private parseSizeEstimate(value: unknown): 'small' | 'medium' | 'large' {
    if (value === 'small' || value === 'medium' || value === 'large') return value;
    return 'medium';
  }

  private parseKeywords(value: unknown): string[] {
    if (Array.isArray(value)) {
      return value.filter((v): v is string => typeof v === 'string').slice(0, 5);
    }
    return [];
  }

  private parseConfidence(value: unknown): number {
    if (typeof value === 'number' && value >= 0 && value <= 1) return value;
    return 0.5;
  }

  private handleApiError(err: unknown): never {
    // Detect timeout
    if (err instanceof Error && err.message?.includes('timeout')) {
      throw new AppError('AI_PROVIDER_TIMEOUT', 'AI analysis timed out. Please try again.');
    }

    // Detect auth errors (invalid API key)
    if (
      err instanceof Error &&
      'status' in err &&
      (err as { status: number }).status === 401
    ) {
      throw new AppError('INVALID_API_KEY', 'The configured API key was rejected by the AI provider. Please check your key.');
    }

    // Detect rate limiting
    if (
      err instanceof Error &&
      'status' in err &&
      (err as { status: number }).status === 429
    ) {
      throw new AppError('AI_PROVIDER_ERROR', 'AI provider rate limit exceeded. Please wait and try again.');
    }

    // Generic provider error
    const message = err instanceof Error ? err.message : 'Unknown error';
    throw new AppError('AI_PROVIDER_ERROR', `AI provider error: ${message}`);
  }
}
