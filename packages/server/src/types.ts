// ---------------------------------------------------------------------------
// Product (as stored in MongoDB)
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Image Analysis (output of AI vision analysis)
// ---------------------------------------------------------------------------

export interface ImageAnalysis {
  category: string;                              // One of 15 known categories, or "unknown"
  type: string;                                  // One of 62 known types, or "unknown"
  style: string;                                 // One of 12 known styles
  material: string;                              // One of 14 known materials
  color: string;                                 // One of 14 known colors
  sizeEstimate: 'small' | 'medium' | 'large';
  searchKeywords: string[];                      // 3-5 additional descriptive terms
  confidence: number;                            // 0-1, model's self-assessed confidence
}

// ---------------------------------------------------------------------------
// Search Pipeline Types
// ---------------------------------------------------------------------------

/** A product returned from MongoDB with its textScore attached. */
export interface CandidateProduct {
  product: Product;
  textScore: number;
  /** Which query layer found this product. */
  layer: 'tight' | 'medium' | 'broad';
}

/** A ranked product ready for the API response. */
export interface RankedResult {
  product: Product;
  score: number;            // 0-100 normalized
  matchReasons: string[];   // Human-readable explanations
}

// ---------------------------------------------------------------------------
// API Response Types
// ---------------------------------------------------------------------------

export interface SearchResponse {
  results: RankedResult[];
  analysis: ImageAnalysis;
  meta: {
    totalCandidates: number;
    queryLayers: Array<'tight' | 'medium' | 'broad'>;
    searchTime: number;     // Total pipeline time in ms
    searchSessionId: string; // Unique ID linking feedback to this search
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
  timestamp: string;       // ISO 8601
}

// ---------------------------------------------------------------------------
// Evaluation Types
// ---------------------------------------------------------------------------

export interface TestCase {
  id: string;
  description: string;
  imageSource: string;
  expectedCategory: string;
  expectedType: string;
  expectedKeywords: string[];
  difficulty: 'easy' | 'medium' | 'hard';
  notes: string;
}

export interface EvaluationReport {
  expectedCategory: string;
  expectedType: string;
  expectedKeywords: string[];
  detectedCategory: string;
  detectedType: string;
  categoryMatch: boolean;
  typeMatch: boolean;
  confidence: number;
  totalResults: number;
  resultsWithCategoryMatch: number;
  resultsWithTypeMatch: number;
  keywordHits: Record<string, boolean>;
  precision5: number;
  results: RankedResult[];
  analysis: ImageAnalysis;
  meta: SearchResponse['meta'];
}

// ---------------------------------------------------------------------------
// Provider Types
// ---------------------------------------------------------------------------

export type SupportedProvider = 'openai';
// Future: 'anthropic' | 'google'

export type ImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';
