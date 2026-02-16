# Furniture Image Search

Upload a photo of any furniture item and instantly find similar products from a 2,500-item catalog. The system uses GPT-4o vision to analyze the image, extracts structured attributes, and searches a MongoDB catalog using a multi-layered text retrieval strategy with heuristic ranking.

Built as a full-stack TypeScript application with React + Vite on the frontend and Express 5 + MongoDB on the backend.

---

## How It Works

The search pipeline has four stages:

```mermaid
flowchart LR
    subgraph Client["React Client"]
        Upload["Image Upload"]
        Prompt["Optional Text Prompt"]
        Results["Ranked Results"]
    end

    subgraph Server["Express Server"]
        direction TB
        S1["1. Image Analysis"]
        S2["2. Query Building"]
        S3["3. Retrieval"]
        S4["4. Ranking"]
        S1 --> S2 --> S3 --> S4
    end

    subgraph External["External Services"]
        OpenAI["OpenAI GPT-4o"]
        MongoDB["MongoDB Atlas"]
    end

    Upload --> S1
    Prompt --> S1
    S1 <--> OpenAI
    S3 <--> MongoDB
    S4 --> Results
```

### Stage 1: Image Analysis

The uploaded image is sent to GPT-4o with a carefully crafted prompt that includes the **complete catalog vocabulary** -- all 15 categories, 62 types, 12 styles, 14 materials, and 14 colors. This turns an open-ended "describe this furniture" task into a **constrained extraction problem** where the AI picks from known values, dramatically improving accuracy.

The AI returns structured JSON: category, type, style, material, color, size estimate, search keywords, and a confidence score.

If the user provides an optional text prompt (e.g., "the lamp in the corner" or "something similar but in oak"), user intent overrides the image analysis.

### Stage 2: Query Building

The extracted attributes are composed into a MongoDB `$text` search string. Style, material, type, color, and keywords are combined into a single query that leverages the existing text index on `title` (weight 2) and `description` (weight 1).

### Stage 3: Retrieval (Layered Search)

A three-layer fallback strategy balances precision with recall:

| Layer | Query | When Used |
|-------|-------|-----------|
| **Tight** | `$text` + category filter + type filter | Always tried first (most precise) |
| **Medium** | `$text` + category filter only | If tight returns fewer than 5 results |
| **Broad** | `$text` only | If medium still returns too few results |

Results are merged across layers with deduplication. This ensures that if the AI correctly identifies the category and type, the tight layer delivers highly relevant results -- but the system gracefully degrades when the AI is less certain.

### Stage 4: Ranking

Candidates are scored using `textScore` (from MongoDB) multiplied by heuristic boosts:

- **Category match**: 1.5x boost when the product's category matches the AI's classification
- **Type match**: 1.3x boost when the specific type matches
- **Match reasons**: Style, material, and color matches are reported as human-readable explanations

Scores are normalized to 0--100 (top result = 100). An optional AI re-ranking pass can be enabled from the admin panel for higher-quality ranking at the cost of additional latency.

---

## Key Design Decisions

### Why text search instead of vector embeddings?

The database is **read-only** -- no schema or index modifications allowed. There is an existing text index on `title` and `description`, but no vector index. The text search approach works well here because the catalog data is heavily templated (titles follow a `{Style} {Material} {Type}` pattern), making keyword matching surprisingly effective.

### Why constrain the AI to catalog vocabulary?

Open-ended image descriptions produce terms that may not exist in the catalog (e.g., "wooden" when the catalog uses specific wood types like "oak" or "walnut"). By providing the exact vocabulary in the prompt, the AI's output directly maps to searchable terms, eliminating a lossy translation step.

### Why layered search instead of a single query?

A single query with all filters applied risks returning zero results if any filter is wrong. The layered approach tries the most specific query first and progressively relaxes constraints, giving the AI's strongest signals (category + type) a chance to shine while guaranteeing some results even when classification is uncertain.

### Why heuristic ranking over pure AI re-ranking?

Heuristic ranking is **fast** (~1ms), **free** (no API call), and **deterministic**. AI re-ranking adds 1--3 seconds of latency and additional cost per search. For a demo, the heuristic approach provides good-enough quality with instant feedback. Re-ranking is available as an admin toggle for when quality matters more than speed.

### Why in-memory state?

API keys, configuration, and feedback are stored in-memory only. This is a deliberate choice for a demo application -- no data persistence means no security risk of stored credentials and simpler deployment. Configuration presets are saved to `localStorage` on the client for convenience.

---

## Project Structure

```
furniture-image-search/
  packages/
    server/             Express 5 + TypeScript backend
      src/
        services/       Business logic (image analysis, catalog search, ranking)
        routes/         HTTP endpoints (search, config, feedback, evaluation)
        providers/      AI provider abstraction (OpenAI, extensible)
        middleware/      Error handling, image validation (multer)
        config.ts       Runtime configuration with sensible defaults
        types.ts        Shared TypeScript interfaces
        db.ts           MongoDB connection management
        app.ts          Express app factory
    client/             React + Vite + TypeScript frontend
      src/
        components/     20 React components (search, admin, evaluation)
        hooks/          Custom hooks (useApiKey, useSearch, useAdminConfig)
        styles/         Plain CSS with CSS variables
        api.ts          Typed API client
        types.ts        Shared TypeScript interfaces
  docs/                 Design documents, specs, briefs, spike results
  data/                 Sample products, catalog vocabulary, evaluation test set
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 19, Vite 7, TypeScript 5.9 |
| **Backend** | Express 5, TypeScript 5.9, Node.js 20+ |
| **Database** | MongoDB Atlas (read-only, text index) |
| **AI** | OpenAI GPT-4o (vision + JSON mode) |
| **Package Manager** | pnpm (workspace monorepo) |

---

## Getting Started

### Prerequisites

- **Node.js** >= 20
- **pnpm** >= 9 ([install guide](https://pnpm.io/installation))
- **MongoDB Atlas** connection string (read-only catalog with 2,500 furniture products)
- **OpenAI API key** with GPT-4o access (entered at runtime in the UI, never stored on disk)

### Environment Variables

Create `packages/server/.env` by copying the example file:

```bash
cp packages/server/.env.example packages/server/.env
```

| Variable | Description | Default |
|----------|-------------|---------|
| `MONGODB_URI` | MongoDB Atlas connection string | (required) |
| `PORT` | Server port | `3000` |

The OpenAI API key is **not** an environment variable -- it is entered through the UI at runtime and stored in-memory only.

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd furniture-image-search

# Install all dependencies (both packages)
pnpm install
```

### Running

```bash
# Start both server and client in parallel
pnpm dev
```

This starts:
- **Server** at `http://localhost:3000` (Express API)
- **Client** at `http://localhost:5173` (Vite dev server)

The Vite dev server proxies all `/api` requests to the Express server, so you only need to open `http://localhost:5173` in your browser.

### First Use

1. Open `http://localhost:5173`
2. Enter your OpenAI API key (select "OpenAI" as the provider)
3. Upload a furniture image (JPEG, PNG, or WebP, max 5 MB)
4. Optionally type a text prompt to refine the search
5. View ranked results with match explanations

---

## Features

### Search Tab
- Drag-and-drop or file picker image upload with preview
- Optional text prompt for refinement (object selection, attribute overrides)
- Ranked product cards with score bars, match reasons, and category breadcrumbs
- AI analysis transparency (shows what the AI detected: category, type, style, material, color, confidence)
- Pipeline metadata (candidates evaluated, search layers used, timing)
- Thumbs up/down feedback on individual results

### Admin Tab
- Tune all retrieval and ranking parameters at runtime (text search weight, category/type boosts, max results, score threshold)
- Toggle AI re-ranking on/off with configurable candidate count
- View AI provider status and model configuration
- Save and load named parameter presets for quick A/B testing

### Evaluate Tab
- Side-by-side comparison of two parameter configurations on the same image
- Summary statistics (shared results, unique results, score deltas)
- Uses saved admin presets for configuration selection

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/config/api-key` | Set the AI provider API key |
| `GET` | `/api/config/api-key` | Check API key status |
| `DELETE` | `/api/config/api-key` | Clear the API key |
| `POST` | `/api/search` | Upload image + optional prompt, get ranked results |
| `GET` | `/api/config` | Get current search/ranking configuration |
| `PUT` | `/api/config` | Update configuration parameters |
| `POST` | `/api/feedback` | Submit relevance feedback (thumbs up/down) |
| `GET` | `/api/feedback` | Get all feedback entries |
| `DELETE` | `/api/feedback` | Clear all feedback |
| `GET` | `/api/evaluation/test-set` | Get the evaluation test set definition |
| `POST` | `/api/evaluation/run` | Run evaluation on an image with expected values |
| `GET` | `/api/health` | Health check |

---

## Evaluation Strategy

The system includes a lightweight evaluation framework documented in detail at [`docs/EVALUATION.md`](docs/EVALUATION.md). Key metrics:

- **Precision@k**: What fraction of top-k results are relevant
- **nDCG**: How well the ranking places relevant results higher
- **Category/Type Accuracy**: How often the AI correctly classifies the furniture

A curated test set of 10 cases spanning 8 categories and 3 difficulty levels is available at [`data/evaluation-test-set.json`](data/evaluation-test-set.json).

---

## Future Improvements

If this were a production system, here is what I would build next, in priority order:

1. **Automated tests (unit + integration)** -- The codebase has zero tests. Add unit tests for the ranking service (pure logic, easy to test), integration tests for the search pipeline, and component tests for the React UI. Use Vitest for both packages.

2. **Vector embeddings for semantic search** -- The biggest retrieval quality improvement. Generate embeddings for product descriptions using a model like `text-embedding-3-small`, store them in a vector index, and use cosine similarity for retrieval. This would eliminate the vocabulary mismatch problem entirely and enable true semantic matching.

3. **Image-to-image similarity** -- Instead of going through text as an intermediary, compute CLIP embeddings for product images and the uploaded image, then rank by visual similarity. Requires product images in the catalog (not currently available).

4. **Multi-provider support** -- The `ImageAnalyzer` interface already abstracts the AI provider. Add Anthropic Claude and Google Gemini implementations to let users choose their preferred provider. Compare quality and cost across providers.

5. **Persistent storage** -- Move feedback, evaluation results, and configuration to a database (or at minimum a local JSON file). Current in-memory storage means all data is lost on server restart.

6. **Search result caching** -- Cache AI analysis results by image hash to avoid redundant API calls for identical images. Cache MongoDB query results with a short TTL for repeated searches.

7. **Observability and logging** -- Add structured logging (pino or winston), request tracing, and metrics collection. Track search latency percentiles, AI provider error rates, and result quality metrics over time.

8. **Dimension-based filtering** -- The `dimensionSimilarityWeight` config field exists but is not yet wired into the ranking logic. Use the AI's size estimate to boost products with similar dimensions.

9. **Image preprocessing** -- Resize and compress uploaded images before sending to the AI. The current approach sends the raw file (up to 5 MB) using `detail: 'low'` mode, but preprocessing would reduce latency and cost further.

10. **Production deployment** -- Dockerize both packages, add health checks, configure CORS for production origins, add rate limiting, and set up CI/CD with the evaluation test set as a quality gate.

---

## Documentation

- [`docs/EPIC.md`](docs/EPIC.md) -- Full epic breakdown with 6 epics and 27 stories
- [`docs/SPIKE-001-retrieval-ranking.md`](docs/SPIKE-001-retrieval-ranking.md) -- Retrieval and ranking architecture spike
- [`docs/EVALUATION.md`](docs/EVALUATION.md) -- Evaluation strategy and metrics
- [`CHANGELOG.md`](CHANGELOG.md) -- Development history with decisions and AI agent prompts
