// Mirrors packages/server/src/types.ts -- the API response shapes

export interface Product {
  _id: string;
  title: string;
  description: string;
  category: string;
  type: string;
  price: number;
  width: number;
  height: number;
  depth: number;
}

export interface ImageAnalysis {
  category: string;
  type: string;
  style: string;
  material: string;
  color: string;
  sizeEstimate: 'small' | 'medium' | 'large';
  searchKeywords: string[];
  confidence: number;
}

export interface RankedResult {
  product: Product;
  score: number;
  matchReasons: string[];
}

export interface SearchResponse {
  results: RankedResult[];
  analysis: ImageAnalysis;
  meta: {
    totalCandidates: number;
    queryLayers: Array<'tight' | 'medium' | 'broad'>;
    searchTime: number;
    searchSessionId: string;
  };
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ApiKeyStatus {
  provider: string;
  isSet: boolean;
}

export type SupportedProvider = 'openai';

// ---------------------------------------------------------------------------
// Feedback Types
// ---------------------------------------------------------------------------

export type FeedbackRelevance = 'positive' | 'negative';

export interface FeedbackEntry {
  id: string;
  productId: string;
  searchSessionId: string;
  relevance: FeedbackRelevance;
  resultRank: number;
  resultScore: number;
  timestamp: string;
}

// ---------------------------------------------------------------------------
// Admin Config (mirrors GET /api/config response)
// ---------------------------------------------------------------------------

export interface SupportedModel {
  id: string;
  label: string;
}

export interface AdminConfig {
  maxCandidates: number;
  maxResults: number;
  minLayerResults: number;
  categoryBoost: number;
  typeBoost: number;
  textSearchWeight: number;
  dimensionSimilarityWeight: number;
  minScoreThreshold: number;
  reRankingEnabled: boolean;
  reRankingCandidates: number;
  aiTimeout: number;
  model: string;
  apiKeyStatus: { provider: string; isSet: boolean };
  supportedModels: SupportedModel[];
}

/** Editable fields (everything except read-only fields). */
export type AdminConfigEditable = Omit<AdminConfig, 'apiKeyStatus' | 'supportedModels'>;

export interface ConfigPreset {
  name: string;
  config: AdminConfigEditable;
  createdAt: string;
}
