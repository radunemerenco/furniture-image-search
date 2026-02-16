export interface SupportedModel {
  id: string;
  label: string;
  /** If true, uses `max_completion_tokens` instead of `max_tokens` in the OpenAI API. */
  useMaxCompletionTokens: boolean;
}

export const SUPPORTED_MODELS: SupportedModel[] = [
  { id: 'gpt-4o', label: 'GPT-4o', useMaxCompletionTokens: false },
  { id: 'gpt-4o-mini', label: 'GPT-4o Mini', useMaxCompletionTokens: false },
  { id: 'gpt-4.1', label: 'GPT-4.1', useMaxCompletionTokens: true },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', useMaxCompletionTokens: true },
  { id: 'gpt-4.1-nano', label: 'GPT-4.1 Nano', useMaxCompletionTokens: true },
  { id: 'gpt-5', label: 'GPT-5', useMaxCompletionTokens: true },
  { id: 'gpt-5-mini', label: 'GPT-5 Mini', useMaxCompletionTokens: true },
  { id: 'gpt-5.1', label: 'GPT-5.1', useMaxCompletionTokens: true },
  { id: 'gpt-5.1-mini', label: 'GPT-5.1 Mini', useMaxCompletionTokens: true },
  { id: 'gpt-5.2', label: 'GPT-5.2', useMaxCompletionTokens: true },
  { id: 'gpt-5.2-mini', label: 'GPT-5.2 Mini', useMaxCompletionTokens: true },
];

export interface SearchConfig {
  // Search
  maxCandidates: number;
  maxResults: number;
  minLayerResults: number;

  // Ranking
  categoryBoost: number;
  typeBoost: number;
  textSearchWeight: number;
  dimensionSimilarityWeight: number;
  minScoreThreshold: number;

  // Re-ranking
  reRankingEnabled: boolean;
  reRankingCandidates: number;

  // AI
  aiTimeout: number;
  model: string;

  // Upload
  maxImageSize: number;
  allowedMimeTypes: string[];
}

const config: SearchConfig = {
  maxCandidates: 20,
  maxResults: 10,
  minLayerResults: 5,

  categoryBoost: 1.5,
  typeBoost: 1.3,
  textSearchWeight: 1.0,
  dimensionSimilarityWeight: 0.0,
  minScoreThreshold: 0,

  reRankingEnabled: false,
  reRankingCandidates: 10,

  aiTimeout: 30_000,
  model: 'gpt-4o',

  maxImageSize: 5 * 1024 * 1024,  // 5 MB
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
};

export default config;
