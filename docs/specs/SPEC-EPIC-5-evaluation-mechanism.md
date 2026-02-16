# Technical Specification: Epic 5 -- Evaluation Mechanism

## Overview

This spec covers the implementation of 4 stories for the Evaluation Mechanism epic. The system gains: (1) a comprehensive evaluation strategy document, (2) in-app thumbs-up/down feedback on search results, (3) a side-by-side comparison mode for A/B testing configs, and (4) a curated evaluation test set with automated reporting.

## Architecture Decisions

| Decision | Rationale |
|----------|-----------|
| Feedback stored in-memory array | Consistent with API key and config storage patterns. No persistence needed for demo. |
| No new dependencies | Everything achievable with existing React, Express, and TypeScript. |
| Feedback as standalone route file | Clean separation: `routes/feedback.routes.ts` mirrors `routes/config.routes.ts` pattern. |
| Evaluation routes in separate file | `routes/evaluation.routes.ts` for test set and run endpoints. |
| Evaluate tab on frontend | Third tab alongside Search and Admin. Reuses existing TabNav component. |
| Feedback state managed locally in ProductCard | No global state needed -- feedback is per-search-session. Parent component holds map. |
| Test set as static JSON | Lives in `data/evaluation-test-set.json`. Server reads and returns it. No database needed. |

---

## Story E-1: Evaluation Approach Documentation

### Deliverable
A single markdown document at `docs/EVALUATION.md`.

### Structure

```
# Evaluation Strategy

## 1. Why Evaluation Matters
## 2. Key Metrics
  ### 2.1 Precision@k
  ### 2.2 nDCG (Normalized Discounted Cumulative Gain)
  ### 2.3 Category Accuracy
  ### 2.4 Type Accuracy
## 3. Building a Ground Truth Set
## 4. Automated Evaluation Pipeline
## 5. Measurement at Scale
## 6. Current System Limitations
## 7. The Evaluation Test Set
## 8. Next Steps
```

### No code changes.

---

## Story E-2: Lightweight In-App Feedback

### Backend

#### New File: `packages/server/src/routes/feedback.routes.ts`

Three endpoints on a new Express router:

**POST /api/feedback**
```typescript
interface FeedbackEntry {
  id: string;              // UUID-like generated server-side
  productId: string;
  searchSessionId: string; // Links feedback to a search session
  relevance: 'positive' | 'negative';
  resultRank: number;
  resultScore: number;
  timestamp: string;       // ISO 8601
}

// Request body:
interface FeedbackRequest {
  productId: string;
  searchSessionId: string;
  relevance: 'positive' | 'negative';
  resultRank: number;
  resultScore: number;
}
```

Validation:
- `productId` must be a non-empty string
- `relevance` must be `'positive'` or `'negative'`
- `resultRank` must be a positive integer
- `resultScore` must be a number 0-100

Response: the created `FeedbackEntry` (201 status).

**GET /api/feedback**
Returns `{ feedback: FeedbackEntry[], count: number }`.

**DELETE /api/feedback**
Clears all stored feedback. Returns `{ cleared: number }`.

Storage: module-level `let feedbackStore: FeedbackEntry[] = []`.

#### Modified File: `packages/server/src/app.ts`

Add route registration:
```typescript
import feedbackRoutes from './routes/feedback.routes.js';
// ...
app.use('/api/feedback', feedbackRoutes);
```

#### Modified File: `packages/server/src/routes/search.routes.ts`

Add a `searchSessionId` to the search response. Generate a simple ID using `Date.now().toString(36) + Math.random().toString(36).slice(2)`.

```typescript
const response: SearchResponse = {
  results,
  analysis,
  meta: {
    totalCandidates: candidates.length,
    queryLayers: layersUsed,
    searchTime,
    searchSessionId,  // NEW
  },
};
```

#### Modified File: `packages/server/src/types.ts`

Add `searchSessionId` to the `SearchResponse.meta` interface.

### Frontend

#### Modified File: `packages/client/src/types.ts`

Add `searchSessionId` to the meta type:
```typescript
meta: {
  totalCandidates: number;
  queryLayers: Array<'tight' | 'medium' | 'broad'>;
  searchTime: number;
  searchSessionId: string;  // NEW
};
```

Add feedback types:
```typescript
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
```

#### Modified File: `packages/client/src/api.ts`

Add feedback API functions:
```typescript
export async function submitFeedback(feedback: {
  productId: string;
  searchSessionId: string;
  relevance: 'positive' | 'negative';
  resultRank: number;
  resultScore: number;
}): Promise<FeedbackEntry> {
  const res = await fetch(`${API_BASE}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(feedback),
  });
  return handleResponse<FeedbackEntry>(res);
}
```

#### New File: `packages/client/src/components/FeedbackButtons.tsx`

A small component rendered inside each ProductCard:
```typescript
interface FeedbackButtonsProps {
  productId: string;
  currentFeedback: FeedbackRelevance | null;
  onFeedback: (productId: string, relevance: FeedbackRelevance | null) => void;
  disabled?: boolean;
}
```

Two buttons with thumbs-up/thumbs-down icons (using Unicode characters or simple text).
- Clicking the active button deselects (passes `null`)
- Clicking the inactive button selects it (passes the relevance value)
- Visual states: unselected (muted), selected-positive (green), selected-negative (red)
- Buttons are native `<button>` elements (keyboard-accessible by default)

#### Modified File: `packages/client/src/components/ProductCard.tsx`

Add `FeedbackButtons` at the bottom of each card. Props passed down from parent.

```typescript
interface ProductCardProps {
  result: RankedResult;
  rank: number;
  feedback: FeedbackRelevance | null;        // NEW
  onFeedback: (productId: string, relevance: FeedbackRelevance | null) => void;  // NEW
}
```

#### Modified File: `packages/client/src/components/ResultsGrid.tsx`

Pass feedback state and handler through to ProductCard.

```typescript
interface ResultsGridProps {
  results: RankedResult[];
  lowConfidence: boolean;
  feedbackMap: Record<string, FeedbackRelevance>;  // NEW
  onFeedback: (productId: string, relevance: FeedbackRelevance | null) => void;  // NEW
}
```

#### Modified File: `packages/client/src/App.tsx`

Add feedback state management:
```typescript
const [feedbackMap, setFeedbackMap] = useState<Record<string, FeedbackRelevance>>({});
```

Clear `feedbackMap` when new search results come in (alongside `clearResults`).

Create `handleFeedback` callback that:
1. Updates local `feedbackMap` state immediately (optimistic UI)
2. Calls `submitFeedback()` to send to backend (fire-and-forget, no await needed)

Pass `feedbackMap` and `handleFeedback` to `ResultsGrid`.

---

## Story E-3: Side-by-Side Comparison Mode

### Frontend Only (no new backend endpoints)

#### Modified File: `packages/client/src/components/TabNav.tsx`

Add "Evaluate" as a third tab option. Update the type:
```typescript
type TabId = 'search' | 'admin' | 'evaluate';
```

#### New File: `packages/client/src/components/EvaluatePanel.tsx`

Main component for the Evaluate tab. Contains:
- Image upload (reuses `ImageUpload` component)
- Two preset dropdowns (Config A / Config B)
- "Compare" button
- Side-by-side results display

State:
```typescript
const [selectedFile, setSelectedFile] = useState<File | null>(null);
const [presetA, setPresetA] = useState<string>('');
const [presetB, setPresetB] = useState<string>('');
const [resultsA, setResultsA] = useState<SearchResponse | null>(null);
const [resultsB, setResultsB] = useState<SearchResponse | null>(null);
const [isLoadingA, setIsLoadingA] = useState(false);
const [isLoadingB, setIsLoadingB] = useState(false);
const [errorA, setErrorA] = useState<string | null>(null);
const [errorB, setErrorB] = useState<string | null>(null);
```

Logic flow for "Compare":
1. Save current config via `GET /api/config`
2. Apply preset A config via `PUT /api/config`
3. Run search with the image -> store in `resultsA`
4. Apply preset B config via `PUT /api/config`
5. Run search with the image -> store in `resultsB`
6. Restore original config via `PUT /api/config`

Presets are loaded from localStorage using the same key as `AdminPresetsSection` (`'furniture-search-config-presets'`).

#### New File: `packages/client/src/components/ComparisonResults.tsx`

Displays the side-by-side results:
```typescript
interface ComparisonResultsProps {
  presetAName: string;
  presetBName: string;
  resultsA: SearchResponse;
  resultsB: SearchResponse;
}
```

Two columns, each showing:
- Preset name as header
- Result count
- Analysis summary (category, type, confidence)
- List of results: rank, title, score

Summary section at the bottom:
- Overlapping products (by `_id`)
- Products unique to each config
- Average score comparison

#### Modified File: `packages/client/src/App.tsx`

Update tab type to include `'evaluate'`. Add the `EvaluatePanel` in a hidden div like the admin panel.

---

## Story E-4: Evaluation Test Set

### Data

#### New File: `data/evaluation-test-set.json`

```typescript
interface TestCase {
  id: string;
  description: string;
  imageSource: string;     // Description of what image to use (we can't bundle real images in the repo)
  expectedCategory: string;
  expectedType: string;
  expectedKeywords: string[];
  difficulty: 'easy' | 'medium' | 'hard';
  notes: string;
}
```

Contains 8-10 test cases spanning at least 5 categories. Uses descriptions of what images to source rather than actual image files (to keep repo size small and avoid copyright issues).

### Backend

#### New File: `packages/server/src/routes/evaluation.routes.ts`

**GET /api/evaluation/test-set**
Returns the test set definition from `data/evaluation-test-set.json`.

**POST /api/evaluation/run**
Accepts multipart/form-data with:
- `image`: the test image file
- `expectedCategory`: string
- `expectedType`: string
- `expectedKeywords`: comma-separated string

Runs the image through the standard search pipeline, then computes:
```typescript
interface EvaluationReport {
  // Input
  expectedCategory: string;
  expectedType: string;
  expectedKeywords: string[];

  // AI Analysis results
  detectedCategory: string;
  detectedType: string;
  categoryMatch: boolean;
  typeMatch: boolean;
  confidence: number;

  // Search results evaluation
  totalResults: number;
  resultsWithCategoryMatch: number;
  resultsWithTypeMatch: number;
  keywordHits: Record<string, boolean>;  // which expected keywords appear in results
  precision5: number;                     // estimated precision@5

  // Raw results for inspection
  results: RankedResult[];
  analysis: ImageAnalysis;
  meta: SearchResponse['meta'];
}
```

The endpoint reuses existing services (`analyzeImage`, `searchCatalog`, `rankResults`). The only new logic is the comparison/reporting layer.

#### Modified File: `packages/server/src/app.ts`

Register evaluation routes:
```typescript
import evaluationRoutes from './routes/evaluation.routes.js';
// ...
app.use('/api/evaluation', evaluationRoutes);
```

---

## File Summary

### New Files (7)
| File | Story | Purpose |
|------|-------|---------|
| `docs/EVALUATION.md` | E-1 | Evaluation strategy documentation |
| `packages/server/src/routes/feedback.routes.ts` | E-2 | Feedback CRUD endpoints |
| `packages/client/src/components/FeedbackButtons.tsx` | E-2 | Thumbs up/down UI component |
| `packages/client/src/components/EvaluatePanel.tsx` | E-3 | Side-by-side comparison UI |
| `packages/client/src/components/ComparisonResults.tsx` | E-3 | Comparison results display |
| `data/evaluation-test-set.json` | E-4 | Curated test cases |
| `packages/server/src/routes/evaluation.routes.ts` | E-4 | Test set and evaluation run endpoints |

### Modified Files (9)
| File | Story | Change |
|------|-------|--------|
| `packages/server/src/app.ts` | E-2, E-4 | Register feedback and evaluation routes |
| `packages/server/src/routes/search.routes.ts` | E-2 | Add searchSessionId to response |
| `packages/server/src/types.ts` | E-2 | Add searchSessionId to meta |
| `packages/client/src/types.ts` | E-2 | Add searchSessionId to meta, add feedback types |
| `packages/client/src/api.ts` | E-2 | Add submitFeedback function |
| `packages/client/src/components/ProductCard.tsx` | E-2 | Add FeedbackButtons |
| `packages/client/src/components/ResultsGrid.tsx` | E-2 | Pass feedback props through |
| `packages/client/src/components/TabNav.tsx` | E-3 | Add Evaluate tab |
| `packages/client/src/App.tsx` | E-2, E-3 | Feedback state, Evaluate tab, EvaluatePanel |
| `packages/client/src/styles/components.css` | E-2, E-3 | Feedback button styles, comparison layout styles |

---

## Implementation Order

1. **E-1: Evaluation docs** -- Write `docs/EVALUATION.md` (no code dependencies)
2. **E-2 backend** -- Feedback routes, search session ID, types
3. **E-2 frontend** -- FeedbackButtons component, ProductCard/ResultsGrid/App changes
4. **E-4 data** -- Create `data/evaluation-test-set.json`
5. **E-4 backend** -- Evaluation routes (test-set + run endpoints)
6. **E-3 frontend** -- EvaluatePanel, ComparisonResults, TabNav update, App update
7. **E-4 docs** -- Add test set section to `docs/EVALUATION.md`
8. **Styles** -- Add CSS for feedback buttons and comparison layout
9. **Verify** -- TypeScript compilation, build check

---

## API Contracts

### POST /api/feedback
```
Request:  { productId, searchSessionId, relevance, resultRank, resultScore }
Response: { id, productId, searchSessionId, relevance, resultRank, resultScore, timestamp }
Status:   201 Created
```

### GET /api/feedback
```
Response: { feedback: FeedbackEntry[], count: number }
Status:   200 OK
```

### DELETE /api/feedback
```
Response: { cleared: number }
Status:   200 OK
```

### GET /api/evaluation/test-set
```
Response: { testCases: TestCase[] }
Status:   200 OK
```

### POST /api/evaluation/run
```
Request:  multipart/form-data { image, expectedCategory, expectedType, expectedKeywords }
Response: EvaluationReport
Status:   200 OK
```
