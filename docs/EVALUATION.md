# Evaluation Strategy

How we measure and improve the quality of image-based product search.

---

## 1. Why Evaluation Matters

An image-based search system is only as good as its ability to return **relevant** products for a given furniture image. Without systematic evaluation, improvements are guesswork -- we cannot tell whether a config change actually helps, or whether one AI prompt strategy outperforms another.

For this system specifically, evaluation is challenging because:
- There is no single "correct" answer -- multiple products can be legitimately relevant
- Relevance is subjective (a user searching for "something like this chair" may accept different materials or styles)
- The pipeline has multiple failure points (image analysis, query construction, text search, ranking)

The goal is to establish metrics and processes that let us **quantify quality** and **detect regressions**.

---

## 2. Key Metrics

### 2.1 Precision@k

**What it measures:** Of the top k results returned, what fraction is relevant?

**Formula:**
```
Precision@k = (number of relevant results in top k) / k
```

**Why it matters:** Users typically scan only the first few results. If the top 5 results contain 3 relevant products, Precision@5 = 0.6 (60%). For a furniture search where users want to browse similar items, Precision@5 of 0.6 or higher is a reasonable target.

**Example:**
- Search returns 10 results for an image of a modern oak desk
- Top 5 results: [Oak L-Shaped Desk (relevant), Modern Computer Desk (relevant), Standing Desk (relevant), Oak Dining Table (not relevant), Metal Filing Cabinet (not relevant)]
- Precision@5 = 3/5 = 0.60

**How to compute:** Requires human judgment (or a ground truth set) to label each result as relevant/not-relevant.

### 2.2 nDCG (Normalized Discounted Cumulative Gain)

**What it measures:** How well the ranking places more relevant results higher in the list, with a logarithmic discount for lower positions.

**Why it matters:** Unlike Precision@k, nDCG accounts for **ranking quality** -- a highly relevant result at position 1 is worth more than the same result at position 10.

**Relevance grades:**
| Grade | Meaning | Example |
|-------|---------|---------|
| 3 | Exact match | Same category, type, and visual similarity |
| 2 | Strong match | Same category, similar type or style |
| 1 | Partial match | Same category but different type, or different category but visually similar |
| 0 | Not relevant | Wrong category, no visual similarity |

**Formula:**
```
DCG@k = sum(i=1 to k) of: relevance(i) / log2(i + 1)

Ideal DCG@k = DCG of the perfect ranking (sort all results by relevance desc)

nDCG@k = DCG@k / Ideal DCG@k
```

**Example calculation:**

Suppose we search for an image of a modern oak desk and get these results with grades:

| Position | Product | Relevance Grade |
|----------|---------|-----------------|
| 1 | Modern Oak L-Shaped Desk | 3 |
| 2 | Contemporary Oak Computer Desk | 2 |
| 3 | Metal Filing Cabinet | 0 |
| 4 | Rustic Pine Writing Desk | 1 |
| 5 | Industrial Oak Dining Table | 1 |

```
DCG@5 = 3/log2(2) + 2/log2(3) + 0/log2(4) + 1/log2(5) + 1/log2(6)
      = 3/1.0 + 2/1.585 + 0/2.0 + 1/2.322 + 1/2.585
      = 3.0 + 1.262 + 0 + 0.431 + 0.387
      = 5.080

Ideal ranking: [3, 2, 1, 1, 0]
IDCG@5 = 3/1.0 + 2/1.585 + 1/2.0 + 1/2.322 + 0/2.585
       = 3.0 + 1.262 + 0.5 + 0.431 + 0
       = 5.193

nDCG@5 = 5.080 / 5.193 = 0.978
```

An nDCG@5 of 0.978 is excellent -- the ranking is nearly ideal.

### 2.3 Category Accuracy

**What it measures:** How often the AI correctly identifies the furniture category from the image.

**Formula:**
```
Category Accuracy = (searches where detected category matches ground truth) / (total searches)
```

**Why it matters:** Category is the single most important extraction. If the AI sees a sofa and classifies it as "Chairs", all downstream search results will be wrong. This metric isolates the AI analysis quality from the text search quality.

**Target:** 85%+ for clear, well-lit single-furniture images. Lower for difficult cases (unusual angles, multiple items, non-standard furniture).

### 2.4 Type Accuracy

**What it measures:** How often the AI correctly identifies the specific furniture type (e.g., "L-Shaped Desk" vs just "Desks").

**Formula:**
```
Type Accuracy = (searches where detected type matches ground truth) / (total searches)
```

**Why it matters:** Type is more granular than category (62 types across 15 categories). Getting the type right narrows the search significantly. However, type is harder to detect from images alone (e.g., distinguishing a "Storage Bed" from a "Platform Bed" may require seeing under the mattress).

**Target:** 60%+ for clear images. Type accuracy will naturally be lower than category accuracy.

---

## 3. Building a Ground Truth Evaluation Set

### Sourcing Images

A good evaluation set needs:
1. **Diversity:** Cover all 15 categories, ideally at least 1 image per category
2. **Difficulty range:** Mix of easy (single item, good lighting, standard angle) and hard (multiple items, unusual angles, partial views)
3. **Realistic conditions:** Photos that resemble what real users would upload (phone photos, not studio shots)

**Practical approach for this project:**
- Source 8-10 public domain furniture images from Unsplash, Pexels, or similar
- Label each with: expected category, expected type, expected keywords
- Include 1-2 intentionally difficult cases

### Labeling Strategy

Each image gets a ground truth label:
```json
{
  "id": "test-001",
  "description": "A modern oak desk in a home office",
  "expectedCategory": "Desks",
  "expectedType": "Computer Desk",
  "expectedKeywords": ["modern", "oak", "desk"],
  "difficulty": "easy"
}
```

For relevance judgments on search results, use the 4-point scale from section 2.2 (grades 0-3).

### Minimum Set Size

- For basic sanity checking: **8-10 images** (current test set)
- For statistical confidence: **50+ images** (would require a dedicated labeling effort)
- For production: **200+ images** with multiple human annotators for inter-rater reliability

---

## 4. Automated Evaluation Pipeline

### How It Works

1. Load the test set definition (`data/evaluation-test-set.json`)
2. For each test case:
   a. Feed the image through `POST /api/search`
   b. Compare the AI analysis output to expected category/type
   c. Check if expected keywords appear in the returned results
   d. Compute Precision@5 (using category/type match as a relevance proxy)
3. Aggregate metrics across all test cases
4. Report results

### Using the API

The system exposes `POST /api/evaluation/run` which:
- Accepts an image file plus expected values
- Runs the full search pipeline
- Returns a structured report comparing actual vs. expected

### Relevance Proxy

Since we do not have human relevance judgments for every product in the catalog, we use a proxy:
- A result is "relevant" if its category matches the expected category
- A result is "highly relevant" if both category and type match
- This is an approximation -- a human evaluator might disagree in edge cases

### Report Format

```
Test Case: test-001 (Modern oak desk)
  Category: MATCH (expected: Desks, detected: Desks)
  Type: MATCH (expected: Computer Desk, detected: Computer Desk)
  Confidence: 0.85
  Keyword hits: modern (yes), oak (yes), desk (yes)
  Precision@5: 0.80 (4 of 5 results in correct category)
  Results: [Oak L-Shaped Desk (100), Modern Computer Desk (87), ...]
```

---

## 5. Measurement at Scale

### Statistical Significance

With a small test set (8-10 images), metric differences between configs may be due to chance. For example, if Config A gets Precision@5 = 0.7 and Config B gets 0.75, that 5% difference over 10 queries is not statistically significant.

**To achieve significance:**
- Use at least 50 test images for a paired comparison
- Apply a paired t-test or Wilcoxon signed-rank test on per-query metrics
- Target p < 0.05 for significance

### Confidence Intervals

Report metrics with 95% confidence intervals:
```
Precision@5 = 0.72 +/- 0.08 (95% CI: [0.64, 0.80])
```

Bootstrap the confidence interval by resampling the test set with replacement 1000 times.

### A/B Testing Methodology

For production-grade A/B testing:
1. **Interleaving:** Show results from both configs mixed together, track which results users click/rate
2. **Side-by-side:** Show results from both configs separately (implemented in E-3), collect preference votes
3. **Sequential:** Run config A for a week, config B for a week, compare engagement metrics

For this demo, the side-by-side comparison mode (Story E-3) provides a lightweight A/B testing mechanism using saved admin presets.

---

## 6. Current System Limitations

| Limitation | Impact on Evaluation | Mitigation |
|------------|---------------------|------------|
| **Text-only retrieval** | Products without relevant terms in title/description will never surface, regardless of visual similarity | Acknowledged. Precision is bounded by catalog text quality. |
| **No vector search** | Cannot do true visual similarity matching. Results depend entirely on AI text extraction quality. | The AI prompt constrains extraction to catalog vocabulary, which helps. |
| **AI variability** | Same image may produce slightly different analysis across runs (temperature, model updates) | Run each test case 3 times and take the majority result. Set temperature to 0 if supported. |
| **In-memory state** | Feedback and eval results are lost on server restart | Acceptable for demo. Production would use a database. |
| **No user context** | Cannot evaluate personalization or repeat-user scenarios | Out of scope for this project. |
| **Small catalog** | 2,500 products may have gaps -- some valid furniture types may have no matches | Evaluate against actual catalog contents, not theoretical completeness. |

---

## 7. The Evaluation Test Set

See `data/evaluation-test-set.json` for the curated test cases.

### What is in the test set

The test set contains 8-10 cases covering:
- **5+ categories** from the 15 available (Desks, Chairs, Sofas, Tables, Beds, Lighting, etc.)
- **Easy cases:** Single furniture item, clear view, standard angle
- **Medium cases:** Furniture in a room context, multiple items visible
- **Hard cases:** Unusual angle, ambiguous furniture type, non-standard styling

### Why these cases

Each case was chosen to test a specific aspect of the system:
1. Can the AI correctly identify common furniture categories?
2. Can it distinguish between similar types (e.g., "Computer Desk" vs "Writing Desk")?
3. Does it handle room scenes where the target furniture is not the only object?
4. What happens with unusual or ambiguous items?

### How to interpret results

- **Category accuracy > 80%** on easy cases = AI analysis is working well
- **Type accuracy > 50%** on easy cases = Good type-level extraction
- **Precision@5 > 0.6** = Search pipeline returns mostly relevant results
- Any metric drop on hard cases is expected and informative

---

## 8. Next Steps

If this were a production system, the following investments would improve evaluation quality (in priority order):

1. **Expand test set to 50+ images** -- Enables statistical significance testing
2. **Add human relevance judgments** -- Have 2-3 people rate top-10 results for each test image (0-3 scale), compute inter-rater agreement (Cohen's kappa)
3. **Automate evaluation in CI** -- Run the test set on every code change, fail the build if Precision@5 drops below threshold
4. **Add click-through tracking** -- In production, log which results users actually click as an implicit relevance signal
5. **Implement nDCG computation** -- Requires per-result relevance grades; start with the category-match proxy, graduate to human judgments
6. **Track metrics over time** -- Dashboard showing Precision@5, category accuracy, nDCG trending over deployments
7. **A/B testing framework** -- Proper interleaving experiments with statistical significance testing
8. **Error analysis** -- Categorize failures (AI misclassification, text search miss, ranking error) to direct improvement effort
