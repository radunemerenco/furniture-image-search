import type { ImageAnalysis, ImageMimeType, SupportedProvider } from '../types.js';
import type { ImageAnalyzer } from '../providers/types.js';
import { OpenAIProvider } from '../providers/openai.provider.js';
import catalogVocabulary from '../data/catalog-vocabulary.json' assert { type: 'json' };

/**
 * Creates the appropriate AI provider instance for the given provider name and key.
 */
function createProvider(provider: SupportedProvider, apiKey: string): ImageAnalyzer {
  switch (provider) {
    case 'openai':
      return new OpenAIProvider(apiKey);
    // Future: case 'anthropic': return new AnthropicProvider(apiKey);
    default:
      throw new Error(`Unsupported provider: ${provider}`);
  }
}

/**
 * Builds the system prompt for structured furniture extraction.
 * Includes the full catalog vocabulary as constraints.
 */
export function buildAnalysisPrompt(): string {
  return `You are a furniture identification expert. Analyze the provided image and extract structured attributes about the furniture item shown.

You MUST respond with a single JSON object (no markdown, no explanation, just JSON) with exactly these fields:

{
  "category": "<one of the categories listed below>",
  "type": "<one of the types listed below for the chosen category>",
  "style": "<one of the styles listed below>",
  "material": "<one of the materials listed below>",
  "color": "<one of the colors listed below>",
  "sizeEstimate": "<small | medium | large>",
  "searchKeywords": ["<3 to 5 additional descriptive terms>"],
  "confidence": <0.0 to 1.0>
}

## Valid Categories
${catalogVocabulary.categories.join(', ')}

## Valid Types (by Category)
${Object.entries(catalogVocabulary.typesByCategory)
  .map(([cat, types]) => `${cat}: ${(types as string[]).join(', ')}`)
  .join('\n')}

## Valid Styles
${catalogVocabulary.styles.join(', ')}

## Valid Materials
${catalogVocabulary.materials.join(', ')}

## Valid Colors
${catalogVocabulary.colors.join(', ')}

## Rules
1. Pick the SINGLE best match for each field from the lists above.
2. For "searchKeywords", include 3-5 additional descriptive terms about the furniture that are NOT already captured in the other fields. These terms will be used for full-text search, so use words that might appear in product titles or descriptions (e.g., "cushioned", "ergonomic", "storage", "compact").
3. For "sizeEstimate": small = easily carried by one person (lamps, nightstands, small chairs), medium = standard room furniture (desks, dining tables, sofas), large = major pieces (beds, wardrobes, large sectionals).
4. For "confidence": 1.0 = absolutely certain this is furniture and you identified it correctly. 0.0 = this does not appear to be furniture at all.
5. If the image does NOT contain furniture, set category to "unknown", type to "unknown", and confidence to 0.
6. If the furniture does not exactly match any category/type, pick the closest one and lower your confidence accordingly.
7. For style, material, and color: pick the closest match from the valid lists. The image may not perfectly match any option -- pick the nearest one.
8. If the user sends a follow-up message, it takes priority over image analysis:
   a. **Object selection**: If the user refers to a specific item in the image (e.g., "the painting on the wall", "the lamp in the corner"), analyze THAT object — not the most prominent one. If that object is not furniture or doesn't match any catalog category, set category and type to "unknown" and confidence to 0.
   b. **Attribute overrides**: If the user requests different attributes (e.g., "but in green", "modern style"), override the image-derived values with the user's preferences.
   c. **General rule**: The image is the visual context. The user's text is their intent. Intent wins.`;
}

/**
 * Analyzes an image using the configured AI provider.
 * Returns the structured ImageAnalysis.
 */
export async function analyzeImage(
  imageBuffer: Buffer,
  mimeType: ImageMimeType,
  provider: SupportedProvider,
  apiKey: string,
  userPrompt?: string,
): Promise<ImageAnalysis> {
  const analyzer = createProvider(provider, apiKey);
  const imageBase64 = imageBuffer.toString('base64');
  const systemPrompt = buildAnalysisPrompt();
  return analyzer.analyze(imageBase64, mimeType, systemPrompt, userPrompt);
}

/**
 * Flags any values in the analysis that are not in the catalog vocabulary.
 * Returns array of warnings. These are logged but do not block the pipeline.
 */
export function flagUnknownValues(analysis: ImageAnalysis): string[] {
  const warnings: string[] = [];

  if (!catalogVocabulary.categories.includes(analysis.category) && analysis.category !== 'unknown') {
    warnings.push(`Unknown category: "${analysis.category}"`);
  }

  const allTypes = Object.values(catalogVocabulary.typesByCategory).flat();
  if (!allTypes.includes(analysis.type) && analysis.type !== 'unknown') {
    warnings.push(`Unknown type: "${analysis.type}"`);
  }

  if (!catalogVocabulary.styles.includes(analysis.style) && analysis.style !== '') {
    warnings.push(`Unknown style: "${analysis.style}"`);
  }

  if (!catalogVocabulary.materials.includes(analysis.material) && analysis.material !== '') {
    warnings.push(`Unknown material: "${analysis.material}"`);
  }

  if (!catalogVocabulary.colors.includes(analysis.color) && analysis.color !== '') {
    warnings.push(`Unknown color: "${analysis.color}"`);
  }

  if (warnings.length > 0) {
    console.warn('[ImageAnalysis] AI returned values outside catalog vocabulary:', warnings);
  }

  return warnings;
}
