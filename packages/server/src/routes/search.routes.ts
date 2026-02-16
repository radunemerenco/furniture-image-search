import { Router, type IRouter } from 'express';
import { parseImage, requireImage } from '../middleware/validate-image.js';
import { getApiKey } from '../services/api-key.service.js';
import { analyzeImage, flagUnknownValues } from '../services/image-analysis.service.js';
import { searchCatalog } from '../services/catalog-search.service.js';
import { rankResults } from '../services/ranking.service.js';
import { AppError } from '../errors.js';
import config from '../config.js';
import type { SearchConfig } from '../config.js';
import type { SearchResponse, ImageMimeType } from '../types.js';

const router: IRouter = Router();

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

    // 2. Extract image data and optional prompt
    const file = req.file!;  // Guaranteed by requireImage middleware
    const mimeType = file.mimetype as ImageMimeType;
    const userPrompt = typeof req.body.prompt === 'string' ? req.body.prompt.trim() : undefined;

    // 2b. Apply per-request config overrides (used by Evaluate tab comparisons)
    let savedConfig: Partial<SearchConfig> | null = null;
    if (typeof req.body.config === 'string') {
      try {
        const overrides = JSON.parse(req.body.config) as Partial<SearchConfig>;
        savedConfig = {};
        for (const key of Object.keys(overrides) as Array<keyof SearchConfig>) {
          if (key in config) {
            Object.assign(savedConfig, { [key]: config[key] });
            Object.assign(config, { [key]: overrides[key] });
          }
        }
      } catch {
        // Invalid JSON -- ignore overrides
      }
    }

    try {
      // 3. Analyze image with AI (incorporating user prompt if provided)
      const analysis = await analyzeImage(file.buffer, mimeType, keyInfo.provider, keyInfo.apiKey, userPrompt || undefined);

      // Flag any non-vocabulary values (logged server-side, does not block pipeline)
      flagUnknownValues(analysis);

      // 4. Search catalog
      const { candidates, layersUsed } = await searchCatalog(analysis);

      // 5. Rank results
      const results = rankResults(candidates, analysis);

      // 6. Build response
      const searchTime = Date.now() - startTime;
      const searchSessionId = Date.now().toString(36) + Math.random().toString(36).slice(2);

      const response: SearchResponse = {
        results,
        analysis,
        meta: {
          totalCandidates: candidates.length,
          queryLayers: layersUsed,
          searchTime,
          searchSessionId,
        },
      };

      res.json(response);
    } finally {
      // Restore original config values
      if (savedConfig) {
        Object.assign(config, savedConfig);
      }
    }
  },
);

export default router;
