# Product Brief: Epic 2 -- Backend Core Search API

**Status:** Ready for Architecture
**Date:** 2026-02-16
**Stories:** B-1 through B-8
**Depends on:** SPIKE-001 (findings incorporated below)

---

## 1. Problem Statement

A user has a photo of a furniture item and wants to find similar products in our 2,500-product catalog. There is no backend yet. We need an API that accepts an image, uses an AI model to understand it, queries MongoDB, and returns ranked product matches.

This is a take-home assignment. The bar is: a working end-to-end pipeline that a reviewer can run locally, understand quickly, and evaluate the quality of. Over-engineering is actively harmful; clarity and correctness matter more than feature count.

---

## 2. MVP Scope Decision

The EPIC lists 8 stories (B-1 through B-8). For an MVP that demonstrates the core competency -- the image-to-product search pipeline -- not all 8 carry equal weight.

### Must Have (ship these)

| Story | What | Why MVP |
|-------|------|---------|
| **B-1** | API key management | Without this, nothing works. The user's own AI key is the only way to call the frontier model. |
| **B-2** | Image upload endpoint | The entry point for the entire product. |
| **B-3** | Image analysis service | The core differentiator. This is where AI vision meets structured extraction. |
| **B-4** | Catalog search service | Without retrieval, there are no results to show. |
| **B-5** | Result ranking service | The difference between "we searched" and "we found the right thing." |
| **B-8** | Error handling & edge cases | A demo that crashes on bad input undermines everything else. |

### Should Have (build if time permits, high value relative to cost)

| Story | What | Why deferred |
|-------|------|-------------|
| **B-6** | Prompt refinement | Genuinely useful -- "something like this but in oak" is a realistic user need. But the image-only path must work first. Layering text on top is additive, not foundational. |

### Could Have (build last, or skip for MVP)

| Story | What | Why deferred |
|-------|------|-------------|
| **B-7** | Admin configuration endpoint | The admin panel (Epic 4) is the consumer of this. The backend can use hardcoded sensible defaults for now. The tunable parameters can be extracted into a config object from day one without needing an HTTP endpoint to change them at runtime. |

### Rationale

B-7 is the easiest to defer because its only consumer is the admin panel (Epic 4), which comes later in the implementation order. The config values still exist in code -- they just do not have a REST endpoint yet. When we build Epic 4, we add the endpoint. Zero wasted work, and no architectural compromise.

B-6 is deferred not because it is unimportant, but because the image-only path must work well before we add prompt merging. If image analysis plus search returns poor results, adding a text box does not fix the problem. If they return good results, the text box makes them better. Get the foundation right first.

---

## 3. User Stories and Acceptance Criteria

### B-1: API Key Management

**Story:** As a user, I want to provide my AI provider API key so that the system can analyze my uploaded images.

**Acceptance Criteria:**
- [ ] `POST /api/config/api-key` accepts a JSON body with `{ provider: string, apiKey: string }`.
- [ ] The key is stored in server memory only. It is never written to disk, logged, or included in error responses.
- [ ] `GET /api/config/api-key` returns `{ provider: string, isSet: boolean }` -- confirms a key is configured without exposing it.
- [ ] `DELETE /api/config/api-key` clears the stored key.
- [ ] If no key is set when a search is attempted, the API returns `401` with a clear message: `"No API key configured. Please set your API key first."`
- [ ] Supported providers for MVP: OpenAI (GPT-4o). Design the interface so adding Anthropic or Google later requires adding an adapter, not refactoring.

**Technical Notes:**
- Single-user, single-key model. No sessions, no auth tokens. The server stores one key in memory.
- The provider name determines which AI SDK/adapter is used for image analysis.

**Edge Cases:**
- User sets a key, then sets a different one: the new key replaces the old one.
- User sets an invalid key: validation happens lazily (at search time, when the AI call fails), not eagerly. Reason: we do not want to burn an API call just to validate a key. The first search attempt will surface the error.
- Server restarts: key is lost. This is acceptable and by design.

---

### B-2: Image Upload Endpoint

**Story:** As a user, I want to upload a furniture image so that the system can analyze it and find matching products.

**Acceptance Criteria:**
- [ ] `POST /api/search` accepts `multipart/form-data` with an `image` field.
- [ ] Accepted formats: JPEG, PNG, WebP.
- [ ] Maximum file size: 5 MB.
- [ ] If the file is missing, wrong format, or too large, return `400` with a specific error message (not a generic "Bad Request").
- [ ] The image is held in memory (Buffer) for the duration of the request, then discarded. No files written to disk.
- [ ] The response contains the full search result (see B-4/B-5 for shape).

**Technical Notes:**
- Use `multer` with memory storage for multipart parsing. It is the de facto standard for Express file uploads, well-maintained, and trivial to configure.
- The image buffer is passed to the image analysis service (B-3) as base64, which is what all frontier model vision APIs expect.
- This is a single endpoint that orchestrates the full pipeline: upload -> analyze -> search -> rank -> respond. It is NOT four separate endpoints chained by the client. The pipeline is an implementation detail of the backend.

**Edge Cases:**
- Extremely small images (< 1 KB): accept them. The AI model will decide if they are useful.
- Animated GIFs: reject. Simplify scope.
- Multiple files in a single request: ignore all but the first.
- Empty file field: return `400`.

---

### B-3: Image Analysis Service

**Story:** As the system, I want to extract structured furniture attributes from an uploaded image so that I can construct effective catalog queries.

**Acceptance Criteria:**
- [ ] Sends the image to the configured AI provider with a structured extraction prompt.
- [ ] The prompt includes the full catalog vocabulary (from `data/catalog-vocabulary.json`): 15 categories, 62 types, 12 styles, 14 materials, 14 colors.
- [ ] Returns a typed `ImageAnalysis` object:

```typescript
interface ImageAnalysis {
  category: string;        // Must be one of the 15 known categories
  type: string;            // Must be one of the 62 known types
  style: string;           // Closest match from the 12 known styles
  material: string;        // Closest match from the 14 known materials
  color: string;           // Closest match from the 14 known colors
  sizeEstimate: 'small' | 'medium' | 'large';
  searchKeywords: string[];  // 3-5 additional descriptive terms
  confidence: number;      // 0-1, model's self-assessed confidence
}
```

- [ ] The response is validated: if the AI returns a category not in the known list, it is flagged (but not rejected -- the search can still proceed with keywords).
- [ ] The raw AI response is preserved alongside the parsed analysis for debugging and transparency (this gets returned to the frontend in B-4/B-5 for the "what the AI understood" display, story F-6).

**Technical Notes:**
- Use the single-pass structured extraction approach (SPIKE-001 recommendation, Option A). The vocabulary is small enough to fit in one prompt.
- Prompt strategy: provide the vocabulary as a constrained list and ask for JSON output. Use the model's JSON mode / structured output feature if available.
- The prompt should instruct the model: "If the image does not contain furniture, set category to 'unknown' and confidence to 0."
- Base64-encode the image buffer before sending to the API.

**AI Provider Abstraction:**
```typescript
interface ImageAnalyzer {
  analyze(imageBase64: string, mimeType: string): Promise<ImageAnalysis>;
}
```
Each provider (OpenAI, Anthropic, Google) implements this interface. For MVP, implement OpenAI only.

**Edge Cases:**
- Non-furniture image (a cat, a landscape): AI should return `confidence: 0` or very low. The search can still run but results will be poor. The frontend will show the low confidence.
- Ambiguous image (is it a stool or an ottoman?): AI picks its best guess. The layered query strategy (B-4) handles this by falling back to broader queries.
- AI API timeout: 30 second timeout. If exceeded, return `504` to the client.
- AI returns malformed JSON: attempt to parse, fall back to keyword-only search using whatever text the AI did return.

---

### B-4: Catalog Search Service

**Story:** As the system, I want to query the MongoDB catalog using the extracted image attributes so that I can retrieve a set of candidate products.

**Acceptance Criteria:**
- [ ] Implements the layered query strategy from SPIKE-001:
  - **Layer 1 (Tight):** `$text` search + `category` filter + `type` filter. Use when AI confidence is high.
  - **Layer 2 (Medium):** `$text` search + `category` filter only. Fallback when Layer 1 returns fewer than the target result count.
  - **Layer 3 (Broad):** `$text` search only. Final fallback.
- [ ] The `$text` search string is composed from analysis attributes: `[style, material, type, color, ...searchKeywords].filter(Boolean).join(' ')`.
- [ ] Each result includes `textScore` from MongoDB (`{ $meta: "textScore" }`).
- [ ] Returns a candidate set of up to `maxCandidates` products (default: 20). This is the pre-ranking pool.
- [ ] Results include all product fields: `_id`, `title`, `description`, `category`, `type`, `price`, `width`, `height`, `depth`.

**Technical Notes:**
- The "target result count" for layer fallback should be configurable (default: 5). If Layer 1 returns >= 5 results, do not fall back. This threshold is a tunable parameter (for B-7 later).
- Always execute Layer 3 even if Layer 1 succeeds, to fill the candidate pool to `maxCandidates`. But Layer 1 results are preferred in ranking (they have structured filter matches).
- MongoDB connection: reuse a single `MongoClient` across requests. Connect on server startup, not per-request.

**Edge Cases:**
- AI returned `category: "unknown"`: skip Layers 1 and 2, go straight to Layer 3.
- Zero results across all layers: return empty array with a `"noResults"` flag. The frontend handles the empty state.
- MongoDB connection drops: return `503` with message `"Catalog temporarily unavailable"`.

---

### B-5: Result Ranking Service

**Story:** As a user, I want search results ranked by relevance to my uploaded image so that the best matches appear first.

**Acceptance Criteria:**
- [ ] Default ranking mode: textScore + heuristic boosts (SPIKE-001 recommendation, Option B).
- [ ] Boost factors:
  - Exact category match: `textScore * 1.5`
  - Exact type match: `textScore * 1.3`
  - These are applied on top of the raw textScore.
- [ ] Final score is normalized to a 0-100 scale for frontend display (the raw textScore values are not user-meaningful).
- [ ] Results are sorted by final score descending.
- [ ] Return the top `maxResults` products (default: 10).
- [ ] Each result includes: all product fields + `score` (0-100) + `matchReasons` (array of strings explaining why this product ranked, e.g., `["Category match: Chairs", "Style match: Modern", "Material in description: oak"]`).

**Response Shape:**
```typescript
interface SearchResponse {
  results: Array<{
    product: Product;
    score: number;           // 0-100
    matchReasons: string[];  // Human-readable explanations
  }>;
  analysis: ImageAnalysis;   // What the AI extracted (for F-6 transparency)
  meta: {
    totalCandidates: number; // How many products were in the pre-rank pool
    queryLayers: string[];   // Which layers were used ["tight", "medium", "broad"]
    searchTime: number;      // Total pipeline time in ms
  };
}
```

**Technical Notes:**
- The heuristic boost factors (1.5 for category, 1.3 for type) are initial values. Extract them into a config object so they can be adjusted via B-7 later without code changes.
- `matchReasons` is not hard to generate: just check which boosts were applied and which $text terms matched. This is high-value for the reviewer because it demonstrates transparency in the ranking logic.
- AI re-ranking (SPIKE-001 Option C) is out of scope for MVP. It can be added as a toggle in B-7/A-3 later. The architecture should not prevent it -- the ranking service takes a candidate set and returns a ranked set, so a re-ranking pass can be inserted before the heuristic scoring without changing the interface.

**Edge Cases:**
- All candidates have the same score (unlikely but possible): preserve MongoDB's return order as tiebreaker.
- Score normalization edge case: if the highest textScore is 0 (somehow), set all scores to 0 rather than dividing by zero.

---

### B-8: Error Handling and Edge Cases

**Story:** As a user, I want clear, actionable error messages when something goes wrong so that I understand what happened and what I can do about it.

**Acceptance Criteria:**
- [ ] All errors follow a consistent JSON shape:
```typescript
interface ErrorResponse {
  error: {
    code: string;           // Machine-readable, e.g., "NO_API_KEY"
    message: string;        // Human-readable, e.g., "No API key configured..."
    details?: unknown;      // Optional additional context
  };
}
```
- [ ] Error codes and their HTTP status mappings:

| Code | HTTP | When |
|------|------|------|
| `NO_API_KEY` | 401 | Search attempted without a configured API key |
| `INVALID_API_KEY` | 401 | AI provider rejected the key |
| `INVALID_IMAGE` | 400 | Missing image, wrong format, or too large |
| `IMAGE_NOT_FURNITURE` | 200 | AI could not identify furniture (low confidence). Returns empty results with the analysis, not a 4xx. |
| `AI_PROVIDER_ERROR` | 502 | AI API returned an unexpected error |
| `AI_PROVIDER_TIMEOUT` | 504 | AI API call exceeded timeout |
| `CATALOG_UNAVAILABLE` | 503 | MongoDB connection failed |
| `NO_RESULTS` | 200 | Search succeeded but found nothing. Returns empty results array, not a 4xx. |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

- [ ] No stack traces or internal details in production error responses.
- [ ] All errors are logged server-side with full context (including stack traces) for debugging.
- [ ] Global Express error handler catches unhandled exceptions and returns `INTERNAL_ERROR`.

**Technical Notes:**
- Note that `IMAGE_NOT_FURNITURE` and `NO_RESULTS` are 200 responses, not errors. The search pipeline ran successfully; it just did not find what the user wanted. The frontend needs to distinguish between "the system broke" (show error) and "we could not find matches" (show empty state). This is a UX-driven decision, not a technical one.
- Use a custom `AppError` class that carries the error code and HTTP status. Throw it anywhere in the pipeline; the global handler formats it.

---

## 4. What Is Explicitly Out of Scope for MVP

These items are mentioned here so they are not accidentally built:

- **Multiple simultaneous users / sessions.** Single-user, single-key. No session management.
- **API key persistence.** Key lives in memory. Server restart clears it.
- **Image storage.** Images are processed and discarded. No S3, no disk, no database.
- **AI re-ranking pass.** Architecture supports it, but it is not implemented in MVP.
- **Admin config HTTP endpoint (B-7).** Config values exist as a code-level object with defaults. No REST API to change them yet.
- **Text prompt alongside image (B-6).** Deferred to post-MVP.
- **Rate limiting.** Not needed for a single-user take-home demo.
- **Authentication/authorization.** The API is open. The API key is for the AI provider, not for our API.
- **Pagination.** We return top 10 results. No next/previous page.

---

## 5. API Surface Summary

| Method | Path | Purpose | Story |
|--------|------|---------|-------|
| `POST` | `/api/config/api-key` | Set AI provider API key | B-1 |
| `GET` | `/api/config/api-key` | Check if API key is configured | B-1 |
| `DELETE` | `/api/config/api-key` | Clear API key | B-1 |
| `POST` | `/api/search` | Upload image, run full pipeline, return results | B-2, B-3, B-4, B-5 |

Four endpoints. That is the entire API for MVP.

---

## 6. Data Flow (End to End)

```
Client                          Server
  |                               |
  |  POST /api/config/api-key     |
  |  { provider, apiKey }         |
  |------------------------------>|  Store in memory
  |  200 OK                       |
  |<------------------------------|
  |                               |
  |  POST /api/search             |
  |  multipart: image file        |
  |------------------------------>|
  |                               |  1. Validate image (B-2)
  |                               |  2. Base64 encode
  |                               |  3. Send to AI with vocabulary prompt (B-3)
  |                               |  4. Parse ImageAnalysis response
  |                               |  5. Build $text query from analysis (B-4)
  |                               |  6. Execute layered MongoDB queries
  |                               |  7. Score and rank candidates (B-5)
  |                               |  8. Return top 10 with scores + analysis
  |  200 SearchResponse           |
  |<------------------------------|
```

---

## 7. Configuration Defaults

These values are hardcoded for MVP and extracted into a config object. B-7 will expose them via API later.

```typescript
const DEFAULT_CONFIG = {
  // Search
  maxCandidates: 20,         // Pre-ranking candidate pool size
  maxResults: 10,            // Final results returned to client
  minLayerResults: 5,        // Minimum results before falling back to next layer

  // Ranking
  categoryBoost: 1.5,        // Multiplier for exact category match
  typeBoost: 1.3,            // Multiplier for exact type match
  enableReranking: false,    // AI re-ranking off by default

  // AI
  aiTimeout: 30000,          // 30 seconds
  provider: 'openai',        // Default provider
  model: 'gpt-4o',           // Default model

  // Upload
  maxImageSize: 5 * 1024 * 1024,  // 5 MB
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
};
```

---

## 8. Success Criteria

This epic is done when:

1. A reviewer can start the backend, set an OpenAI API key via the API, upload a photo of a piece of furniture, and receive a ranked list of matching products from the catalog.
2. The response includes what the AI "understood" from the image (the analysis object).
3. The response includes match reasons for each result (transparency into ranking).
4. Bad inputs (no key, wrong file type, non-furniture image) produce clear, actionable error messages instead of crashes.
5. The code is clean, typed, and organized into clear service boundaries (image analysis, catalog search, ranking -- separate modules, not one monolithic handler).

---

## 9. Implementation Order (Within This Epic)

```
1. B-8 first (partially): Set up error handling infrastructure (AppError class, global handler, error response shape).
   Reason: Every other story needs to throw errors. Build the plumbing first.

2. B-1: API key management endpoints.
   Reason: Quick win, unblocks everything else. Can be tested independently.

3. B-3: Image analysis service.
   Reason: This is the riskiest piece -- AI integration, prompt engineering, response parsing. Get it working early.

4. B-4: Catalog search service.
   Reason: Depends on B-3's output shape. Can be tested with hardcoded ImageAnalysis objects before B-3 is done.

5. B-5: Result ranking service.
   Reason: Depends on B-4's candidate set. Straightforward scoring logic.

6. B-2: Image upload endpoint (the orchestrator).
   Reason: This wires everything together. By the time we build it, all the services exist and are tested individually.

7. B-8 remainder: Test edge cases end-to-end, verify all error codes surface correctly.
```

This order front-loads the riskiest work (AI integration) and back-loads the wiring (the endpoint that calls everything). Each step can be tested in isolation before integration.

---

## 10. Open Questions Resolved

| Question | Decision | Rationale |
|----------|----------|-----------|
| Which AI provider to lead with? | OpenAI (GPT-4o) | Broadest multimodal tooling, best JSON mode support, most reviewers will have an OpenAI key. |
| Eager vs. lazy API key validation? | Lazy (at search time) | Avoids burning an API call just to validate. The error message at search time is clear enough. |
| `IMAGE_NOT_FURNITURE` -- error or success? | 200 with empty results | The pipeline ran correctly. "No furniture found" is a result, not an error. Cleaner UX. |
| Admin config as HTTP endpoint or code-level? | Code-level for MVP | B-7 adds the endpoint later. No architectural compromise -- just a missing route. |
| File upload: multipart or base64 in JSON? | Multipart (`multipart/form-data`) | Standard for file uploads. Browsers and tools (Postman, curl) handle it natively. Base64-in-JSON inflates payload by 33%. |

---

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| AI model returns invalid JSON | Medium | Medium | Parse defensively. If JSON fails, extract keywords from raw text and fall back to broad text search. |
| AI model misidentifies category/type | Medium | Low | Layered query strategy automatically falls back to broader search. |
| MongoDB text search returns irrelevant results for some queries | Low | Medium | The catalog is templated and the vocabulary is constrained -- SPIKE-001 showed text search works well for this data. |
| OpenAI API latency spikes (>10s) | Low | Medium | 30s timeout. Frontend shows loading state. Log slow requests for debugging. |
| Reviewer does not have an OpenAI key | Low | High | Document how to get one in README. Consider adding a "dry run" mode that returns mock data (out of scope for this brief, but worth noting). |
