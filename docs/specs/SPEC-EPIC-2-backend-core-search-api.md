# Technical Specification: Epic 2 -- Backend Core Search API

**Status:** Ready for Implementation
**Date:** 2026-02-16
**Brief:** `docs/BRIEF-EPIC-2-backend-core-search-api.md`
**Stories:** B-1, B-2, B-3, B-4, B-5, B-8

---

## Table of Contents

1. [Overview](#1-overview)
2. [File & Folder Structure](#2-file--folder-structure)
3. [Dependencies](#3-dependencies)
4. [Shared Types & Interfaces](#4-shared-types--interfaces)
5. [Configuration Module](#5-configuration-module)
6. [Error Handling Infrastructure (B-8)](#6-error-handling-infrastructure-b-8)
7. [API Key Management (B-1)](#7-api-key-management-b-1)
8. [Image Analysis Service (B-3)](#8-image-analysis-service-b-3)
9. [Catalog Search Service (B-4)](#9-catalog-search-service-b-4)
10. [Result Ranking Service (B-5)](#10-result-ranking-service-b-5)
11. [Search Endpoint -- The Orchestrator (B-2)](#11-search-endpoint----the-orchestrator-b-2)
12. [Express Application Setup](#12-express-application-setup)
13. [MongoDB Connection](#13-mongodb-connection)
14. [Testing Strategy](#14-testing-strategy)
15. [Implementation Order](#15-implementation-order)
16. [Appendix: AI Prompt](#16-appendix-ai-prompt)

---

## 1. Overview

This spec defines the complete backend for the image-based product search pipeline. A user sets their OpenAI API key, uploads a furniture image, and receives ranked product matches from the MongoDB catalog.

The backend is a single Express 5 server (Node.js + TypeScript) that exposes 4 HTTP endpoints. Internally, the request pipeline flows through 3 services: image analysis, catalog search, and result ranking.

```
POST /api/search (multipart image)
  |
  v
[Validate image] --> [Image Analysis Service] --> [Catalog Search Service] --> [Ranking Service]
                          |                              |                          |
                     OpenAI GPT-4o                  MongoDB Atlas              Heuristic scoring
                          |                              |                          |
                          v                              v                          v
                    ImageAnalysis               CandidateProduct[]          RankedResult[]
                                                                                   |
                                                                                   v
                                                                           SearchResponse (JSON)
```

---

## 2. File & Folder Structure

All new files go under `packages/server/src/`. The structure separates concerns into clear modules.

```
packages/server/src/
  index.ts                    # Express app setup, server startup (exists, will be rewritten)
  app.ts                      # Express app factory (createApp function)
  config.ts                   # Search/ranking/upload configuration defaults
  types.ts                    # All shared TypeScript types and interfaces
  errors.ts                   # AppError class and error codes
  middleware/
    error-handler.ts          # Global Express error handler middleware
    validate-image.ts         # Multer setup + image validation middleware
  routes/
    api-key.routes.ts         # POST/GET/DELETE /api/config/api-key
    search.routes.ts          # POST /api/search
  services/
    api-key.service.ts        # In-memory API key store
    image-analysis.service.ts # Orchestrates AI call and response parsing
    catalog-search.service.ts # Layered MongoDB query execution
    ranking.service.ts        # Heuristic scoring and result ordering
  providers/
    types.ts                  # ImageAnalyzer interface
    openai.provider.ts        # OpenAI GPT-4o implementation
  db.ts                       # MongoDB client singleton
```

**Rationale for structure:**
- `services/` contains business logic with no HTTP awareness. Each service is a plain function or class that can be tested by calling it directly.
- `routes/` contains thin HTTP handlers that validate input, call services, and format output.
- `providers/` isolates AI provider specifics behind an interface. Adding Anthropic later means adding one file here.
- `middleware/` contains reusable Express middleware (error handling, multer/image validation).
- `types.ts` at the root of `src/` holds all shared types so there is one canonical place to look.

---

## 3. Dependencies

New dependencies to add to `packages/server/package.json`:

```
dependencies:
  multer: ^2.0.1       # Multipart form parsing with memory storage
  openai: ^5.8.0       # Official OpenAI SDK (v5, ships with TypeScript types)

devDependencies:
  @types/multer: ^2.0.0  # Type definitions for multer (check if needed -- multer v2 may ship types)
```

**No other dependencies are needed.** Express, cors, and mongodb are already installed. We do not add a validation library (zod, joi, etc.) -- the types are simple enough that manual validation is clearer and avoids a new dependency. We do not add a logger library -- `console.error` with structured context is sufficient for a take-home demo.

Install command:
```bash
cd packages/server && pnpm add multer openai && pnpm add -D @types/multer
```

**Note on multer version:** Express 5 compatibility should be verified. If multer v2 does not work with Express 5, fall back to multer v1 (`pnpm add multer@1`). Test during implementation.

---

## 4. Shared Types & Interfaces

**File: `packages/server/src/types.ts`**

This file is the single source of truth for all domain types used across services, routes, and providers.

```typescript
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
// Provider Types
// ---------------------------------------------------------------------------

export type SupportedProvider = 'openai';
// Future: 'anthropic' | 'google'

export type ImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';
```

---

## 5. Configuration Module

**File: `packages/server/src/config.ts`**

A plain object with sensible defaults. Extracted so B-7 can later expose it via an HTTP endpoint without touching business logic.

```typescript
export interface SearchConfig {
  // Search
  maxCandidates: number;
  maxResults: number;
  minLayerResults: number;

  // Ranking
  categoryBoost: number;
  typeBoost: number;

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

  aiTimeout: 30_000,
  model: 'gpt-4o',

  maxImageSize: 5 * 1024 * 1024,  // 5 MB
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
};

export default config;
```

**Design decision:** This is a mutable module-level object, not a frozen constant. When B-7 is implemented, the admin endpoint will mutate these values at runtime via `config.categoryBoost = newValue`. This is safe because the server is single-user and single-process. No need for a more sophisticated state management pattern.

---

## 6. Error Handling Infrastructure (B-8)

### 6.1 AppError Class

**File: `packages/server/src/errors.ts`**

```typescript
export const ErrorCode = {
  NO_API_KEY: 'NO_API_KEY',
  INVALID_API_KEY: 'INVALID_API_KEY',
  INVALID_IMAGE: 'INVALID_IMAGE',
  AI_PROVIDER_ERROR: 'AI_PROVIDER_ERROR',
  AI_PROVIDER_TIMEOUT: 'AI_PROVIDER_TIMEOUT',
  CATALOG_UNAVAILABLE: 'CATALOG_UNAVAILABLE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = typeof ErrorCode[keyof typeof ErrorCode];

const httpStatusMap: Record<ErrorCode, number> = {
  NO_API_KEY: 401,
  INVALID_API_KEY: 401,
  INVALID_IMAGE: 400,
  AI_PROVIDER_ERROR: 502,
  AI_PROVIDER_TIMEOUT: 504,
  CATALOG_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly httpStatus: number;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatusMap[code];
    this.details = details;
  }
}
```

**Usage example:**
```typescript
throw new AppError('NO_API_KEY', 'No API key configured. Please set your API key first.');
```

### 6.2 Global Error Handler Middleware

**File: `packages/server/src/middleware/error-handler.ts`**

```typescript
import { ErrorRequestHandler } from 'express';
import { AppError, ErrorCode } from '../errors.js';
import type { ErrorResponse } from '../types.js';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // Log full error server-side (including stack trace)
  console.error('[Error]', {
    code: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
    message: err.message,
    stack: err.stack,
    details: err instanceof AppError ? err.details : undefined,
  });

  if (err instanceof AppError) {
    const body: ErrorResponse = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined && { details: err.details }),
      },
    };
    res.status(err.httpStatus).json(body);
    return;
  }

  // Multer-specific errors (file too large, etc.)
  if (err.code === 'LIMIT_FILE_SIZE') {
    const body: ErrorResponse = {
      error: {
        code: ErrorCode.INVALID_IMAGE,
        message: 'Image file is too large. Maximum size is 5 MB.',
      },
    };
    res.status(400).json(body);
    return;
  }

  // Unknown errors -- do not expose internals
  const body: ErrorResponse = {
    error: {
      code: ErrorCode.INTERNAL_ERROR,
      message: 'An unexpected error occurred.',
    },
  };
  res.status(500).json(body);
};
```

**Key behaviors:**
- `AppError` instances are formatted cleanly with their code and message.
- Multer file-size errors are caught and translated to `INVALID_IMAGE`.
- All other errors return a generic `INTERNAL_ERROR` with no stack trace exposed.
- All errors are logged to console with full context before the response is sent.

**Express 5 note:** Express 5 natively handles async errors (rejected promises from async route handlers propagate to the error handler without needing `express-async-errors`). Verify this during implementation; if it does not work as expected, wrap route handlers with a try/catch.

---

## 7. API Key Management (B-1)

### 7.1 API Key Service

**File: `packages/server/src/services/api-key.service.ts`**

This is purposefully trivial -- a module-level variable holding the current key.

```typescript
import type { SupportedProvider } from '../types.js';

interface StoredKey {
  provider: SupportedProvider;
  apiKey: string;
}

let currentKey: StoredKey | null = null;

export function setApiKey(provider: SupportedProvider, apiKey: string): void {
  currentKey = { provider, apiKey };
}

export function getApiKey(): StoredKey | null {
  return currentKey;
}

export function clearApiKey(): void {
  currentKey = null;
}

export function hasApiKey(): boolean {
  return currentKey !== null;
}
```

**Why a module singleton instead of a class?** There is exactly one key at a time, one server process, and no need for multiple instances. A module variable is the simplest correct implementation. When B-7 adds session support (if ever), this can be refactored.

### 7.2 API Key Routes

**File: `packages/server/src/routes/api-key.routes.ts`**

```typescript
import { Router } from 'express';
import { setApiKey, getApiKey, clearApiKey } from '../services/api-key.service.js';
import type { ApiKeyStatus, SupportedProvider } from '../types.js';
import { AppError } from '../errors.js';

const SUPPORTED_PROVIDERS: SupportedProvider[] = ['openai'];

const router = Router();

// POST /api/config/api-key
router.post('/', (req, res) => {
  const { provider, apiKey } = req.body;

  // Validate provider
  if (!provider || typeof provider !== 'string') {
    throw new AppError('INVALID_IMAGE', 'Missing or invalid "provider" field.');
    // Note: reusing INVALID_IMAGE is wrong here. See below.
  }
  if (!SUPPORTED_PROVIDERS.includes(provider as SupportedProvider)) {
    throw new AppError('INVALID_IMAGE', `Unsupported provider "${provider}". Supported: ${SUPPORTED_PROVIDERS.join(', ')}`);
  }

  // Validate apiKey
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    throw new AppError('INVALID_IMAGE', 'Missing or invalid "apiKey" field.');
  }

  setApiKey(provider as SupportedProvider, apiKey.trim());
  res.json({ provider, isSet: true });
});

// GET /api/config/api-key
router.get('/', (_req, res) => {
  const key = getApiKey();
  const status: ApiKeyStatus = key
    ? { provider: key.provider, isSet: true }
    : { provider: '', isSet: false };
  res.json(status);
});

// DELETE /api/config/api-key
router.delete('/', (_req, res) => {
  clearApiKey();
  res.json({ provider: '', isSet: false });
});

export default router;
```

**Correction on error codes:** The brief's error taxonomy does not define a code for "bad request body on config endpoints" because these are simple config endpoints, not part of the search pipeline. We should add a lightweight validation error rather than misusing `INVALID_IMAGE`. The simplest approach: respond with a 400 directly without going through `AppError`, since these are trivial validation failures on config endpoints.

**Revised validation approach for the route handler:**

```typescript
// POST /api/config/api-key
router.post('/', (req, res) => {
  const { provider, apiKey } = req.body;

  if (!provider || !SUPPORTED_PROVIDERS.includes(provider)) {
    res.status(400).json({
      error: {
        code: 'INVALID_REQUEST',
        message: `Invalid or missing "provider". Supported: ${SUPPORTED_PROVIDERS.join(', ')}`,
      },
    });
    return;
  }

  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    res.status(400).json({
      error: {
        code: 'INVALID_REQUEST',
        message: 'Missing or empty "apiKey" field.',
      },
    });
    return;
  }

  setApiKey(provider as SupportedProvider, apiKey.trim());
  res.json({ provider, isSet: true });
});
```

This is cleaner. Config endpoint validation does not need the full `AppError` machinery. Use simple inline 400 responses.

### 7.3 API Contract

**POST /api/config/api-key**

Request:
```json
{
  "provider": "openai",
  "apiKey": "sk-..."
}
```

Response (200):
```json
{
  "provider": "openai",
  "isSet": true
}
```

Error (400):
```json
{
  "error": {
    "code": "INVALID_REQUEST",
    "message": "Invalid or missing \"provider\". Supported: openai"
  }
}
```

**GET /api/config/api-key**

Response (200) when key is set:
```json
{
  "provider": "openai",
  "isSet": true
}
```

Response (200) when no key:
```json
{
  "provider": "",
  "isSet": false
}
```

**DELETE /api/config/api-key**

Response (200):
```json
{
  "provider": "",
  "isSet": false
}
```

---

## 8. Image Analysis Service (B-3)

### 8.1 Provider Interface

**File: `packages/server/src/providers/types.ts`**

```typescript
import type { ImageAnalysis, ImageMimeType } from '../types.js';

export interface ImageAnalyzer {
  analyze(imageBase64: string, mimeType: ImageMimeType): Promise<ImageAnalysis>;
}
```

This is the only contract between the analysis service and any AI provider. Adding Anthropic or Google means creating a new file that implements `ImageAnalyzer`.

### 8.2 OpenAI Provider Implementation

**File: `packages/server/src/providers/openai.provider.ts`**

```typescript
import OpenAI from 'openai';
import config from '../config.js';
import { AppError } from '../errors.js';
import type { ImageAnalysis, ImageMimeType } from '../types.js';
import type { ImageAnalyzer } from './types.js';
import { buildAnalysisPrompt } from '../services/image-analysis.service.js';

export class OpenAIProvider implements ImageAnalyzer {
  private client: OpenAI;

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  async analyze(imageBase64: string, mimeType: ImageMimeType): Promise<ImageAnalysis> {
    const prompt = buildAnalysisPrompt();

    let response: OpenAI.Chat.Completions.ChatCompletion;
    try {
      response = await this.client.chat.completions.create({
        model: config.model,
        max_tokens: 1024,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: prompt,
          },
          {
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mimeType};base64,${imageBase64}`,
                  detail: 'low',  // 'low' is cheaper and sufficient for furniture identification
                },
              },
              {
                type: 'text',
                text: 'Analyze this furniture image and return the structured JSON as described in your instructions.',
              },
            ],
          },
        ],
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
```

**Design decisions:**

- **`detail: 'low'`** on the image URL. GPT-4o vision accepts `low`, `high`, or `auto`. Low detail uses fewer tokens (85 tokens fixed) and is sufficient for identifying furniture category, style, and material. This keeps costs minimal. If analysis quality is poor during testing, upgrade to `auto`.
- **`response_format: { type: 'json_object' }`** enables JSON mode so the model is constrained to output valid JSON. This eliminates most parsing failures.
- **Defensive parsing** in `validateAnalysis`: every field has a fallback. If the AI returns `category: 123` instead of a string, we default to `"unknown"`. The pipeline never crashes on bad AI output.
- **Error classification** in `handleApiError`: distinguishes timeout, auth failure, rate limiting, and generic errors. Each maps to the correct `AppError` code.

### 8.3 Image Analysis Service

**File: `packages/server/src/services/image-analysis.service.ts`**

This service is the bridge between the route handler and the AI provider. It handles provider selection and prompt construction.

```typescript
import catalogVocabulary from '../../../data/catalog-vocabulary.json' assert { type: 'json' };
// Note: adjust the import path based on the final resolution strategy.
// Alternative: read the file at startup with fs.readFileSync and JSON.parse.

import type { ImageAnalysis, ImageMimeType, SupportedProvider } from '../types.js';
import type { ImageAnalyzer } from '../providers/types.js';
import { OpenAIProvider } from '../providers/openai.provider.js';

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
 * Analyzes an image using the configured AI provider.
 * Returns the structured ImageAnalysis and the raw AI response for debugging.
 */
export async function analyzeImage(
  imageBuffer: Buffer,
  mimeType: ImageMimeType,
  provider: SupportedProvider,
  apiKey: string,
): Promise<ImageAnalysis> {
  const analyzer = createProvider(provider, apiKey);
  const imageBase64 = imageBuffer.toString('base64');
  return analyzer.analyze(imageBase64, mimeType);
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
7. For style, material, and color: pick the closest match from the valid lists. The image may not perfectly match any option -- pick the nearest one.`;
}
```

**Import strategy for catalog vocabulary:** The JSON file is at `data/catalog-vocabulary.json` relative to the project root. Since the server runs from `packages/server/`, a relative import like `../../../data/catalog-vocabulary.json` works with `resolveJsonModule: true` in tsconfig but is fragile. A more robust approach:

**Recommended approach:** Read the file at module load time using `fs.readFileSync` and `JSON.parse`. This avoids JSON import assertions (which have varying support) and path resolution issues.

```typescript
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const vocabPath = resolve(__dirname, '../../../../data/catalog-vocabulary.json');
const catalogVocabulary = JSON.parse(readFileSync(vocabPath, 'utf-8'));
```

Alternatively, copy `catalog-vocabulary.json` into `packages/server/src/data/` and import from there. This is simpler and makes the server package self-contained. **Decision: Copy the file.** It is small (< 2 KB), read-only, and avoids path gymnastics. The server package should not depend on files outside its directory.

```
packages/server/src/
  data/
    catalog-vocabulary.json    # Copied from project root data/
```

Then the import becomes:
```typescript
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const catalogVocabulary = JSON.parse(
  readFileSync(resolve(__dirname, '../data/catalog-vocabulary.json'), 'utf-8')
) as {
  categories: string[];
  typesByCategory: Record<string, string[]>;
  styles: string[];
  materials: string[];
  colors: string[];
};
```

### 8.4 Vocabulary Validation

The brief says: "if the AI returns a category not in the known list, it is flagged but not rejected." The service should log a warning but let the pipeline continue. This validation is lightweight:

```typescript
// In image-analysis.service.ts, after getting the analysis back from the provider:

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
```

These warnings are logged server-side. They do not block the pipeline. The search proceeds with whatever values the AI returned -- even non-vocabulary values will contribute to the `$text` search string.

---

## 9. Catalog Search Service (B-4)

### 9.1 MongoDB Connection Singleton

**File: `packages/server/src/db.ts`**

```typescript
import { MongoClient, Db, Collection } from 'mongodb';
import type { Product } from './types.js';
import { AppError } from './errors.js';

let client: MongoClient | null = null;
let db: Db | null = null;

/**
 * Connect to MongoDB. Called once at server startup.
 * The connection string is read from the MONGODB_URI environment variable.
 */
export async function connectToDatabase(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not set.');
  }

  client = new MongoClient(uri);
  await client.connect();
  db = client.db();  // Uses the database name from the connection string
  console.log('[DB] Connected to MongoDB');
}

/**
 * Returns the products collection.
 * Throws CATALOG_UNAVAILABLE if the connection is not established.
 */
export function getProductsCollection(): Collection<Product> {
  if (!db) {
    throw new AppError('CATALOG_UNAVAILABLE', 'Catalog temporarily unavailable. Database not connected.');
  }
  return db.collection<Product>('products');
}

/**
 * Gracefully close the MongoDB connection.
 * Called on server shutdown.
 */
export async function disconnectFromDatabase(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    db = null;
    console.log('[DB] Disconnected from MongoDB');
  }
}
```

**Note on collection name:** The brief and spike assume the collection is named `products`. Verify this against the actual Atlas database during implementation. If different, update the string in `getProductsCollection()`.

### 9.2 Catalog Search Service

**File: `packages/server/src/services/catalog-search.service.ts`**

```typescript
import config from '../config.js';
import { getProductsCollection } from '../db.js';
import { AppError } from '../errors.js';
import type { ImageAnalysis, CandidateProduct, Product } from '../types.js';

/**
 * Builds the $text search string from the image analysis.
 * Combines style, material, type, color, and keywords.
 */
function buildSearchText(analysis: ImageAnalysis): string {
  return [
    analysis.style,
    analysis.material,
    analysis.type,
    analysis.color,
    ...analysis.searchKeywords,
  ]
    .filter(Boolean)
    .join(' ');
}

interface LayerResult {
  candidates: CandidateProduct[];
  layer: 'tight' | 'medium' | 'broad';
}

/**
 * Executes a single search layer against MongoDB.
 * Returns products with their textScores.
 */
async function executeLayer(
  searchText: string,
  filter: Record<string, unknown>,
  layer: 'tight' | 'medium' | 'broad',
  limit: number,
): Promise<LayerResult> {
  const collection = getProductsCollection();

  const query: Record<string, unknown> = {
    $text: { $search: searchText },
    ...filter,
  };

  try {
    const docs = await collection
      .find(query, {
        projection: {
          score: { $meta: 'textScore' },
          _id: 1,
          title: 1,
          description: 1,
          category: 1,
          type: 1,
          price: 1,
          width: 1,
          height: 1,
          depth: 1,
        },
      })
      .sort({ score: { $meta: 'textScore' } })
      .limit(limit)
      .toArray();

    return {
      candidates: docs.map((doc) => {
        const { score, ...productFields } = doc as Product & { score: number };
        return {
          product: productFields as unknown as Product,
          textScore: score,
          layer,
        };
      }),
      layer,
    };
  } catch (err) {
    // If MongoDB throws, wrap it
    const message = err instanceof Error ? err.message : 'Unknown database error';
    throw new AppError('CATALOG_UNAVAILABLE', `Catalog query failed: ${message}`);
  }
}

/**
 * Executes the layered search strategy.
 *
 * Layer 1 (Tight): $text + category + type filter
 * Layer 2 (Medium): $text + category filter only
 * Layer 3 (Broad): $text only
 *
 * Falls back to broader layers when results are insufficient.
 * Merges results from all executed layers, deduplicating by _id.
 */
export async function searchCatalog(
  analysis: ImageAnalysis,
): Promise<{ candidates: CandidateProduct[]; layersUsed: Array<'tight' | 'medium' | 'broad'> }> {
  const searchText = buildSearchText(analysis);

  if (!searchText.trim()) {
    // No search terms at all -- nothing to search for
    return { candidates: [], layersUsed: [] };
  }

  const seenIds = new Set<string>();
  const allCandidates: CandidateProduct[] = [];
  const layersUsed: Array<'tight' | 'medium' | 'broad'> = [];

  function addResults(results: CandidateProduct[]): void {
    for (const result of results) {
      const id = result.product._id.toString();
      if (!seenIds.has(id)) {
        seenIds.add(id);
        allCandidates.push(result);
      }
    }
  }

  const isKnownCategory = analysis.category && analysis.category !== 'unknown';
  const isKnownType = analysis.type && analysis.type !== 'unknown';

  // Layer 1: Tight (text + category + type)
  if (isKnownCategory && isKnownType) {
    const layer1 = await executeLayer(
      searchText,
      { category: analysis.category, type: analysis.type },
      'tight',
      config.maxCandidates,
    );
    addResults(layer1.candidates);
    layersUsed.push('tight');

    // If Layer 1 returned enough results, we still run broader layers
    // to fill the candidate pool, but Layer 1 results are preferred in ranking
    // because they carry the 'tight' layer tag.
  }

  // Layer 2: Medium (text + category)
  if (isKnownCategory && allCandidates.length < config.maxCandidates) {
    const remaining = config.maxCandidates - allCandidates.length;
    const layer2 = await executeLayer(
      searchText,
      { category: analysis.category },
      'medium',
      remaining + 5, // Fetch a few extra to account for dedup
    );
    addResults(layer2.candidates);
    layersUsed.push('medium');
  }

  // Layer 3: Broad (text only)
  if (allCandidates.length < config.maxCandidates) {
    const remaining = config.maxCandidates - allCandidates.length;
    const layer3 = await executeLayer(
      searchText,
      {},
      'broad',
      remaining + 5,
    );
    addResults(layer3.candidates);
    layersUsed.push('broad');
  }

  // Cap at maxCandidates
  return {
    candidates: allCandidates.slice(0, config.maxCandidates),
    layersUsed,
  };
}
```

**Key design decisions:**

1. **Deduplication by `_id`:** A product found in Layer 1 (tight) should not appear again from Layer 2 or 3. We use a `Set` of IDs. When a product is found in multiple layers, it keeps the tag from the most specific layer (since tight is checked first).

2. **Always attempt broader layers** if the candidate pool is not full. Even if Layer 1 returned 5 good results, Layer 2 and 3 fill the pool to 20 so the ranking service has more to work with.

3. **Skip layers when analysis is weak:** If category is "unknown", skip Layers 1 and 2 entirely. If type is "unknown" but category is known, skip Layer 1 only.

4. **Fetch a few extra per layer** (`remaining + 5`) to compensate for deduplication. This avoids a scenario where Layer 2 fetches 15 docs but 10 were already in Layer 1, leaving only 5 new ones.

5. **The `buildSearchText` function** assembles the text query from analysis fields in a specific order: style, material, type, color, then keywords. The order does not matter for MongoDB `$text` search (it uses OR by default), but it makes debugging easier when reading logs.

### 9.3 Handling Edge Cases

| Scenario | Behavior |
|----------|----------|
| `analysis.category === 'unknown'` | Skip Layers 1 and 2. Execute Layer 3 only. |
| `analysis.type === 'unknown'` but category is known | Skip Layer 1. Execute Layers 2 and 3. |
| All layers return 0 results | Return empty `candidates` array. Route handler returns 200 with `results: []`. |
| MongoDB connection drops mid-query | `executeLayer` catches the error and throws `CATALOG_UNAVAILABLE` (503). |
| `searchText` is empty string | Return empty candidates immediately. No query executed. |

---

## 10. Result Ranking Service (B-5)

**File: `packages/server/src/services/ranking.service.ts`**

```typescript
import config from '../config.js';
import type { ImageAnalysis, CandidateProduct, RankedResult } from '../types.js';

/**
 * Ranks candidate products using textScore + heuristic boosts.
 * Returns the top maxResults, sorted by score descending, normalized to 0-100.
 */
export function rankResults(
  candidates: CandidateProduct[],
  analysis: ImageAnalysis,
): RankedResult[] {
  if (candidates.length === 0) return [];

  // Step 1: Compute raw boosted scores
  const scored = candidates.map((candidate) => {
    const { product, textScore } = candidate;
    let score = textScore;
    const matchReasons: string[] = [];

    // Category boost
    if (
      product.category.toLowerCase() === analysis.category.toLowerCase() &&
      analysis.category !== 'unknown'
    ) {
      score *= config.categoryBoost;
      matchReasons.push(`Category match: ${product.category}`);
    }

    // Type boost
    if (
      product.type.toLowerCase() === analysis.type.toLowerCase() &&
      analysis.type !== 'unknown'
    ) {
      score *= config.typeBoost;
      matchReasons.push(`Type match: ${product.type}`);
    }

    // Match reason for style (if style appears in title or description)
    if (
      analysis.style &&
      (product.title.toLowerCase().includes(analysis.style.toLowerCase()) ||
       product.description.toLowerCase().includes(analysis.style.toLowerCase()))
    ) {
      matchReasons.push(`Style match: ${analysis.style}`);
    }

    // Match reason for material
    if (
      analysis.material &&
      (product.title.toLowerCase().includes(analysis.material.toLowerCase()) ||
       product.description.toLowerCase().includes(analysis.material.toLowerCase()))
    ) {
      matchReasons.push(`Material match: ${analysis.material}`);
    }

    // Match reason for color
    if (
      analysis.color &&
      product.description.toLowerCase().includes(analysis.color.toLowerCase())
    ) {
      matchReasons.push(`Color match: ${analysis.color}`);
    }

    // If no specific match reasons, add a generic one
    if (matchReasons.length === 0) {
      matchReasons.push('Text search relevance');
    }

    return { product, rawScore: score, matchReasons };
  });

  // Step 2: Normalize to 0-100
  const maxScore = Math.max(...scored.map((s) => s.rawScore));
  if (maxScore === 0) {
    // All scores are 0 -- set everything to 0 to avoid division by zero
    return scored
      .slice(0, config.maxResults)
      .map(({ product, matchReasons }) => ({
        product,
        score: 0,
        matchReasons,
      }));
  }

  // Step 3: Sort by raw score descending, normalize, and take top N
  return scored
    .sort((a, b) => b.rawScore - a.rawScore)
    .slice(0, config.maxResults)
    .map(({ product, rawScore, matchReasons }) => ({
      product,
      score: Math.round((rawScore / maxScore) * 100),
      matchReasons,
    }));
}
```

**Design decisions:**

1. **Case-insensitive comparison** for category and type boosts. The AI might return "chairs" while the catalog has "Chairs". This is defensive.

2. **Match reasons are informational, not exhaustive.** We check for category, type, style, material, and color matches. We do not attempt to list every matching keyword -- that would be noisy without adding value.

3. **Normalization is relative to the current result set.** The top result always gets score 100. This is more meaningful to users than raw textScore values (which are opaque numbers like 5.49). The trade-off: scores are not comparable across different searches. This is acceptable for the MVP use case.

4. **Tiebreaker:** When two products have the same raw score, `Array.sort` preserves their relative order (stable sort in V8). Since MongoDB returns results sorted by textScore, the tiebreaker is effectively MongoDB's original order.

5. **The function is pure.** It takes candidates and analysis as input and returns ranked results. No side effects, no database calls, no AI calls. This makes it trivially testable.

---

## 11. Search Endpoint -- The Orchestrator (B-2)

### 11.1 Image Validation Middleware

**File: `packages/server/src/middleware/validate-image.ts`**

```typescript
import multer from 'multer';
import config from '../config.js';
import { AppError } from '../errors.js';
import type { Request, Response, NextFunction } from 'express';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.maxImageSize,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (config.allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new AppError(
          'INVALID_IMAGE',
          `Unsupported image format: ${file.mimetype}. Accepted formats: JPEG, PNG, WebP.`,
        ),
      );
    }
  },
});

/**
 * Middleware that parses a multipart form upload with an 'image' field.
 * After this middleware, req.file contains the uploaded file (or undefined).
 */
export const parseImage = upload.single('image');

/**
 * Middleware that validates the parsed image exists.
 * Must be used AFTER parseImage.
 */
export function requireImage(req: Request, _res: Response, next: NextFunction): void {
  if (!req.file) {
    throw new AppError('INVALID_IMAGE', 'No image file provided. Please upload an image in the "image" field.');
  }

  // Additional validation: reject empty files
  if (req.file.size === 0) {
    throw new AppError('INVALID_IMAGE', 'The uploaded file is empty.');
  }

  next();
}
```

**Multer configuration notes:**
- `memoryStorage()` stores the file as a Buffer in `req.file.buffer`. No disk writes.
- `limits.files = 1` ignores additional files in the request.
- `limits.fileSize` triggers a `LIMIT_FILE_SIZE` error (caught by the global error handler).
- `fileFilter` rejects non-image MIME types before the file is fully uploaded.
- The two middlewares (`parseImage` and `requireImage`) are separated so `parseImage` can handle multer's own error lifecycle and `requireImage` does the simple "is there a file?" check.

### 11.2 Search Route

**File: `packages/server/src/routes/search.routes.ts`**

```typescript
import { Router } from 'express';
import { parseImage, requireImage } from '../middleware/validate-image.js';
import { getApiKey } from '../services/api-key.service.js';
import { analyzeImage, flagUnknownValues } from '../services/image-analysis.service.js';
import { searchCatalog } from '../services/catalog-search.service.js';
import { rankResults } from '../services/ranking.service.js';
import { AppError } from '../errors.js';
import type { SearchResponse, ImageMimeType } from '../types.js';

const router = Router();

// POST /api/search
router.post(
  '/',
  parseImage,
  requireImage,
  async (req, res) => {
    const startTime = Date.now();

    // 1. Check API key
    const keyInfo = getApiKey();
    if (!keyInfo) {
      throw new AppError('NO_API_KEY', 'No API key configured. Please set your API key first.');
    }

    // 2. Extract image data
    const file = req.file!;  // Guaranteed by requireImage middleware
    const mimeType = file.mimetype as ImageMimeType;

    // 3. Analyze image with AI
    const analysis = await analyzeImage(file.buffer, mimeType, keyInfo.provider, keyInfo.apiKey);

    // Flag any non-vocabulary values (logged server-side, does not block pipeline)
    flagUnknownValues(analysis);

    // 4. Search catalog
    const { candidates, layersUsed } = await searchCatalog(analysis);

    // 5. Rank results
    const results = rankResults(candidates, analysis);

    // 6. Build response
    const searchTime = Date.now() - startTime;

    const response: SearchResponse = {
      results,
      analysis,
      meta: {
        totalCandidates: candidates.length,
        queryLayers: layersUsed,
        searchTime,
      },
    };

    res.json(response);
  },
);

export default router;
```

**The orchestration is linear and readable.** Each step is a single function call. There is no conditional branching in the happy path. Error cases are handled by each service throwing `AppError`, which bubbles up to the global error handler.

**Note on `IMAGE_NOT_FURNITURE`:** The brief specifies this as a 200 response (not an error). It happens implicitly: when `analysis.confidence` is low and `analysis.category` is `"unknown"`, the search will likely return few/no results. The response will have `results: []` and `analysis.confidence: 0`. The frontend can check `analysis.confidence < threshold` to display the "not furniture" state. No special handling is needed in the backend -- the pipeline runs to completion and returns whatever it found (or didn't find).

### 11.3 API Contract

**POST /api/search**

Request: `multipart/form-data` with field name `image`.

```bash
curl -X POST http://localhost:3000/api/search \
  -F "image=@photo.jpg"
```

Response (200) -- successful search with results:
```json
{
  "results": [
    {
      "product": {
        "_id": "698aec0d885390de6bb4050f",
        "title": "Industrial Maple Console Table",
        "description": "Beige industrial console table...",
        "category": "Tables",
        "type": "Console Table",
        "price": 469.99,
        "width": 104,
        "height": 78,
        "depth": 26
      },
      "score": 100,
      "matchReasons": [
        "Category match: Tables",
        "Type match: Console Table",
        "Style match: Industrial",
        "Material match: maple"
      ]
    },
    {
      "product": { "...": "..." },
      "score": 72,
      "matchReasons": ["Category match: Tables", "Style match: Industrial"]
    }
  ],
  "analysis": {
    "category": "Tables",
    "type": "Console Table",
    "style": "Industrial",
    "material": "maple",
    "color": "Beige",
    "sizeEstimate": "medium",
    "searchKeywords": ["narrow", "hallway", "entryway"],
    "confidence": 0.92
  },
  "meta": {
    "totalCandidates": 18,
    "queryLayers": ["tight", "medium", "broad"],
    "searchTime": 3421
  }
}
```

Response (200) -- no results / not furniture:
```json
{
  "results": [],
  "analysis": {
    "category": "unknown",
    "type": "unknown",
    "style": "",
    "material": "",
    "color": "",
    "sizeEstimate": "medium",
    "searchKeywords": [],
    "confidence": 0
  },
  "meta": {
    "totalCandidates": 0,
    "queryLayers": [],
    "searchTime": 2105
  }
}
```

Error responses follow the `ErrorResponse` shape:
```json
{
  "error": {
    "code": "NO_API_KEY",
    "message": "No API key configured. Please set your API key first."
  }
}
```

---

## 12. Express Application Setup

### 12.1 App Factory

**File: `packages/server/src/app.ts`**

Separating the Express app from the server startup enables testing (import the app without starting the HTTP listener).

```typescript
import express from 'express';
import cors from 'cors';
import apiKeyRoutes from './routes/api-key.routes.js';
import searchRoutes from './routes/search.routes.js';
import { errorHandler } from './middleware/error-handler.js';

export function createApp(): express.Express {
  const app = express();

  // Global middleware
  app.use(cors());
  app.use(express.json());

  // Routes
  app.use('/api/config/api-key', apiKeyRoutes);
  app.use('/api/search', searchRoutes);

  // Health check (useful for deployment verification)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Global error handler (MUST be registered last)
  app.use(errorHandler);

  return app;
}
```

### 12.2 Server Entry Point

**File: `packages/server/src/index.ts`** (replaces existing placeholder)

```typescript
import { createApp } from './app.js';
import { connectToDatabase, disconnectFromDatabase } from './db.js';

const PORT = process.env.PORT || 3000;

async function start(): Promise<void> {
  // Connect to MongoDB before accepting requests
  await connectToDatabase();

  const app = createApp();

  const server = app.listen(PORT, () => {
    console.log(`[Server] Listening on http://localhost:${PORT}`);
  });

  // Graceful shutdown
  const shutdown = async () => {
    console.log('[Server] Shutting down...');
    server.close();
    await disconnectFromDatabase();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[Server] Failed to start:', err);
  process.exit(1);
});
```

**Design decisions:**
- MongoDB connects before the server starts listening. If the connection fails, the server never starts (fail fast).
- Graceful shutdown closes the HTTP server and disconnects from MongoDB.
- The `createApp()` factory function is exported from `app.ts` for testability.

### 12.3 Environment Variables

The server requires one environment variable:

| Variable | Required | Description |
|----------|----------|-------------|
| `MONGODB_URI` | Yes | MongoDB Atlas connection string. Includes database name. |
| `PORT` | No | HTTP port. Default: `3000`. |

These should be documented in the README and a `.env.example` file:

**File: `packages/server/.env.example`**
```
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<database>?retryWrites=true&w=majority
PORT=3000
```

**Note:** We do NOT use `dotenv`. The `tsx` dev runner and Node.js 20+ both support `--env-file` natively. Add to `package.json` scripts:

```json
"dev": "tsx watch --env-file=.env src/index.ts"
```

If the developer prefers, they can install `dotenv` -- but it is not prescribed.

---

## 13. MongoDB Connection

### 13.1 Connection Strategy

- **One `MongoClient` instance** for the lifetime of the server process.
- Connect at startup in `index.ts` before `app.listen()`.
- The `MongoClient` driver handles connection pooling internally (default pool size: 100, more than enough for a single-user demo).
- If the connection drops mid-request, the driver retries automatically (retryable reads/writes are on by default). If the retry fails, the `executeLayer` function catches the error and throws `CATALOG_UNAVAILABLE`.

### 13.2 Collection Name

The spike document and sample data imply the collection is named `products`. This must be verified against the actual Atlas database. If the collection name differs, update the string in `db.ts`.

### 13.3 Index Assumption

The spec assumes the following text index exists (as documented in the EPIC):

```javascript
db.products.createIndex(
  { title: "text", description: "text" },
  { weights: { title: 2, description: 1 } }
)
```

The backend does not create or modify indexes. If the index is missing, `$text` queries will fail and the error will surface as `CATALOG_UNAVAILABLE`.

---

## 14. Testing Strategy

### 14.1 What to Test

| Layer | What | How |
|-------|------|-----|
| **Ranking service** | Score computation, normalization, edge cases (empty candidates, all same score, zero maxScore) | Unit tests with hardcoded `CandidateProduct[]` and `ImageAnalysis`. No dependencies. |
| **Catalog search service** | Query construction, layer fallback logic, deduplication | Unit tests with a mocked MongoDB collection. Verify the queries passed to `find()`. |
| **Image analysis service** | Prompt construction, response validation, fallbacks for malformed AI output | Unit tests. Mock the AI provider. Feed in various malformed responses and verify graceful handling. |
| **API key service** | Set/get/clear lifecycle | Trivial unit tests. |
| **Routes** | HTTP status codes, request validation, response shapes | Integration tests using `supertest` against `createApp()`. Mock the services. |
| **End-to-end** | Full pipeline from image upload to ranked results | Manual testing with curl/Postman and a real OpenAI key. Not automated in MVP. |

### 14.2 Testing Dependencies

```
devDependencies:
  vitest: ^3.0.0        # Test runner (fast, native TypeScript, ESM support)
  supertest: ^7.1.0     # HTTP assertion library for Express integration tests
  @types/supertest: ^6.0.0
```

### 14.3 Test File Convention

```
packages/server/src/
  services/
    ranking.service.ts
    ranking.service.test.ts        # Co-located test file
    catalog-search.service.ts
    catalog-search.service.test.ts
    ...
```

### 14.4 Priority

For the MVP take-home, the ranking service and error handling are the most valuable things to test. They are pure logic, easy to test, and demonstrate code quality to the reviewer. Integration tests for routes are a nice-to-have.

---

## 15. Implementation Order

This matches the brief's recommendation, with specific file-level granularity added.

```
Step 1: Scaffolding & Dependencies
  - Install new dependencies (multer, openai)
  - Create the folder structure under packages/server/src/
  - Copy catalog-vocabulary.json into packages/server/src/data/
  - Create types.ts with all shared types
  - Create config.ts with defaults
  - Files: types.ts, config.ts, data/catalog-vocabulary.json

Step 2: Error Handling Infrastructure (B-8 partial)
  - Create errors.ts with AppError class and error codes
  - Create middleware/error-handler.ts with the global handler
  - Create app.ts with createApp() and register the error handler
  - Test: verify error handler formats AppError correctly
  - Files: errors.ts, middleware/error-handler.ts, app.ts

Step 3: API Key Management (B-1)
  - Create services/api-key.service.ts
  - Create routes/api-key.routes.ts
  - Register routes in app.ts
  - Test: POST/GET/DELETE lifecycle with curl
  - Files: services/api-key.service.ts, routes/api-key.routes.ts

Step 4: MongoDB Connection
  - Create db.ts
  - Update index.ts to connect on startup
  - Add .env.example
  - Test: server starts and connects to Atlas
  - Files: db.ts, index.ts, .env.example

Step 5: Image Analysis Service (B-3)
  - Create providers/types.ts with ImageAnalyzer interface
  - Create providers/openai.provider.ts
  - Create services/image-analysis.service.ts with prompt builder and analyzeImage
  - Test: call analyzeImage with a test image and real API key, inspect the returned ImageAnalysis
  - Files: providers/types.ts, providers/openai.provider.ts, services/image-analysis.service.ts

Step 6: Catalog Search Service (B-4)
  - Create services/catalog-search.service.ts
  - Test: call searchCatalog with a hardcoded ImageAnalysis, verify layered queries work
  - Files: services/catalog-search.service.ts

Step 7: Ranking Service (B-5)
  - Create services/ranking.service.ts
  - Write unit tests for edge cases
  - Files: services/ranking.service.ts, services/ranking.service.test.ts

Step 8: Search Endpoint (B-2)
  - Create middleware/validate-image.ts
  - Create routes/search.routes.ts
  - Register routes in app.ts
  - Test: full end-to-end with curl (upload image, get results)
  - Files: middleware/validate-image.ts, routes/search.routes.ts

Step 9: Edge Case Testing (B-8 remainder)
  - Test all error codes end-to-end:
    - No API key -> 401 NO_API_KEY
    - Invalid API key -> 401 INVALID_API_KEY (set a bad key, then search)
    - No image -> 400 INVALID_IMAGE
    - Wrong format -> 400 INVALID_IMAGE
    - File too large -> 400 INVALID_IMAGE
    - Non-furniture image -> 200 with low confidence / empty results
    - MongoDB down -> 503 CATALOG_UNAVAILABLE
  - Verify no stack traces in error responses
  - Files: no new files, just testing
```

---

## 16. Appendix: AI Prompt

The complete prompt sent to the AI model is documented here for reference. It is constructed by `buildAnalysisPrompt()` in `services/image-analysis.service.ts`. The prompt includes the full catalog vocabulary so the model returns values that align with the catalog's terminology.

For the exact prompt text, see Section 8.3 of this spec. The prompt is approximately 1,200 tokens (system message) plus the image tokens. With `detail: 'low'`, image tokens are fixed at 85, giving a total input of roughly 1,285 tokens per request.

At GPT-4o pricing (as of early 2026, approximately $2.50/1M input tokens and $10.00/1M output tokens), each search request costs approximately:
- Input: ~1,285 tokens = ~$0.003
- Output: ~200 tokens (JSON response) = ~$0.002
- **Total: approximately $0.005 per search** (half a cent)

This is negligible for a demo. If costs become a concern with higher volume, the `detail: 'low'` setting is already the cheapest option.

---

## Decision Log

| Decision | Options Considered | Chosen | Rationale |
|----------|-------------------|--------|-----------|
| AI provider abstraction | Single class vs. interface + implementations | Interface + implementations | Clean separation. Adding Anthropic = adding one file, not editing existing code. |
| Catalog vocabulary delivery | JSON import vs. fs.readFileSync vs. copy into server package | Copy into server package + fs.readFileSync | Self-contained package. No cross-package path dependencies. |
| Express app structure | All in index.ts vs. app factory | App factory (`createApp()`) | Enables testing without starting the HTTP server. Standard Express pattern. |
| Validation library | Zod vs. Joi vs. manual validation | Manual validation | Types are simple. Adding Zod or Joi would be over-engineering for 2 request shapes. |
| Logger | Winston vs. pino vs. console | console.error with structured objects | A take-home demo does not need structured logging infrastructure. Console is sufficient. |
| Test runner | Jest vs. Vitest | Vitest | Native ESM support, TypeScript without transform config, faster. |
| multer version | v1 (stable) vs. v2 (newer) | Try v2, fall back to v1 if Express 5 incompatible | v2 is the future. Verify compatibility during implementation. |
| Image detail level for GPT-4o | low vs. auto vs. high | low | Cheapest option (85 tokens). Sufficient for furniture identification. Upgrade to auto if quality is poor. |
| Score normalization | Absolute scale vs. relative to result set | Relative (top result = 100) | More meaningful to users. Absolute textScore values are opaque. Trade-off: scores not comparable across searches. |
| Config mutability | Frozen object vs. mutable module-level object | Mutable | Single-user, single-process. B-7 will mutate config at runtime. No need for immutability. |
| Error handling for config endpoints | AppError vs. inline 400 responses | Inline 400 responses | Config endpoints have trivial validation. Full AppError machinery is overkill. |
| `IMAGE_NOT_FURNITURE` handling | Explicit check + special response vs. let pipeline run | Let pipeline run | The pipeline handles it naturally: low confidence + unknown category = few/no results. Frontend reads `analysis.confidence`. |
