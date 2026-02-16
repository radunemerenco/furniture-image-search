import type { ImageAnalysis, ImageMimeType } from '../types.js';

export interface ImageAnalyzer {
  analyze(imageBase64: string, mimeType: ImageMimeType, systemPrompt: string, userPrompt?: string): Promise<ImageAnalysis>;
}
