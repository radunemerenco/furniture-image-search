# SPIKE-001: Retrieval & Ranking Architecture

**Status:** In Progress
**Date:** 2026-02-16
**Stories:** S-1, S-2, S-3, S-4

---

## Problem Statement

We have:
- A **read-only** MongoDB catalog with 2,500 furniture products
- A **text index** on `title` (weight 2) and `description` (weight 1)
- No vector embeddings, no vector index, no ability to modify the database
- A user who uploads an **image** of a furniture item

We need to bridge the gap between **visual understanding** (what the AI sees in the image) and **text-based retrieval** (what MongoDB can search).

---

## The Pipeline

```
Image Upload
    │
    ▼
┌─────────────────────────┐
│  Stage 1: Image Analysis │  ← Frontier AI model (vision)
│  Extract structured      │
│  attributes from image   │
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│  Stage 2: Query Building │  ← Transform attributes into MongoDB queries
│  Build $text + filters   │
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│  Stage 3: Retrieval      │  ← MongoDB $text search + field filters
│  Get candidate set       │
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│  Stage 4: Ranking        │  ← Score, re-rank, return top results
│  (Optional AI re-rank)   │
└─────────────────────────┘
```

---

## Stage 1: Image Analysis — What to Extract

The AI model needs to extract structured attributes that map to the catalog's vocabulary. Based on catalog analysis:

### Target Schema

```typescript
interface ImageAnalysis {
  // Maps directly to catalog fields
  category: string;       // One of the 15 known categories
  type: string;           // One of the 62 known types (best guess)

  // Maps to title/description vocabulary
  style: string;          // e.g., "Modern", "Rustic", "Scandinavian"
  material: string;       // e.g., "oak", "velvet", "metal"
  color: string;          // e.g., "Black", "Beige", "Navy"

  // For dimension-based filtering
  sizeEstimate: 'small' | 'medium' | 'large';

  // Free-form keywords for $text search
  searchKeywords: string[];
}
```

### Key Insight
The catalog vocabulary is **constrained and known** — we can provide the valid categories, types, styles, materials, and colors directly in the prompt. This turns a vague "describe this image" task into a structured extraction task with a known vocabulary, which frontier models excel at.

### Prompt Strategy Options

**Option A: Single-pass structured extraction**
Send the image + the full vocabulary (categories, types, styles, materials, colors) and ask for a structured JSON response.

**Option B: Two-pass (describe → classify)**
First ask the model to freely describe the furniture. Then in a second call, map that description to the catalog vocabulary.

**Recommendation:** Option A. Single pass is cheaper, faster, and less error-prone. The vocabulary is small enough to fit in one prompt. Two passes only make sense if single-pass accuracy is poor.

---

## Stage 2: Query Building

### Strategy: Multi-Query with Fallback

The core challenge: MongoDB `$text` search is keyword-based and uses OR logic by default. We need to construct queries that are **specific enough to be relevant** but **broad enough to return results**.

```
Approach: Layered queries with decreasing specificity

Layer 1 (Tight): $text search + category filter + type filter
  → If enough results → use these

Layer 2 (Medium): $text search + category filter only
  → If enough results → use these

Layer 3 (Broad): $text search only
  → Fallback, always returns something
```

### Query Composition from Image Analysis

```typescript
// Build $text search string from extracted attributes
function buildSearchText(analysis: ImageAnalysis): string {
  // Combine the most discriminating attributes
  // Title has weight 2 in the index, so keywords that match titles score higher
  return [
    analysis.style,        // "Scandinavian"
    analysis.material,     // "oak"
    analysis.type,         // "armchair"
    analysis.color,        // "beige"
    ...analysis.searchKeywords
  ].filter(Boolean).join(' ');
}
```

### Alternative: Phrase-based search
MongoDB $text supports exact phrases with quotes. We could try:
- `"scandinavian oak"` armchair — forces "scandinavian" and "oak" to co-occur
- Risk: overly restrictive, may return zero results

**To test in spike**: Which approach gets better results — loose keyword OR, strategic phrase quoting, or the layered fallback?

---

## Stage 3: Retrieval

### MongoDB $text Search Mechanics

The existing index:
- **title** → weight 2 (matches in title score 2x)
- **description** → weight 1

MongoDB text search scoring (`textScore`):
- Based on term frequency, inverse document frequency
- OR logic by default (any matching term counts)
- Phrase matching with quotes for exact sequences
- Negation with `-` prefix

### Combining $text with Field Filters

```javascript
// Example: tight query
db.products.find(
  {
    $text: { $search: "scandinavian oak armchair beige" },
    category: "Chairs",
    type: "Armchair"
  },
  { score: { $meta: "textScore" } }
).sort({ score: { $meta: "textScore" } }).limit(20);
```

### Open Question: Field Filters vs. Pure Text Search
- If the AI correctly identifies category = "Chairs", filtering by category gives highly relevant results
- If the AI misidentifies (e.g., calls an ottoman a "Pouf" but types it as "Stool"), filtering kills recall
- **Trade-off**: Precision vs. recall. The layered approach handles this by falling back.

---

## Stage 4: Ranking

### Option A: textScore Only
Use MongoDB's built-in textScore as the sole ranking signal. Simple, fast, no extra API calls.

**Pros:** Zero latency overhead, deterministic, free.
**Cons:** textScore only considers keyword matching, not semantic relevance. "Modern metal desk" and "Modern metal filing cabinet" might score similarly.

### Option B: textScore + Heuristic Boosts
Apply post-retrieval score adjustments:

```typescript
function computeScore(product: Product, analysis: ImageAnalysis, textScore: number): number {
  let score = textScore;

  // Boost exact category match
  if (product.category === analysis.category) score *= 1.5;

  // Boost exact type match
  if (product.type === analysis.type) score *= 1.3;

  // Boost dimension similarity (if size estimate available)
  score *= dimensionSimilarity(product, analysis.sizeEstimate);

  return score;
}
```

**Pros:** Cheap, fast, leverages structured data.
**Cons:** Weights are hand-tuned (but this is what the admin panel is for).

### Option C: AI Re-ranking
Send the top-N candidates (titles + descriptions) back to the AI along with the original image. Ask it to re-rank by visual similarity.

```
"Given this image of furniture, rank these 20 products by how similar
they are to the item in the image. Return a JSON array of product IDs
ordered by similarity."
```

**Pros:** Semantic understanding, handles nuance.
**Cons:** Extra API call (~1-3s latency), extra cost per search, risk of hallucination in ranking.

### Recommendation
Start with **Option B** (textScore + heuristic boosts) as the default. Make **Option C** (AI re-ranking) a toggle in the admin panel. This way:
- Default path is fast and cheap
- Power users/admins can enable re-ranking when quality matters more than speed
- We can measure the quality delta between the two approaches

---

## Optional User Prompt Integration

When the user provides a text prompt alongside (or after) the image:

### Strategy
1. Parse the user prompt for **intent modifiers**: price constraints ("under $500"), material preferences ("in oak"), style preferences ("more modern"), negations ("not leather")
2. Merge with image analysis: user prompt **overrides** image analysis where they conflict
3. Adjust the query accordingly: add price range filters, swap materials, etc.

### Example Flows
- Image: velvet armchair → User: "something similar but in leather under $500"
  - Override material: leather, add price filter: `{ price: { $lte: 500 } }`
- Image: modern desk → User: "bigger, for a home office"
  - Add dimension bias: prefer wider/deeper desks, add keywords: "executive", "large"

---

## What to Test in the Spike

### Test 1: Image Analysis Quality (S-1)
- Use 5-10 test images of furniture (find online)
- Send to GPT-4o / Claude with the structured extraction prompt
- Measure: Does the model correctly identify category, type, style, material, color?
- Compare: single-pass vs. two-pass prompt strategy

### Test 2: Text Search Effectiveness (S-2)
- Using known product attributes, construct $text queries
- Measure: Does the correct product (or close matches) appear in top 5? Top 10?
- Compare: loose keywords vs. phrases vs. layered approach
- **Run against the real catalog** — use the text search results from catalog analysis

### Test 3: Ranking Quality (S-3)
- Take top-20 results from text search
- Apply heuristic boosting — does ranking improve?
- Apply AI re-ranking — does ranking improve further? At what latency/cost?
- Measure: nDCG@5, precision@5 (manually judged)

### Test 4: Filter Strategy (S-4)
- Test category filter: when the AI is right, does it improve results?
- Test with intentionally wrong categories: how bad is the failure mode?
- Determine: should we always filter by category, or only when confidence is high?

---

## Catalog Data Analysis

### Key Finding: Heavily Templated Data

The catalog is **generated/templated**, not organic. Every product follows the exact same patterns:

- **Title pattern:** `{Style} {Material} {Type}` — e.g., "Modern Oak L-Shaped Desk"
- **Description pattern:** `{Color} {style} {type} made from premium {material}. This {category} piece is {feature_phrase}. Perfect for adding character to your home.`

This is actually **good news for retrieval** — the vocabulary is small, predictable, and the AI prompt can enumerate every valid value. There's no ambiguity in the data.

### Implication for Query Strategy
Since titles follow `{Style} {Material} {Type}` and the text index weights titles 2x, a search query of `"Modern Oak Desk"` will strongly match any desk with "Modern" and "Oak" in the title. The description adds color and feature phrases at lower weight.

### Text Search Test Results

| Query | #1 Result | Score | Category Match? |
|-------|-----------|-------|-----------------|
| "modern oak desk" | Modern Oak L-Shaped Desk | 5.49 | Yes (Desks) |
| "velvet armchair" | Bohemian Velvet Armchair | 3.73 | Yes (Chairs) |
| "rustic wooden table" | Rustic Walnut Dining Table | 3.87 | Yes (Tables) |
| "black scandinavian bed" | Scandinavian Cherry Storage Bed | 4.41 | Yes (Beds) |
| "chair" | Scandinavian Walnut Accent Chair | 2.09 | Yes (Chairs) |

**Observations:**
- Text search works **very well** when query terms match title vocabulary
- "wooden" doesn't exist in the catalog (it uses specific wood types) — but "rustic table" still finds tables
- "black" is a description color, not in titles — it contributes via description matching but with lower weight
- Category relevance is high in top results even without explicit category filtering

---

## Catalog Vocabulary Reference

### Categories (15)
Beds, Benches, Bookshelves, Cabinets, Chairs, Coffee Tables, Desks, Dressers, Lighting, Nightstands, Ottomans, Sofas, TV Stands, Tables, Wardrobes

### Types (62)
| Category | Types |
|----------|-------|
| Beds | Bunk Bed, Canopy Bed, Daybed, Murphy Bed, Platform Bed, Storage Bed |
| Benches | Dining Bench, Entryway Bench, Garden Bench, Storage Bench |
| Bookshelves | Cube Shelf, Ladder Shelf, Tall Bookshelf, Wide Bookshelf |
| Cabinets | Bar Cabinet, Filing Cabinet, Storage Cabinet, Wall Cabinet |
| Chairs | Accent Chair, Armchair, Dining Chair, Office Chair, Recliner, Rocking Chair |
| Coffee Tables | Lift-Top Coffee Table, Nesting Coffee Table, Ottoman Coffee Table, Round Coffee Table |
| Desks | Computer Desk, Executive Desk, L-Shaped Desk, Standing Desk, Writing Desk |
| Dressers | Double Dresser, Gentleman's Chest, Tall Dresser, Wide Dresser |
| Lighting | Chandelier, Desk Lamp, Floor Lamp, Pendant Light, Table Lamp, Wall Sconce |
| Nightstands | Open Shelf Nightstand, Single Drawer Nightstand, Two Drawer Nightstand |
| Ottomans | Bench Ottoman, Pouf, Storage Ottoman, Tufted Ottoman |
| Sofas | Chesterfield Sofa, Futon, Loveseat, Sectional Sofa, Sleeper Sofa |
| TV Stands | Corner TV Stand, Floating TV Stand, Low Profile TV Stand, Media Console |
| Tables | Console Table, Dining Table, End Table, Extendable Table, Side Table |
| Wardrobes | Armoire, Corner Wardrobe, Open Wardrobe, Sliding Door Wardrobe |

### Styles (12)
Art Deco, Bohemian, Classic, Contemporary, Farmhouse, Industrial, Mid-Century, Minimalist, Modern, Rustic, Scandinavian, Traditional

### Materials (14)
birch, cherry, glass, leather, linen, mahogany, maple, marble, metal, oak, pine, teak, velvet, walnut

### Colors (14)
Beige, Black, Brown, Charcoal, Cream, Espresso, Forest Green, Gray, Ivory, Natural, Navy, Slate, Taupe, White

### Description Feature Phrases (20)
Generic marketing copy — not useful for search discrimination. Examples: "featuring a sleek profile that saves floor space", "with ergonomic proportions for maximum comfort", etc. Evenly distributed (~120-136 each across all products).

---

## Success Criteria

The spike is successful if we can answer:
1. **Which AI provider** gives the best structured extraction from furniture images?
2. **Which query strategy** (loose vs. tight vs. layered) gives the best recall?
3. **Which ranking approach** gives the best precision in top-5 results?
4. **What are the tunable parameters** that belong in the admin panel?

---

## Next Steps After Spike

1. Document findings in `docs/SPIKE-001-results.md`
2. Implement the chosen architecture in the backend (Epic 2)
3. Expose the tunable parameters in the admin panel (Epic 4)
