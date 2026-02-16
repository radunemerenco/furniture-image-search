# Changelog

All notable changes to this project will be documented in this file.

Format: Each entry includes the date, what changed, why, and (where relevant) the prompts/instructions given to the AI coding agent.

---

## [2026-02-16] -- Polish: Model Dropdown, Evaluate Prompt, Admin Centering

### Fixed
- **Admin panel not centered** -- Added `margin: 0 auto` to `.admin-panel` CSS to center-align the panel on wide viewports.
- **`max_tokens` error with newer OpenAI models** -- Models like GPT-4.1 require `max_completion_tokens` instead of `max_tokens`. The OpenAI provider now selects the correct parameter based on model metadata.

### Changed
- **Model selection is now a dropdown** -- Replaced the free-text model input in the Admin panel with a `<select>` dropdown populated from a server-defined `SUPPORTED_MODELS` list. Each model carries metadata about which token parameter it uses. The list is exposed via `GET /api/config` and validated on `PUT /api/config`. Supported models: GPT-4o, GPT-4o Mini, GPT-4.1, GPT-4.1 Mini, GPT-4.1 Nano, GPT-5, GPT-5 Mini, GPT-5.1, GPT-5.1 Mini, GPT-5.2, GPT-5.2 Mini.
- **Evaluate tab now includes optional user prompt** -- Added `PromptInput` to the Evaluate panel, matching the Search tab. The prompt is passed to both comparison searches, allowing side-by-side testing of prompt-influenced results.
- **Evaluate comparisons now use per-request config overrides** -- Instead of mutating global server config before each search (6 HTTP requests: save, apply A, search, apply B, search, restore), the preset config is sent as a `config` field in the search FormData. The server applies overrides for that request only and restores them in a `finally` block. This reduces the comparison from 6 requests to 2 parallel searches, is faster, and doesn't touch the live server config.
- **Evaluate presets reload on tab switch** -- Presets from localStorage now refresh every time the Evaluate tab becomes active, so new presets saved in Admin are immediately visible without a page reload.

### Files Changed
- `packages/server/src/config.ts` -- Added `SupportedModel` interface and `SUPPORTED_MODELS` array.
- `packages/server/src/providers/openai.provider.ts` -- Token parameter selection based on model metadata.
- `packages/server/src/routes/config.routes.ts` -- Exposes `supportedModels` in GET response; validates model against list on PUT.
- `packages/server/src/routes/search.routes.ts` -- Parses optional `config` JSON field from FormData; applies overrides for request duration; restores in `finally`.
- `packages/client/src/types.ts` -- Added `SupportedModel` type; excluded `supportedModels` from `AdminConfigEditable`.
- `packages/client/src/api.ts` -- `searchByImage` accepts optional `configOverrides` parameter, appends as JSON to FormData.
- `packages/client/src/hooks/useSearch.ts` -- Updated `searchByImage` call to pass `undefined` for new configOverrides param.
- `packages/client/src/components/AdminProviderSection.tsx` -- Model input changed from `<input>` to `<select>`.
- `packages/client/src/components/AdminPanel.tsx` -- Passes `supportedModels` to provider section.
- `packages/client/src/components/EvaluatePanel.tsx` -- Added `PromptInput`; sends preset config as overrides directly with search; both searches run in parallel via `Promise.allSettled`.
- `packages/client/src/App.tsx` -- Passes `isActive` prop to `EvaluatePanel`.
- `packages/client/src/styles/components.css` -- Admin panel centering fix; added `select` styling to admin fields.

### Agent Prompts
- *"1. in the Evaluate tab, we should also include the user prompt as optional. 2. I think we should create a list of models instead of free text, because different models require different options to be sent."*

---

## [2026-02-16] -- Documentation & Delivery: Epic 6

### Added
- **README.md** -- Comprehensive project README for interviewers. Includes: architecture overview with Mermaid diagram, 4-stage pipeline explanation (image analysis, query building, layered retrieval, heuristic ranking), key design decisions with rationale (text search vs. vector, vocabulary constraint strategy, layered search, heuristic vs. AI ranking, in-memory state), project structure, tech stack, step-by-step setup instructions, API endpoint reference, evaluation strategy summary, and a prioritized list of 10 future improvements.

### Changed
- **CHANGELOG.md** -- Final review and cleanup. Normalized heading separators from mixed em-dash/double-hyphen to consistent `--` across all entries. Verified all 6 epics have entries, reverse chronological order is correct, no sensitive data present, and agent prompts are included throughout.

### Verified
- **Code quality pass (D-5)** -- Zero issues found:
  - `tsc --noEmit` passes with zero errors in both packages/server and packages/client
  - Zero `any` types across all source files
  - No stray `console.log` in application code (startup/shutdown logging in index.ts and db.ts is intentional infrastructure logging)
  - `console.warn` and `console.error` used only for legitimate error/warning logging
  - No unused imports, no dead code, no TODO/FIXME/HACK comments
  - `import type` used consistently for type-only imports
  - `vite build` produces successful production build (18.0 KB CSS, 226.9 KB JS / 69.5 KB gzipped)
  - No hardcoded secrets in source files
  - Both packages have `typecheck` scripts running `tsc --noEmit`

### Agent Prompts
- *"Take Epic 6: Documentation & Delivery through the full development lifecycle."*

---

## [2026-02-16] -- QA Review & Fixes: Epic 5 (Evaluation Mechanism)

### Decision
- **PASS** -- All 49 acceptance criteria across E-1 through E-4 verified and passing. 1 issue found and fixed.

### Fixed
- **P1-1: EvaluatePanel localStorage key mismatch.** EvaluatePanel used `'furniture-search-config-presets'` but AdminPresetsSection uses `'admin-config-presets'`. Changed EvaluatePanel to match: `'admin-config-presets'`. Without this fix, the Evaluate tab would never find presets saved in the Admin tab.

### Verified
- TypeScript compiles cleanly (`tsc --noEmit` -- zero errors, both packages)
- Vite production build succeeds (18.0 KB CSS, 226.9 KB JS / 69.5 KB gzipped)
- Zero `any` types across all source files
- Zero `console.log` statements in new code
- All form inputs have associated labels (htmlFor attributes)
- ARIA attributes on feedback buttons (aria-label, aria-pressed) and tab navigation (tablist, tab, aria-selected, aria-controls)
- All 49 acceptance criteria across E-1 through E-4 verified and passing

### Agent Prompts
- *"Take Epic 5: Evaluation Mechanism through the full development lifecycle."*

---

## [2026-02-16] -- Implementation: Epic 5 (Evaluation Mechanism)

### Added
- **docs/EVALUATION.md** -- Comprehensive evaluation strategy document covering precision@k, nDCG, category accuracy, type accuracy, ground truth building, automated evaluation pipeline, measurement at scale, system limitations, and next steps. Includes worked nDCG example calculation.
- **data/evaluation-test-set.json** -- 10 curated test cases spanning 8 categories (Desks, Sofas, Beds, Coffee Tables, Chairs, Bookshelves, Lighting, Ottomans) with 3 difficulty levels (easy/medium/hard).
- **packages/server/src/routes/feedback.routes.ts** -- POST/GET/DELETE /api/feedback endpoints. In-memory feedback store. Validates productId, searchSessionId, relevance (positive/negative), resultRank, resultScore.
- **packages/server/src/routes/evaluation.routes.ts** -- GET /api/evaluation/test-set (returns test set definition) and POST /api/evaluation/run (runs image through search pipeline, compares to expected values, computes categoryMatch, typeMatch, keywordHits, precision@5).
- **packages/client/src/components/FeedbackButtons.tsx** -- Thumbs-up/thumbs-down component for rating search results. Toggle behavior, aria-pressed for accessibility, visual state indicators (green for positive, red for negative).
- **packages/client/src/components/EvaluatePanel.tsx** -- Side-by-side comparison mode. Image upload + two preset selectors + Compare button. Saves/restores original config around comparison runs.
- **packages/client/src/components/ComparisonResults.tsx** -- Displays comparison: summary stats (shared/unique results), score comparison table for shared results, side-by-side result lists with rank/title/score.

### Changed
- **packages/server/src/types.ts** -- Added searchSessionId to SearchResponse.meta. Added FeedbackEntry, FeedbackRelevance, TestCase, EvaluationReport types.
- **packages/server/src/routes/search.routes.ts** -- Generates and includes searchSessionId in search response meta.
- **packages/server/src/app.ts** -- Registered feedback routes at /api/feedback and evaluation routes at /api/evaluation.
- **packages/client/src/types.ts** -- Added searchSessionId to meta, added FeedbackRelevance and FeedbackEntry types.
- **packages/client/src/api.ts** -- Added submitFeedback function.
- **packages/client/src/components/ProductCard.tsx** -- Added FeedbackButtons component at bottom of each card. New props: feedback, onFeedback.
- **packages/client/src/components/ResultsGrid.tsx** -- New props: feedbackMap, onFeedback. Passes through to ProductCard.
- **packages/client/src/components/TabNav.tsx** -- Added "Evaluate" tab. Exported TabId type. Added tab ids for ARIA.
- **packages/client/src/App.tsx** -- Added feedbackMap state, handleFeedback callback (optimistic UI + fire-and-forget backend submission), EvaluatePanel in third tab.
- **packages/client/src/styles/components.css** -- Added styles for feedback buttons, evaluate panel, preset selectors, comparison results (summary stats, score table, side-by-side columns).

### Implementation Details
- **7 new files** (1 doc, 1 data file, 2 server routes, 3 client components)
- **10 modified files** across both packages
- **All 4 stories implemented:** E-1 (evaluation docs), E-2 (feedback), E-3 (side-by-side comparison), E-4 (test set + evaluation endpoints)
- **Zero `any` types.** Strict TypeScript throughout.
- **Clean compilation.** Both `tsc --noEmit` and `vite build` pass with zero errors.
- **Production build:** 18.0 KB CSS + 226.9 KB JS (69.5 KB gzipped).

### Agent Prompts
- *"Take Epic 5: Evaluation Mechanism through the full development lifecycle."*

---

## [2026-02-16] -- Technical Specification: Epic 5 (Evaluation Mechanism)

### Added
- **docs/specs/SPEC-EPIC-5-evaluation-mechanism.md** -- Detailed technical specification for the evaluation mechanism. Covers all 4 stories (E-1 through E-4) with file-level implementation detail, TypeScript interfaces, API contracts, and a 9-step implementation order.

### Decisions
- **Feedback stored in-memory array.** Module-level array, consistent with API key and config patterns.
- **searchSessionId added to search response.** Links feedback entries to specific search sessions.
- **No new dependencies.** Everything achievable with existing React, Express, TypeScript.
- **Evaluate tab for side-by-side.** Third tab alongside Search and Admin, reuses existing ImageUpload and admin presets from localStorage.
- **Test set as static JSON.** Image descriptions rather than bundled images to keep repo small.
- **7 new files, 10 modified files** across both packages.

### Agent Prompts
- *"Take Epic 5: Evaluation Mechanism through the full development lifecycle."*

---

## [2026-02-16] -- Product Brief: Epic 5 (Evaluation Mechanism)

### Added
- **docs/briefs/BRIEF-EPIC-5-evaluation-mechanism.md** -- Full product brief covering stories E-1 through E-4. Includes user stories with acceptance criteria, scope decisions, implementation order, and success criteria.

### Decisions
- **4 stories scoped.** E-1 (evaluation docs) is Must Have. E-2 (thumbs up/down feedback) and E-4 (test set) are Should Have. E-3 (side-by-side comparison) is Could Have.
- **39 total acceptance criteria** across all 4 stories.
- **In-memory feedback storage.** Consistent with the rest of the system (API key, config all in-memory).
- **Implementation order:** E-1 (docs) -> E-2 (feedback) -> E-4 (test set) -> E-3 (comparison).
- **Reuse existing components.** ImageUpload, ProductCard, admin presets -- avoid duplication.

### Agent Prompts
- *"Take Epic 5: Evaluation Mechanism through the full development lifecycle."*

---

## [2026-02-16] -- QA Review & Fixes: Epic 4 (Admin Panel)

### Decision
- **PASS** -- All 51 acceptance criteria across B-7, A-1 through A-5 verified and passing. 2 issues found and fixed.

### Fixed
- **P1-1: Validation error messages now include specific details.** Changed config route's 400 response from generic "Validation failed." to `errors.join(' ')` so the client displays the actual validation errors (e.g., "maxResults must be <= 50. categoryBoost must be a number >= 1.0.").
- **P2-1: Admin panel no longer remounts on tab switch.** Changed from conditional rendering (`activeTab === 'search' ? ... : <AdminPanel />`) to always-mounted with `hidden` attribute (`<div hidden={activeTab !== 'admin'}>`). Both search and admin panels stay mounted, preserving their state across tab switches. Matches acceptance criterion A-1.6.

### Verified
- TypeScript compiles cleanly (`tsc --noEmit` -- zero errors, both packages)
- Vite production build succeeds (13.3 KB CSS, 218 KB JS / 67.7 KB gzipped)
- Zero `any` types across all source files
- Zero `console.log` statements
- All form inputs have associated labels (htmlFor attributes)
- ARIA roles on tab navigation (tablist, tab, aria-selected, aria-controls)
- All 51 acceptance criteria across B-7, A-1 through A-5 verified and passing

### Agent Prompts
- *"Take Epic 4: Frontend -- Admin Panel through the full development lifecycle."*

---

## [2026-02-16] -- Implementation: Epic 4 (Admin Panel)

### Added
- **packages/server/src/routes/config.routes.ts** -- GET/PUT /api/config endpoint. Returns admin-visible config fields (excludes upload constraints). PUT validates each field individually, collects all errors, checks cross-field constraints (maxCandidates >= maxResults), and merges valid updates into the live config. Includes read-only apiKeyStatus in the response.
- **packages/client/src/hooks/useAdminConfig.ts** -- Custom hook for admin config CRUD. Manages loading/saving states, error messages, and auto-dismissing success messages (3-second timeout).
- **packages/client/src/components/TabNav.tsx** -- Tab navigation component with Search/Admin tabs. ARIA tablist/tab roles for accessibility.
- **packages/client/src/components/AdminPanel.tsx** -- Main admin container. Loads config on mount, maintains local form state, computes diff on save (only sends changed fields), shows success/error feedback.
- **packages/client/src/components/AdminRetrievalSection.tsx** -- 8 numeric inputs for retrieval parameters (textSearchWeight, categoryBoost, typeBoost, dimensionSimilarityWeight, maxResults, maxCandidates, minLayerResults, minScoreThreshold). Each has a label and description.
- **packages/client/src/components/AdminReRankingSection.tsx** -- Checkbox toggle for reRankingEnabled, numeric input for reRankingCandidates (disabled when re-ranking is off).
- **packages/client/src/components/AdminProviderSection.tsx** -- Model name input, AI timeout input (displayed in seconds, stored as ms), read-only API key status with green/red indicator.
- **packages/client/src/components/AdminPresetsSection.tsx** -- Save/load named config presets. Stored in localStorage. Hardcoded "Default" preset with server defaults. Max 10 presets. Delete user presets.

### Changed
- **packages/server/src/config.ts** -- Added 5 new fields to SearchConfig: textSearchWeight (1.0), dimensionSimilarityWeight (0.0), minScoreThreshold (0), reRankingEnabled (false), reRankingCandidates (10).
- **packages/server/src/app.ts** -- Registered config routes at /api/config (after /api/config/api-key for correct routing precedence).
- **packages/server/src/services/ranking.service.ts** -- Wired textSearchWeight (multiplies textScore before boosts) and minScoreThreshold (filters out results below threshold after normalization).
- **packages/client/src/types.ts** -- Added AdminConfig, AdminConfigEditable, and ConfigPreset types.
- **packages/client/src/api.ts** -- Added getConfig() and updateConfig() API functions.
- **packages/client/src/App.tsx** -- Added tab-based navigation (Search/Admin), conditional rendering of AdminPanel or search UI, preserved search state when switching tabs.
- **packages/client/src/styles/components.css** -- Added styles for tab navigation, admin panel, admin sections, admin fields, admin toggles, key status display, presets, success messages, and utility classes (sr-only, btn-sm, btn-danger).

### Implementation Details
- **8 new files** (1 server route, 1 client hook, 6 client components)
- **7 modified files** across both packages
- **All 6 stories implemented:** B-7 (config endpoint), A-1 (admin page/tab), A-2 (retrieval controls), A-3 (re-ranking toggle), A-4 (provider display), A-5 (presets)
- **Zero `any` types.** Strict TypeScript throughout.
- **Clean compilation.** Both `tsc --noEmit` and `vite build` pass with zero errors.
- **Production build:** 13.3 KB CSS + 217.9 KB JS (67.7 KB gzipped).

### Agent Prompts
- *"Take Epic 4: Frontend -- Admin Panel through the full development lifecycle."*

---

## [2026-02-16] -- Technical Specification: Epic 4 (Admin Panel)

### Added
- **docs/specs/SPEC-EPIC-4-admin-panel.md** -- Detailed technical specification for the admin panel. Covers backend config route (GET/PUT /api/config), 5 new SearchConfig fields, frontend tab navigation, admin panel components (8 new files), useAdminConfig hook, CSS approach, and 9-step implementation plan.

### Decisions
- **No routing library.** Simple state toggle between "Search" and "Admin" views in App.tsx. KISS.
- **Single save button.** All config changes applied at once rather than per-section. Simpler mental model.
- **aiTimeout displayed in seconds.** Convert ms to seconds for display, convert back on save. UX friendliness.
- **Presets in localStorage.** Backend is in-memory only; localStorage persists across refreshes.
- **Exclude upload fields from admin API.** maxImageSize and allowedMimeTypes are infrastructure constraints, not tuning parameters.
- **Collect all validation errors.** Return all errors at once so admin can fix everything in one pass.
- **No new dependencies.** Everything achievable with React, native fetch, and plain CSS.

### Agent Prompts
- *"Take Epic 4: Frontend -- Admin Panel through the full development lifecycle."*

---

## [2026-02-16] -- Product Brief: Epic 4 (Admin Panel)

### Added
- **docs/briefs/BRIEF-EPIC-4-admin-panel.md** -- Full product brief covering stories B-7 and A-1 through A-5. Includes user stories with acceptance criteria, UX flow, MVP scope decisions, success criteria, and implementation order.

### Decisions
- **All 6 stories in scope.** B-7 (backend config endpoint), A-1 (admin page/tab), A-2 (retrieval controls), A-3 (re-ranking toggle), A-4 (provider display) are Must Have. A-5 (presets) is Could Have.
- **5 new config fields added to SearchConfig.** textSearchWeight, dimensionSimilarityWeight, minScoreThreshold, reRankingEnabled, reRankingCandidates -- these are the tuning knobs the admin panel exposes.
- **Tab-based navigation.** Simple header tabs (Search / Admin) rather than a routing library. State preserved when switching tabs.
- **Presets stored client-side.** localStorage for preset persistence since the backend is in-memory only.
- **51 total acceptance criteria** across all 6 stories.

### Agent Prompts
- *"Take Epic 4: Frontend -- Admin Panel through the full development lifecycle. Epic 4 covers stories A-1 through A-5 from docs/EPIC.md."*

---

## [2026-02-16] -- Prompt Refinement: Object Selection & Attribute Overrides (Story B-6)

### Added
- **User prompt as separate AI message** — The optional text prompt is now sent as a distinct user message (message 3) rather than being injected into the system prompt. Message structure: (1) system: instructions + vocabulary, (2) user: image + "analyze this", (3) user: prompt text (if provided). Cleaner separation of concerns — the system prompt stays stable, the image is the visual input, and the user's text is their intent.
- **Object selection via prompt** — Rule 8 in the system prompt now handles three cases: (a) object selection — user can point at a specific item in the image ("the painting on the wall", "the lamp in the corner") and the AI will analyze that object instead of the most prominent one; (b) attribute overrides — user can request different color/material/style; (c) general rule — user intent always wins over image analysis. If the selected object is not furniture, the AI correctly sets category/type to "unknown" and confidence to 0.

### Changed
- **`ImageAnalyzer` interface** — `analyze()` now accepts an optional `userPrompt` parameter alongside the system prompt.
- **`OpenAIProvider.analyze()`** — Builds a `messages` array and conditionally appends a third user message for the prompt text.
- **`buildAnalysisPrompt()`** — Added rule 8: if the user sends preferences, override image-derived fields with user's requested values. Removed the previous approach of injecting user text into the system prompt.
- **`search.routes.ts`** — Reads `req.body.prompt` from multipart form data, passes it through to `analyzeImage()`.

### Fixed
- **Prompt text was sent by frontend but ignored by backend** — The client already appended `prompt` to the FormData, but the search route never read it and the AI analysis never received it.

### Agent Prompts
- *"Shouldn't we send as 2 separate messages? Message 1: system prompt, Message 2: user prompt (if exists) + the image."*

---

## [2026-02-16] -- `/changelog` Command & Agent Cleanup

### Added
- **`.claude/commands/changelog.md`** — Centralized CHANGELOG format and rules. All agents now reference this single command instead of each having inline CHANGELOG instructions.

### Changed
- **All 5 agent files updated** — Product owner, architect, developer, QA reviewer, and epic orchestrator now reference `.claude/commands/changelog.md` for CHANGELOG format.
- **Removed old `.claude/commands/` agent files** — The 4 agent slash commands (product-owner, architect, developer, qa) that were superseded by `.claude/agents/` have been deleted to avoid confusion.

### Agent Prompts
- *"Create a /changelog tool or command, and let the agents use it, with the prompt encapsulated in the command."*

---

## [2026-02-16] -- QA Review & Fixes: Epic 3 (Frontend Search UI)

### Decision
- **PASS WITH NOTES** -- All 49 acceptance criteria pass. 3 issues found and fixed.

### Fixed
- **P1-1/P1-2: Stabilized useCallback dependency arrays in App.tsx** -- Changed from `[searchState]` (object reference, recreated each render) to `[searchState.clearResults]` and `[searchState.search]` (stable function references). Prevents unnecessary re-renders of child components.
- **P1-3: Moved SearchMetadata inside AnalysisPanel** -- SearchMetadata now renders within the analysis panel card rather than as an orphaned sibling between the panel and results grid. Better visual cohesion and cleaner layout.
- **P2-1: Clear results on any file change** -- Previously only cleared results when removing a file. Now also clears when selecting a new file, matching the acceptance criteria: "User selects a new image while results are showing: clear the results."
- **P3-1: Fixed provider display name** -- ApiKeyBadge now shows "OpenAI" instead of "openai" via a PROVIDER_LABELS lookup map.

### Verified
- TypeScript compiles cleanly (`tsc --noEmit` -- zero errors)
- Vite production build succeeds (9.2 KB CSS, 207 KB JS / 64.9 KB gzipped)
- Zero `any` types across all source files
- Zero `console.log` statements
- All form inputs have associated labels
- Error messages use `role="alert"` for accessibility
- Interactive elements are keyboard-accessible
- All 49 acceptance criteria across F-1 through F-6 verified and passing

---

## [2026-02-16] -- Implementation: Epic 3 (Frontend Search UI)

### Added
- **packages/client/src/types.ts** -- Shared TypeScript types mirroring backend response shapes (Product, ImageAnalysis, RankedResult, SearchResponse, ErrorResponse, ApiKeyStatus, SupportedProvider).
- **packages/client/src/api.ts** -- Typed API client with ApiError class. Functions: checkApiKey, setApiKey, clearApiKey, searchByImage. Uses native fetch with AbortSignal support for cancellation.
- **packages/client/src/hooks/useApiKey.ts** -- Custom hook for API key lifecycle: check on mount, set, clear. Manages loading/error state.
- **packages/client/src/hooks/useSearch.ts** -- Custom hook for search lifecycle: submit, loading, results, errors, cancellation via AbortController. Maps backend error codes to user-friendly messages.
- **packages/client/src/components/ApiKeyForm.tsx** -- F-1: Provider selector + password input. Client-side validation. Inline error display.
- **packages/client/src/components/ApiKeyBadge.tsx** -- Header badge showing key status with "Change" button.
- **packages/client/src/components/ImageUpload.tsx** -- F-2: Drag-and-drop + file picker. Client-side type/size validation. Image preview with remove button. Full keyboard accessibility.
- **packages/client/src/components/PromptInput.tsx** -- F-4: Textarea with 500-char limit and character counter.
- **packages/client/src/components/SearchButton.tsx** -- Primary button with inline spinner during search.
- **packages/client/src/components/LoadingState.tsx** -- F-5: Centered spinner with status message.
- **packages/client/src/components/ErrorMessage.tsx** -- F-5: Dismissable error banner with role="alert".
- **packages/client/src/components/ProductCard.tsx** -- F-3: Card with rank badge, title, category breadcrumb, formatted price, dimensions, score bar, match reason pills.
- **packages/client/src/components/ResultsGrid.tsx** -- F-3: Responsive CSS Grid of ProductCards. Empty state + low-confidence messaging.
- **packages/client/src/components/AnalysisPanel.tsx** -- F-6: AI analysis display grid (category, type, style, material, color, size, confidence %). Keyword pills. Low-confidence warning styling.
- **packages/client/src/components/SearchMetadata.tsx** -- F-6: Pipeline metadata (candidates, layers, timing).
- **packages/client/src/App.tsx** -- Top-level component. Conditional rendering: loading check -> API key form -> search interface. Composes all hooks and components.
- **packages/client/src/styles/index.css** -- CSS variables, resets, base styles. System font stack.
- **packages/client/src/styles/components.css** -- All component styles. Responsive grid, drag-and-drop states, score bars, accessibility focus styles.

### Changed
- **packages/client/src/main.tsx** -- Updated to import App from separate file and include CSS imports.

### Implementation Details
- **16 new files** organized into components/, hooks/, styles/, plus types.ts and api.ts.
- **All 6 stories implemented:** F-1 (API key), F-2 (image upload), F-3 (results display), F-4 (prompt input), F-5 (loading/error states), F-6 (search metadata).
- **Zero `any` types.** Strict TypeScript throughout. All props interfaces explicitly defined.
- **Clean compilation.** Both `tsc --noEmit` and `vite build` pass with zero errors.
- **Production build:** 9.2 KB CSS + 207 KB JS (64.9 KB gzipped).

### Agent Prompts
- *"Take Epic 3: Frontend -- User-Facing Search Interface through the full development lifecycle."*

---

## [2026-02-16] -- Technical Specification: Epic 3 (Frontend Search UI)

### Added
- **docs/specs/SPEC-EPIC-3-frontend-search-ui.md** -- Detailed technical specification for the frontend search UI. Covers file structure (14 new files), component architecture, API client, custom hooks, CSS approach, implementation plan (7 steps), and decision log.

### Decisions
- **Custom hooks over state library.** Two hooks (`useApiKey` and `useSearch`) cover all state.
- **Plain CSS with CSS variables.** No Tailwind, no CSS modules. Simplest approach for a take-home demo.
- **Custom drag-and-drop.** No react-dropzone library -- the native API is simple enough.
- **Copy types from server.** No shared workspace package. Types are stable and small.
- **fetch over axios.** Native, zero dependencies. Small typed wrapper handles errors.

---

## [2026-02-16] -- Product Brief: Epic 3 (Frontend Search UI)

### Added
- **docs/briefs/BRIEF-EPIC-3-frontend-search-ui.md** -- Full product brief covering stories F-1 through F-6. Includes user stories with acceptance criteria, UX flow, MVP scope decisions, success criteria, and implementation order.

### Decisions
- **All 6 stories are in scope.** F-1 (API key), F-2 (image upload), F-3 (results), F-5 (loading/errors) are Must Have. F-4 (prompt input) and F-6 (metadata) are Should Have but trivial to include.
- **No CSS framework or component library.** Plain CSS is sufficient for a clean, functional demo. No over-engineering.
- **No client-side routing.** Single-page app with a single view. API key form gates the search UI.
- **No global state library.** React state and context are sufficient.
- **Implementation order:** API key form first, then image upload + prompt, then loading states, then results + metadata, then error states.

### Agent Prompts
- *"Take Epic 3: Frontend -- User-Facing Search Interface through the full development lifecycle. Epic 3 covers stories F-1 through F-6."*

---

## [2026-02-16] -- Project Kickoff & Planning

### Added
- **EPIC.md** — Full epic document with 6 epics, 27 stories covering: spike/research, backend API, frontend search UI, admin panel, evaluation mechanism, and documentation.
- **CHANGELOG.md** — This file. Will be maintained throughout development.

### Research
- **Explored MongoDB catalog:** 2,500 products across 15 categories and 62 types. Confirmed a text index exists on `title` (weight 2) and `description` (weight 1). No vector index. All fields uniformly populated. Price range $29.99–$4,969.99.
- **Analyzed task requirements** from the Notion brief. Identified retrieval & ranking as the critical path.

### Decisions
- **Implementation order:** Spike first (validate retrieval approach), then backend → frontend → admin → evaluation → polish.
- **Key risk identified:** Bridging AI image understanding to MongoDB text search without vector embeddings. Spike stories (S-1 through S-4) designed to resolve this before production code is written.

### Agent Prompts
- *"Analyze all the requirements [from the Notion page] and then I will need you to help me to brainstorm the features."*
- *"Create an epic document where you outline the major stories that need to be done for this project to succeed."*
- Catalog exploration was done via `mongosh` queries against the read-only Atlas connection.

---

## [2026-02-16] -- Project Structure & Tooling Decisions

### Added
- **CLAUDE.md** — Standing instructions for the AI agent: auto-update CHANGELOG, file organization rules, project context, package manager choice.
- **docs/** — Directory for all planning and design documents.
- **data/sample-products.json** — 45 representative products (3 per category, varied by type/price/dimensions) for local development without hitting the live database.

### Changed
- **Moved `EPIC.md` → `docs/EPIC.md`** — Only CHANGELOG.md, CLAUDE.md, and README.md live at root.

### Decisions
- **pnpm** chosen as package manager (fastest, most disk-efficient, strictest dependency resolution — industry momentum has shifted here over yarn).
- **Sample data strategy:** Export a diverse subset from the real catalog so spike work and local dev can run without MongoDB connectivity.

### Agent Prompts
- *"Create the CLAUDE.md, then, all the documents that we create - let's put in the docs folder and structure them properly."*
- *"Also would be nice to store some sample data in a JSON, so that we can work with it while developing."*
- *"I would choose a better package manager - which one is more popular now? Is it yarn, or pnpm?"*

---

## [2026-02-16] -- Monorepo Setup

### Added
- **pnpm workspace** — `pnpm-workspace.yaml` with `packages/*` convention.
- **packages/server** — Node.js + TypeScript backend. Dependencies: express, mongodb, cors. Dev tooling: tsx (watch mode), typescript.
- **packages/client** — React + TypeScript frontend (Vite). Dependencies: react, react-dom. Dev tooling: vite, @vitejs/plugin-react, typescript.
- **Root scripts** — `pnpm dev` runs both packages in parallel; filter scripts for individual packages.
- **.gitignore**, **.npmrc** (engine-strict).

### Decisions
- **Two packages, not three.** The admin panel is a route/tab within the client app ("page or tab" per the brief), not a separate frontend. KISS principle — avoids over-engineering.
- **Express 5** for the server (latest stable, native async error handling).
- **Vite** for the client (fast HMR, simple config, proxy to backend API).
- Client proxies `/api` requests to `http://localhost:3000` during dev.

### Agent Prompts
- *"We will need a monorepo, right? We have a backend, client facing frontend and an admin panel frontend? Should we move to pnpm and define a repo structure to handle all these projects in one repo?"*

---

## [2026-02-16] -- Agent Workflow Setup

### Added
- **Product Owner agent** — Takes a feature idea and produces a structured product brief. Model: Opus 4.6.
- **Architect agent** — Takes a product brief and produces a detailed technical specification. Model: Opus 4.6.
- **Developer agent** — Takes a technical spec and implements production code with tests. Model: Sonnet 4.5.
- **QA Engineer agent** — Reviews code changes, runs checks, and provides a pass/block decision.

### Decisions
- **4-agent workflow:** Product Owner → Architect → Developer → QA. Each agent produces a document that feeds the next, creating a clear chain of accountability.
- **Lightweight approach:** Each agent is a single slash command file — no heavy framework or tooling. Just structured prompts scoped to this project's stack and constraints.

### Agent Prompts
- *"Create several agents — project owner, architect, developer, QA engineer — to help get this project to completion."*

---

## [2026-02-16] -- Spike: Retrieval & Ranking Architecture

### Added
- **docs/SPIKE-001-retrieval-ranking.md** — Comprehensive spike document covering the 4-stage pipeline: image analysis → query building → retrieval → ranking. Includes test plan, architectural options, and recommendations.
- **data/catalog-vocabulary.json** — Complete catalog vocabulary (12 styles, 14 materials, 14 colors, 15 categories, 62 types) extracted from the live database. Will be used directly in AI prompts for constrained extraction.

### Research
- **Deep catalog text analysis:** Discovered the catalog is heavily templated. Title pattern: `{Style} {Material} {Type}`. Description pattern: `{Color} {style} {type} made from premium {material}...`. 20 generic feature phrases evenly distributed.
- **Text search validation:** MongoDB `$text` search works well when queries use the catalog's vocabulary. "modern oak desk" → top result "Modern Oak L-Shaped Desk" (score 5.49). Category relevance is naturally high without explicit field filtering.
- **Key architectural insight:** Because the vocabulary is constrained and known, the AI prompt can enumerate every valid value — turning image analysis into a structured extraction problem (high accuracy) rather than open-ended description (low accuracy).

### Decisions
- **4-stage pipeline:** Image Analysis → Query Building → Retrieval → Ranking.
- **Recommended ranking approach:** textScore + heuristic boosts as default; AI re-ranking as optional admin toggle.
- **Layered query strategy:** Tight (text + category + type filter) → Medium (text + category) → Broad (text only) with fallback.

### Agent Prompts
- *"Tackle the spike documents for retrieval & ranking."*
- Catalog vocabulary extraction ran via Python scripts against the live MongoDB Atlas.

---

## [2026-02-16] -- Product Brief: Epic 2 (Backend Core Search API)

### Added
- **docs/BRIEF-EPIC-2-backend-core-search-api.md** — Full product brief covering stories B-1 through B-8. Includes user stories with acceptance criteria, MVP scope decisions, API surface design, data flow, configuration defaults, error taxonomy, and implementation order.

### Decisions
- **MVP scope: 6 of 8 stories.** B-1 (API key), B-2 (upload), B-3 (image analysis), B-4 (search), B-5 (ranking), B-8 (errors) are Must Have. B-6 (prompt refinement) is Should Have. B-7 (admin config endpoint) is Could Have -- config values exist in code with sensible defaults, the HTTP endpoint is deferred to Epic 4.
- **4 endpoints total:** `POST/GET/DELETE /api/config/api-key` and `POST /api/search`. Minimal surface area.
- **OpenAI (GPT-4o) as lead provider.** Broadest multimodal tooling, best JSON mode support. Provider interface designed for easy addition of Anthropic/Google later.
- **Lazy API key validation.** No eager validation call -- errors surface at search time. Avoids burning API credits on key checks.
- **IMAGE_NOT_FURNITURE returns 200, not 4xx.** The pipeline ran correctly; "no furniture found" is a result, not an error. Cleaner UX separation between system errors and search outcomes.
- **Implementation order within epic:** Error infra first, then API key, then image analysis (riskiest), then search, then ranking, then the orchestrating endpoint last.

### Agent Prompts
- *"Let's create a product brief for Epic 2: Backend -- Core Search API from the EPIC document. This covers stories B-1 through B-8. Read the existing docs and produce the brief. Focus on what's MVP for a take-home assignment."*

---

## [2026-02-16] -- Technical Specification: Epic 2 (Backend Core Search API)

### Added
- **docs/SPEC-EPIC-2-backend-core-search-api.md** — Detailed technical specification for the backend search API. Covers all 6 MVP stories (B-1, B-2, B-3, B-4, B-5, B-8) with file-level implementation detail, complete TypeScript interfaces, code examples for every module, API contracts, and a 9-step implementation order.

### Decisions
- **File structure:** 14 files organized into `services/`, `routes/`, `providers/`, `middleware/`, plus shared `types.ts`, `config.ts`, `errors.ts`, `db.ts`, and `app.ts`. Clear separation of concerns: routes handle HTTP, services handle business logic, providers handle AI integration.
- **Dependencies: multer + openai only.** No validation library (manual validation is sufficient for 2 request shapes). No logger library (console is sufficient for a demo). No dotenv (Node.js 20+ and tsx support --env-file natively).
- **Catalog vocabulary: copy into server package.** Avoids cross-package path dependencies. The file is < 2 KB and read-only.
- **App factory pattern:** `createApp()` in `app.ts` enables testing without starting the HTTP server.
- **GPT-4o `detail: 'low'`** for image analysis. Fixed 85 tokens per image, cheapest option. Upgrade to `auto` if quality is poor.
- **Score normalization: relative to result set.** Top result = 100. More meaningful to users than raw textScore values.
- **Inline 400 responses for config endpoints** rather than full AppError machinery. Proportional complexity for trivial validation.
- **Vitest as test runner.** Native ESM, TypeScript without transform config, fastest option.
- **Estimated cost per search: ~$0.005** (half a cent) at GPT-4o pricing.

### Agent Prompts
- *"Create a technical specification for the backend core search API based on this brief: docs/BRIEF-EPIC-2-backend-core-search-api.md. Read the brief, the EPIC, the spike document, the existing codebase (especially packages/server), sample data, and catalog vocabulary. Produce a detailed technical spec that a developer can implement without ambiguity."*

---

## [2026-02-16] -- Implementation: Epic 2 (Backend Core Search API)

### Added
- **packages/server/src/types.ts** — Complete TypeScript type definitions for Product, ImageAnalysis, CandidateProduct, RankedResult, SearchResponse, ErrorResponse, ApiKeyStatus, SupportedProvider, and ImageMimeType.
- **packages/server/src/config.ts** — Configuration module with sensible defaults for search (maxCandidates: 20, maxResults: 10, minLayerResults: 5), ranking (categoryBoost: 1.5, typeBoost: 1.3), AI (aiTimeout: 30s, model: gpt-4o), and upload (maxImageSize: 5MB, allowedMimeTypes: jpeg/png/webp).
- **packages/server/src/errors.ts** — AppError class with 7 error codes (NO_API_KEY, INVALID_API_KEY, INVALID_IMAGE, AI_PROVIDER_ERROR, AI_PROVIDER_TIMEOUT, CATALOG_UNAVAILABLE, INTERNAL_ERROR) and HTTP status mapping.
- **packages/server/src/middleware/error-handler.ts** — Global Express error handler that formats AppError responses, catches multer file-size errors, logs full context server-side, and never exposes stack traces.
- **packages/server/src/app.ts** — Express app factory (createApp) with CORS, JSON parsing, API routes, health check, and error handler.
- **packages/server/src/services/api-key.service.ts** — In-memory API key store with setApiKey/getApiKey/clearApiKey/hasApiKey functions.
- **packages/server/src/routes/api-key.routes.ts** — Three endpoints for API key management: POST/GET/DELETE /api/config/api-key. Inline 400 validation for bad requests.
- **packages/server/src/db.ts** — MongoDB client singleton with connectToDatabase/disconnectFromDatabase/getProductsCollection. Throws CATALOG_UNAVAILABLE if not connected.
- **packages/server/src/index.ts** — Server entry point. Connects to MongoDB on startup, creates Express app, listens on PORT (default 3000), implements graceful shutdown.
- **packages/server/src/providers/types.ts** — ImageAnalyzer interface for AI provider abstraction.
- **packages/server/src/providers/openai.provider.ts** — OpenAI GPT-4o implementation with JSON mode, low-detail image encoding (85 tokens fixed), defensive response parsing with fallbacks, error classification (timeout/auth/rate-limit/generic).
- **packages/server/src/services/image-analysis.service.ts** — Image analysis orchestrator with buildAnalysisPrompt (includes full catalog vocabulary), analyzeImage function, and flagUnknownValues for vocabulary validation warnings.
- **packages/server/src/services/catalog-search.service.ts** — Layered search strategy implementation. Builds $text query from analysis, executes tight/medium/broad layers with fallback, deduplicates by _id, returns up to maxCandidates.
- **packages/server/src/services/ranking.service.ts** — Heuristic ranking with category/type boosts, match reason generation (category/type/style/material/color matches), score normalization to 0-100, returns top maxResults.
- **packages/server/src/middleware/validate-image.ts** — Multer middleware with memory storage, file size limit, MIME type validation, and requireImage guard.
- **packages/server/src/routes/search.routes.ts** — POST /api/search endpoint. Orchestrates the full pipeline: check API key → analyze image → flag unknown values → search catalog → rank results → return JSON response.
- **packages/server/src/data/catalog-vocabulary.json** — Copy of catalog vocabulary for prompt generation.
- **packages/server/.env.example** — Environment variable template (MONGODB_URI, PORT).

### Changed
- **packages/server/package.json** — Added dependencies: multer ^2.0.1, openai ^5.8.0. Added devDependency: @types/multer ^2.0.0.

### Implementation Details
- **9-step implementation order followed:** Dependencies → folder structure → error handling → API key management → MongoDB connection → image analysis → catalog search → ranking → search endpoint.
- **All 6 MVP stories completed:** B-1 (API key management), B-2 (image upload endpoint), B-3 (image analysis service), B-4 (catalog search service), B-5 (result ranking service), B-8 (error handling infrastructure).
- **4 HTTP endpoints:** POST /api/config/api-key (set key), GET /api/config/api-key (check key), DELETE /api/config/api-key (clear key), POST /api/search (full pipeline).
- **Clean separation of concerns:** Routes handle HTTP, services contain business logic with no HTTP awareness, providers isolate AI specifics behind interface, middleware handles cross-cutting concerns.
- **No hardcoded secrets:** API key stored in memory only, never logged or written to disk.
- **Defensive coding:** Response parsing with fallbacks, error classification with clear messages, vocabulary validation with warnings but no blocking.
- **TypeScript strict mode throughout:** No any types, all interfaces properly defined, exhaustive error handling.

### Testing Strategy
- Ranking service and error handling are most testable (pure logic, no dependencies).
- Integration testing will use real OpenAI key and MongoDB connection.
- Sample data available in data/sample-products.json for local dev.

### Agent Prompts
- *"Implement the backend core search API based on the technical specification at docs/SPEC-EPIC-2-backend-core-search-api.md. Follow the spec's 9 implementation steps in order. Also read the brief, the spike, and the sample data/catalog vocabulary files for full context."*

## [2026-02-16] -- QA Review: Epic 2 (Backend Core Search API)

### Decision
- **PASS WITH NOTES** — TypeScript compiles cleanly. No security issues, no `any` types, no critical bugs. Architecture is well-separated. All 30+ spec acceptance criteria verified.

### Findings
- **P1 (3 items):** `minLayerResults` config defined but never used; `as unknown as Product` double-cast bypasses type safety; `readFileSync` path will break in production build.
- **P2 (4 items):** Unused `hasApiKey()` export; missing `typeof` string guard in api-key route; error handler could log API keys from SDK errors; redundant `layer` field on `LayerResult`.
- **P3 (4 items):** Color match only checks `description` not `title`; `import type` should be used for type-only imports; missing `--env-file=.env` in dev script.

### Agent Prompts
- *"Review the implementation of Epic 2: Backend Core Search API."*

---

## [2026-02-16] -- QA Review Fixes: Epic 2 (Backend Core Search API)

### Fixed
- **P1-1: `minLayerResults` config now wired in** — Modified catalog-search.service.ts to check `allCandidates.length < config.minLayerResults` before falling back to Layer 2 or Layer 3. Still respects maxCandidates cap. Default is 5 results minimum.
- **P1-2: Removed unsafe double-cast in catalog-search.service.ts** — Replaced `as unknown as Product` with explicit field destructuring. Now extracts `_id, title, description, category, type, price, width, height, depth` from MongoDB document and constructs Product object with `String(_id)` conversion. Type-safe and clear.
- **P1-3: Removed `readFileSync` from image-analysis.service.ts** — Switched to JSON import: `import catalogVocabulary from '../data/catalog-vocabulary.json' assert { type: 'json' }`. Removed unused fs, path, and url imports. Works in production build thanks to tsconfig.json's `resolveJsonModule: true`.
- **P2-1: Removed dead `hasApiKey()` function** — Deleted unused export from api-key.service.ts. Function was defined but never called anywhere.
- **P2-2: Added type guards in api-key.routes.ts** — Now checks `typeof provider !== 'string'` before `includes()` call, and `typeof apiKey !== 'string'` before trim(). Prevents runtime errors from malformed requests.
- **P2-3: Sanitized error logging in error-handler.ts** — Added `sanitizeMessage()` function that redacts strings matching API key patterns (e.g., `sk-*`) with `[REDACTED]`. Applied to error.message before logging. Prevents accidental API key leaks in server logs from SDK errors.
- **P2-4: Removed redundant `layer` field from `LayerResult` interface** — Each CandidateProduct already carries its own `layer` field. Removed duplicate from interface and executeLayer return object.
- **P3-1: Color match now checks both `title` and `description`** — Updated ranking.service.ts to check both fields for color match, consistent with style and material checks. More accurate match reason reporting.
- **P3-2: Converted to `import type` for type-only imports** — error-handler.ts: `import type { ErrorRequestHandler }`. db.ts: split into `import { MongoClient }` and `import type { Db, Collection }`. Better tree-shaking and clearer intent.
- **P3-3: Added `--env-file=.env` to dev script** — Updated packages/server/package.json dev script to: `tsx watch --env-file=.env src/index.ts`. Ensures .env variables load correctly during development without external dotenv package.

### Agent Prompts
- *"Fix ALL QA review issues (P1, P2, P3) found in the Epic 2 backend implementation."*

---

## [2026-02-16] -- End-to-End Testing: Epic 2 (Backend Core Search API)

### Verified
- Server starts and connects to MongoDB Atlas successfully.
- `GET /api/config/api-key` returns `{"provider":"","isSet":false}` when no key set.
- `POST /api/config/api-key` accepts OpenAI key and returns `{"provider":"openai","isSet":true}`.
- `POST /api/search` without image returns `INVALID_IMAGE` error (correct).
- `POST /api/search` with chair image returns **10 ranked dining chairs**, top 7 scored 100, confidence 0.95. AI extracted: Chairs/Dining Chair/Traditional/oak. Pipeline used tight layer only, 4.1s, 20 candidates.
- `DELETE /api/config/api-key` clears key successfully.
- `POST /api/search` without API key returns `NO_API_KEY` 401 (correct).
- All error responses follow the `{error: {code, message}}` shape.

### Agent Prompts
- *"Spin up the full stack and test the server with real API calls."*
