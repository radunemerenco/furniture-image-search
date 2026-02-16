import { Router, type IRouter } from 'express';
import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parseImage, requireImage } from '../middleware/validate-image.js';
import { getApiKey } from '../services/api-key.service.js';
import { analyzeImage, flagUnknownValues } from '../services/image-analysis.service.js';
import { searchCatalog } from '../services/catalog-search.service.js';
import { rankResults } from '../services/ranking.service.js';
import { AppError } from '../errors.js';
import type { TestCase, EvaluationReport, ImageMimeType } from '../types.js';

const router: IRouter = Router();

const currentDir = dirname(fileURLToPath(import.meta.url));
const TEST_SET_PATH = join(currentDir, '..', '..', '..', '..', 'data', 'evaluation-test-set.json');

// GET /api/evaluation/test-set
router.get('/test-set', async (_req, res) => {
  try {
    const raw = await readFile(TEST_SET_PATH, 'utf-8');
    const data = JSON.parse(raw) as { testCases: TestCase[] };
    res.json(data);
  } catch {
    res.status(500).json({
      error: {
        code: 'TEST_SET_UNAVAILABLE',
        message: 'Could not load evaluation test set.',
      },
    });
  }
});

// POST /api/evaluation/run
router.post(
  '/run',
  parseImage,
  requireImage,
  async (req, res) => {
    const startTime = Date.now();

    // 1. Check API key
    const keyInfo = getApiKey();
    if (!keyInfo) {
      throw new AppError('NO_API_KEY', 'No API key configured. Please set your API key first.');
    }

    // 2. Extract expected values from form data
    const expectedCategory = typeof req.body.expectedCategory === 'string'
      ? req.body.expectedCategory.trim()
      : '';
    const expectedType = typeof req.body.expectedType === 'string'
      ? req.body.expectedType.trim()
      : '';
    const expectedKeywordsRaw = typeof req.body.expectedKeywords === 'string'
      ? req.body.expectedKeywords.trim()
      : '';
    const expectedKeywords = expectedKeywordsRaw
      ? expectedKeywordsRaw.split(',').map((k: string) => k.trim()).filter(Boolean)
      : [];

    // 3. Run the search pipeline
    const file = req.file!;
    const mimeType = file.mimetype as ImageMimeType;

    const analysis = await analyzeImage(file.buffer, mimeType, keyInfo.provider, keyInfo.apiKey);
    flagUnknownValues(analysis);

    const { candidates, layersUsed } = await searchCatalog(analysis);
    const results = rankResults(candidates, analysis);

    const searchTime = Date.now() - startTime;
    const searchSessionId = Date.now().toString(36) + Math.random().toString(36).slice(2);

    // 4. Compute evaluation metrics
    const categoryMatch = expectedCategory.length > 0
      && analysis.category.toLowerCase() === expectedCategory.toLowerCase();
    const typeMatch = expectedType.length > 0
      && analysis.type.toLowerCase() === expectedType.toLowerCase();

    // Count results matching expected category/type
    const resultsWithCategoryMatch = results.filter(
      (r) => r.product.category.toLowerCase() === expectedCategory.toLowerCase(),
    ).length;
    const resultsWithTypeMatch = results.filter(
      (r) => r.product.type.toLowerCase() === expectedType.toLowerCase(),
    ).length;

    // Check keyword hits across result titles and descriptions
    const keywordHits: Record<string, boolean> = {};
    for (const keyword of expectedKeywords) {
      const lower = keyword.toLowerCase();
      keywordHits[keyword] = results.some(
        (r) =>
          r.product.title.toLowerCase().includes(lower) ||
          r.product.description.toLowerCase().includes(lower),
      );
    }

    // Precision@5: fraction of top-5 results that match the expected category
    const top5 = results.slice(0, 5);
    const relevantInTop5 = top5.filter(
      (r) => expectedCategory.length > 0
        && r.product.category.toLowerCase() === expectedCategory.toLowerCase(),
    ).length;
    const precision5 = top5.length > 0 ? relevantInTop5 / Math.min(top5.length, 5) : 0;

    // 5. Build report
    const report: EvaluationReport = {
      expectedCategory,
      expectedType,
      expectedKeywords,
      detectedCategory: analysis.category,
      detectedType: analysis.type,
      categoryMatch,
      typeMatch,
      confidence: analysis.confidence,
      totalResults: results.length,
      resultsWithCategoryMatch,
      resultsWithTypeMatch,
      keywordHits,
      precision5: Math.round(precision5 * 100) / 100,
      results,
      analysis,
      meta: {
        totalCandidates: candidates.length,
        queryLayers: layersUsed,
        searchTime,
        searchSessionId,
      },
    };

    res.json(report);
  },
);

export default router;
