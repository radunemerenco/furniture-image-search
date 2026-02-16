# EPIC: Image-Based Product Search for Furniture Catalog

## Context

Build a full-stack application where a user uploads a furniture image and receives ranked matches from a 2,500-product MongoDB catalog. The system uses a frontier AI model to analyze images and bridge visual understanding to text-based catalog retrieval.

**Catalog facts:**
- 2,500 products, 15 categories, 62 sub-types
- Text index exists on `title` (weight 2) and `description` (weight 1)
- Read-only database — no schema or index modifications allowed
- Fields: title, description, category, type, price, width, height, depth

---

## Story Map

### Epic 1: Spike — Retrieval & Ranking Architecture

> **Goal:** Validate the core approach before building anything. This is the highest-risk area.

| ID | Story | Description | Priority |
|----|-------|-------------|----------|
| S-1 | **Spike: Image → Structured Query Pipeline** | Test how well frontier models (GPT-4o, Claude, Gemini) can extract structured furniture attributes from an image: category, type, material, style, color, approximate dimensions. Compare prompt strategies. | Critical |
| S-2 | **Spike: MongoDB Text Search Effectiveness** | Test the existing `$text` index with various query formulations. Measure how well `textScore` correlates with relevance for different keyword strategies (broad vs. specific, single vs. compound). | Critical |
| S-3 | **Spike: Re-ranking with AI** | Test whether a second AI pass (sending top-N text-search results + original image to the model) improves ranking quality over raw textScore. Measure cost and latency tradeoff. | Critical |
| S-4 | **Spike: Multi-field Filtering Strategy** | Test combining `$text` search with `category`/`type` filters and price/dimension ranges. Determine when filtering helps vs. when it over-constrains. | High |

**Deliverable:** A spike document with findings, chosen architecture, and rationale.

---

### Epic 2: Backend — Core Search API

> **Goal:** Implement the search pipeline as a Node.js + TypeScript API.

| ID | Story | Description | Priority |
|----|-------|-------------|----------|
| B-1 | **API key management** | Accept the user's AI provider API key at runtime. Store in-memory only (never persisted). Support at minimum one frontier provider; design for easy addition of others. | Critical |
| B-2 | **Image upload endpoint** | Accept image upload (multipart/form-data or base64). Validate file type, size limits. | Critical |
| B-3 | **Image analysis service** | Send uploaded image to frontier model. Extract structured attributes (category, type, material, style, color, keywords, estimated dimensions). | Critical |
| B-4 | **Catalog search service** | Query MongoDB using extracted attributes. Combine `$text` search with optional field filters. Return scored results. | Critical |
| B-5 | **Result ranking service** | Implement ranking logic. This may include textScore normalization, category/type boost, dimension similarity scoring, or AI-based re-ranking — depending on spike findings. | Critical |
| B-6 | **Optional prompt refinement** | Accept a user's natural-language query alongside or after the image. Merge intent from the prompt with image analysis to adjust the search. | High |
| B-7 | **Admin configuration endpoint** | Expose GET/PUT for retrieval meta-parameters: weights, thresholds, result count, re-ranking toggle, provider selection, etc. Store in-memory with sensible defaults. | High |
| B-8 | **Error handling & edge cases** | Unrecognizable images, API failures, no matches, timeout handling. Return meaningful error responses. | Medium |

---

### Epic 3: Frontend — User-Facing Search Interface

> **Goal:** A clean, functional React + TypeScript UI for image-based search.

| ID | Story | Description | Priority |
|----|-------|-------------|----------|
| F-1 | **API key input** | On first use, prompt user for their AI provider API key. Store in-memory (React state or context). Show provider selector if multiple supported. | Critical |
| F-2 | **Image upload UI** | Drag-and-drop or file picker for uploading a furniture image. Show image preview. | Critical |
| F-3 | **Search results display** | Show ranked product matches as cards: title, category, type, price, dimensions, relevance score/indicator. | Critical |
| F-4 | **Optional prompt input** | Text field for the user to type a natural-language refinement alongside the image (e.g., "something similar but in oak" or "under $500"). | High |
| F-5 | **Loading & error states** | Skeleton/spinner during search. Friendly error messages for failures. Empty state for no results. | Medium |
| F-6 | **Search metadata display** | Show what the AI "understood" from the image (extracted attributes) so the user has transparency into the matching logic. | Medium |

---

### Epic 4: Frontend — Admin Panel

> **Goal:** Internal back-office interface for configuring the matching system.

| ID | Story | Description | Priority |
|----|-------|-------------|----------|
| A-1 | **Admin page/tab** | Separate route or tab for admin configuration. Not consumer-facing. | High |
| A-2 | **Retrieval parameter controls** | Expose tunable parameters: text search weight, category boost factor, dimension similarity weight, max results, minimum score threshold. | High |
| A-3 | **Re-ranking toggle & config** | Enable/disable AI re-ranking pass. Configure how many candidates to re-rank. | High |
| A-4 | **Provider configuration** | Select AI provider, model version. Display key status (valid/invalid) without exposing the key. | Medium |
| A-5 | **Parameter presets** | Save/load named parameter configurations for quick A/B testing. | Low |

---

### Epic 5: Evaluation Mechanism

> **Goal:** Demonstrate thinking about match quality measurement.

| ID | Story | Description | Priority |
|----|-------|-------------|----------|
| E-1 | **Evaluation approach documentation** | Write up the evaluation strategy in README: what metrics matter (precision@k, nDCG, category accuracy), how you'd measure them at scale. | High |
| E-2 | **Lightweight in-app evaluation** | Add a simple feedback mechanism: user can thumbs-up/thumbs-down individual results. Log to console or in-memory store. | Medium |
| E-3 | **Side-by-side comparison mode** | Allow comparing results from two different parameter configurations on the same image. Useful for admin tuning. | Low |
| E-4 | **Evaluation test set** | Curate 5–10 test images with expected categories/types. Run them through the system and report hit rate. | Medium |

---

### Epic 6: Documentation & Delivery

> **Goal:** Meet all deliverable requirements.

| ID | Story | Description | Priority |
|----|-------|-------------|----------|
| D-1 | **README.md — Setup instructions** | Clear steps to run locally (prerequisites, env vars, install, start). | Critical |
| D-2 | **README.md — Design overview** | Key design choices, retrieval & ranking approach, tradeoffs, architecture diagram. | Critical |
| D-3 | **README.md — Future features** | Prioritized list of what you'd build next. | High |
| D-4 | **CHANGELOG.md** | Maintain throughout development. Include prompts given to AI coding tools. | Critical |
| D-5 | **Code quality pass** | Lint, format, remove dead code. Ensure KISS/DRY/separation of concerns. | High |

---

## Suggested Implementation Order

```
1. Spike (Epic 1)          — Validate approach before writing production code
2. Backend core (B-1→B-5)  — Get the pipeline working end-to-end
3. Frontend search (F-1→F-3) — Wire up the happy path
4. Prompt refinement (B-6, F-4) — Layer on the optional query
5. Admin panel (Epic 4)    — Expose the tuning knobs
6. Evaluation (Epic 5)     — Prove the system works
7. Polish & docs (Epic 6)  — Ship it
```

---

## Open Questions

1. **Which AI provider to lead with?** OpenAI (GPT-4o) has the broadest multimodal tooling. Claude has strong vision too. Spike should compare at least two.
2. **Re-ranking: worth the latency?** If text search + filters already get us 80% accuracy, re-ranking may add cost without proportional benefit. Spike will answer.
3. **How to handle "no good matches"?** Should we return the best we have with a low-confidence indicator, or return empty? This is a UX and ranking-threshold question.
4. **Admin state persistence?** Requirements say API key is in-memory only, but admin params could arguably be persisted to a local JSON file for convenience. Clarify.
