import { Router, type IRouter } from 'express';
import config, { SUPPORTED_MODELS } from '../config.js';
import { getApiKey } from '../services/api-key.service.js';

const router: IRouter = Router();

/** Fields exposed to the admin API (excludes upload constraints). */
const ADMIN_FIELDS = [
  'maxCandidates',
  'maxResults',
  'minLayerResults',
  'categoryBoost',
  'typeBoost',
  'textSearchWeight',
  'dimensionSimilarityWeight',
  'minScoreThreshold',
  'reRankingEnabled',
  'reRankingCandidates',
  'aiTimeout',
  'model',
] as const;

type AdminField = typeof ADMIN_FIELDS[number];

/** Builds the admin-visible config response. */
function buildConfigResponse(): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of ADMIN_FIELDS) {
    result[field] = config[field];
  }

  // Include read-only API key status
  const keyInfo = getApiKey();
  result.apiKeyStatus = keyInfo
    ? { provider: keyInfo.provider, isSet: true }
    : { provider: '', isSet: false };

  // Include supported models list (read-only)
  result.supportedModels = SUPPORTED_MODELS.map((m) => ({ id: m.id, label: m.label }));

  return result;
}

// GET /api/config
router.get('/', (_req, res) => {
  res.json(buildConfigResponse());
});

// PUT /api/config
router.put('/', (req, res) => {
  const body = req.body;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({
      error: {
        code: 'INVALID_REQUEST',
        message: 'Request body must be a JSON object.',
      },
    });
    return;
  }

  const errors: string[] = [];
  const updates: Partial<Record<AdminField, unknown>> = {};

  // Extract and validate each known field
  for (const field of ADMIN_FIELDS) {
    if (!(field in body)) continue;

    const value = body[field];

    switch (field) {
      case 'maxCandidates':
      case 'maxResults':
      case 'minLayerResults':
      case 'reRankingCandidates': {
        if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
          errors.push(`${field} must be a positive integer.`);
        } else if (field === 'maxResults' && value > 50) {
          errors.push('maxResults must be <= 50.');
        } else {
          updates[field] = value;
        }
        break;
      }

      case 'categoryBoost':
      case 'typeBoost': {
        if (typeof value !== 'number' || value < 1.0) {
          errors.push(`${field} must be a number >= 1.0.`);
        } else {
          updates[field] = value;
        }
        break;
      }

      case 'textSearchWeight':
      case 'dimensionSimilarityWeight': {
        if (typeof value !== 'number' || value < 0) {
          errors.push(`${field} must be a non-negative number.`);
        } else {
          updates[field] = value;
        }
        break;
      }

      case 'minScoreThreshold': {
        if (typeof value !== 'number' || value < 0 || value > 100) {
          errors.push('minScoreThreshold must be a number between 0 and 100.');
        } else {
          updates[field] = value;
        }
        break;
      }

      case 'reRankingEnabled': {
        if (typeof value !== 'boolean') {
          errors.push('reRankingEnabled must be a boolean.');
        } else {
          updates[field] = value;
        }
        break;
      }

      case 'aiTimeout': {
        if (typeof value !== 'number' || !Number.isInteger(value) || value < 1000) {
          errors.push('aiTimeout must be an integer >= 1000 (milliseconds).');
        } else {
          updates[field] = value;
        }
        break;
      }

      case 'model': {
        const validIds = SUPPORTED_MODELS.map((m) => m.id);
        if (typeof value !== 'string' || !validIds.includes(value.trim())) {
          errors.push(`model must be one of: ${validIds.join(', ')}.`);
        } else {
          updates[field] = value.trim();
        }
        break;
      }
    }
  }

  // Cross-field validation: maxCandidates >= maxResults
  const effectiveMaxCandidates = (updates.maxCandidates as number | undefined) ?? config.maxCandidates;
  const effectiveMaxResults = (updates.maxResults as number | undefined) ?? config.maxResults;
  if (effectiveMaxCandidates < effectiveMaxResults) {
    errors.push('maxCandidates must be >= maxResults.');
  }

  if (errors.length > 0) {
    res.status(400).json({
      error: {
        code: 'INVALID_CONFIG',
        message: errors.join(' '),
        details: errors,
      },
    });
    return;
  }

  // Apply updates to the live config
  for (const [key, value] of Object.entries(updates)) {
    Object.assign(config, { [key]: value });
  }

  res.json(buildConfigResponse());
});

export default router;
