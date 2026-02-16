# Product Brief: Epic 5 -- Evaluation Mechanism

## Overview

Epic 5 adds evaluation capabilities to demonstrate thoughtful quality measurement of the image-based product search system. This is a take-home interview assignment, so the goal is to show **thinking about quality** rather than building a production-grade evaluation framework.

Four stories cover the spectrum from documentation through tooling:
- **E-1:** Evaluation approach documentation (what metrics matter, how to measure)
- **E-2:** Lightweight in-app feedback (thumbs-up/down on results)
- **E-3:** Side-by-side comparison mode (compare two configs on the same image)
- **E-4:** Evaluation test set (curated images with expected outcomes, automated reporting)

## Context

### What exists today
- **Backend:** Full search pipeline (image analysis, catalog search, ranking) at `packages/server`. Config is runtime-adjustable via `GET/PUT /api/config`. Search returns results with scores, matchReasons, analysis (AI extraction), and meta (totalCandidates, queryLayers, searchTime).
- **Frontend:** Search UI + Admin panel at `packages/client`. Tab navigation (Search/Admin). Custom hooks (`useApiKey`, `useSearch`, `useAdminConfig`). Admin panel has parameter presets (save/load named configs).
- **Data:** 2,500 products in MongoDB, 15 categories, 62 types. `data/sample-products.json` has 45 representative products. `data/catalog-vocabulary.json` has all valid categories, types, styles, materials, colors.

### Key constraints
- This is a demo/interview project -- keep it simple, demonstrate thinking
- Backend is in-memory (no persistence across restarts)
- Frontend is plain CSS, no component library
- TypeScript throughout, KISS/DRY, pnpm

---

## Stories and Acceptance Criteria

### E-1: Evaluation Approach Documentation
**Priority:** High
**Type:** Documentation only (no code changes)

Write a comprehensive evaluation strategy document explaining how to measure search quality.

#### Acceptance Criteria

| ID | Criterion |
|----|-----------|
| E-1.1 | Document lives at `docs/EVALUATION.md` |
| E-1.2 | Defines precision@k metric: what it measures, how to compute, why it matters for this system |
| E-1.3 | Defines nDCG metric: what it measures, formula, relevance grades (0/1/2/3), example calculation |
| E-1.4 | Defines category accuracy metric: percentage of searches where AI-detected category matches the ground truth |
| E-1.5 | Defines type accuracy metric: percentage of searches where AI-detected type matches ground truth |
| E-1.6 | Explains how to build a ground truth evaluation set: source images, labeling strategy, minimum set size |
| E-1.7 | Describes automated evaluation pipeline: feed images through API, compare results to ground truth, compute metrics |
| E-1.8 | Discusses measurement at scale: statistical significance, confidence intervals, A/B testing methodology |
| E-1.9 | Identifies current system limitations that affect evaluation (no vector search, text-only retrieval, AI variability) |
| E-1.10 | Includes concrete next steps: what to build first if this were production |

---

### E-2: Lightweight In-App Evaluation (Thumbs Up/Down Feedback)
**Priority:** Medium
**Type:** Frontend + Backend

Add a simple feedback mechanism so users can rate individual search results as relevant or not relevant.

#### Acceptance Criteria

| ID | Criterion |
|----|-----------|
| E-2.1 | Each product card in search results shows a thumbs-up and thumbs-down button |
| E-2.2 | Clicking thumbs-up marks the result as "relevant" -- button visually indicates selection |
| E-2.3 | Clicking thumbs-down marks the result as "not relevant" -- button visually indicates selection |
| E-2.4 | Clicking the already-selected button deselects it (toggle behavior) |
| E-2.5 | Only one of thumbs-up/thumbs-down can be active at a time per result |
| E-2.6 | Feedback is sent to the backend via `POST /api/feedback` |
| E-2.7 | Backend stores feedback in-memory (array of feedback entries) |
| E-2.8 | Each feedback entry includes: productId, searchQuery (the image analysis summary), relevance (positive/negative), timestamp, resultRank, resultScore |
| E-2.9 | Backend exposes `GET /api/feedback` returning all collected feedback entries |
| E-2.10 | Backend exposes `DELETE /api/feedback` to clear all feedback (reset for new evaluation session) |
| E-2.11 | Feedback buttons are keyboard-accessible (focusable, activatable with Enter/Space) |
| E-2.12 | Feedback state is local to the current search results (resets when new search is performed) |
| E-2.13 | TypeScript compiles cleanly with zero errors |
| E-2.14 | No `any` types in new or modified code |

---

### E-3: Side-by-Side Comparison Mode
**Priority:** Low
**Type:** Frontend only

Allow comparing results from two different parameter configurations on the same image. This leverages existing admin presets.

#### Acceptance Criteria

| ID | Criterion |
|----|-----------|
| E-3.1 | A new "Evaluate" tab is added to the tab navigation alongside Search and Admin |
| E-3.2 | The Evaluate tab contains an image upload area (reuses existing ImageUpload component) |
| E-3.3 | Two preset selector dropdowns (Config A / Config B) let the user pick from saved admin presets |
| E-3.4 | A "Compare" button runs the same image through the search pipeline twice, once per config |
| E-3.5 | Before each search, the selected preset's config is applied via `PUT /api/config` |
| E-3.6 | Results from both configs are displayed side by side in two columns |
| E-3.7 | Each column shows: preset name, result count, results list with rank/title/score |
| E-3.8 | A summary section shows: number of overlapping results, score differences for shared results |
| E-3.9 | Loading states are shown for each column independently |
| E-3.10 | Error handling: if either search fails, show error in that column only |
| E-3.11 | The original config is restored after comparison (saved before, restored after) |
| E-3.12 | Comparison works without an API key set (shows appropriate error) |
| E-3.13 | TypeScript compiles cleanly with zero errors |
| E-3.14 | No `any` types in new or modified code |

---

### E-4: Evaluation Test Set
**Priority:** Medium
**Type:** Data + Documentation

Curate a set of test cases with expected outcomes. Provide a structure for running them through the system and measuring hit rate.

#### Acceptance Criteria

| ID | Criterion |
|----|-----------|
| E-4.1 | A test set definition file exists at `data/evaluation-test-set.json` |
| E-4.2 | The test set contains 8-10 test cases |
| E-4.3 | Each test case includes: id, description (what the image shows), imageUrl (public URL or local path), expectedCategory, expectedType, expectedKeywords (2-3 terms) |
| E-4.4 | Test cases cover at least 5 different categories from the catalog vocabulary |
| E-4.5 | Test cases include at least 1 "difficult" case (ambiguous furniture, unusual angle, multiple items) |
| E-4.6 | The evaluation document (`docs/EVALUATION.md` from E-1) includes a section on the test set: what's in it, why those cases were chosen, how to interpret results |
| E-4.7 | A backend endpoint `GET /api/evaluation/test-set` returns the test set definition |
| E-4.8 | A backend endpoint `POST /api/evaluation/run` accepts a test case (image URL or uploaded image + expected values), runs it through the search pipeline, and returns a result report |
| E-4.9 | The result report includes: whether expectedCategory was found in AI analysis, whether expectedType was found, whether any expectedKeywords appear in results, precision@5 estimate, list of returned results |
| E-4.10 | TypeScript compiles cleanly with zero errors |
| E-4.11 | No `any` types in new or modified code |

---

## Scope Decisions

| Decision | Rationale |
|----------|-----------|
| E-1 is Must Have | Documentation demonstrates thinking about quality -- high interview signal |
| E-2 is Should Have | Thumbs up/down is simple, tangible, and shows product sense |
| E-3 is Could Have | Side-by-side is useful but complex; include only if implementation stays simple |
| E-4 is Should Have | Test set with structure shows systematic thinking; no need for full automation |
| Feedback is in-memory only | Consistent with the rest of the system (API key, config all in-memory) |
| No persistence | Feedback and eval results reset on server restart -- acceptable for demo |
| Reuse existing components | ImageUpload, ProductCard, presets -- avoid duplication |

## Implementation Order

1. **E-1** -- Documentation first (clarifies thinking for everything else)
2. **E-2** -- Feedback mechanism (smallest code change, backend + frontend)
3. **E-4** -- Test set definition (data + endpoint, builds on E-1 thinking)
4. **E-3** -- Side-by-side comparison (if time permits, most complex)

## Success Criteria

- Interviewer reads `docs/EVALUATION.md` and understands the candidate thinks rigorously about search quality
- In-app feedback works smoothly and doesn't disrupt the search flow
- Test set demonstrates systematic evaluation thinking
- Code is clean TypeScript, no over-engineering
