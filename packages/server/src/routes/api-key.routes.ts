import { Router, type IRouter } from 'express';
import { setApiKey, getApiKey, clearApiKey } from '../services/api-key.service.js';
import type { ApiKeyStatus, SupportedProvider } from '../types.js';

const SUPPORTED_PROVIDERS: SupportedProvider[] = ['openai'];

const router: IRouter = Router();

// POST /api/config/api-key
router.post('/', (req, res) => {
  const { provider, apiKey } = req.body;

  if (!provider || typeof provider !== 'string' || !SUPPORTED_PROVIDERS.includes(provider as SupportedProvider)) {
    res.status(400).json({
      error: {
        code: 'INVALID_REQUEST',
        message: `Invalid or missing "provider". Supported: ${SUPPORTED_PROVIDERS.join(', ')}`,
      },
    });
    return;
  }

  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    res.status(400).json({
      error: {
        code: 'INVALID_REQUEST',
        message: 'Missing or empty "apiKey" field.',
      },
    });
    return;
  }

  setApiKey(provider as SupportedProvider, apiKey.trim());
  res.json({ provider, isSet: true });
});

// GET /api/config/api-key
router.get('/', (_req, res) => {
  const key = getApiKey();
  const status: ApiKeyStatus = key
    ? { provider: key.provider, isSet: true }
    : { provider: '', isSet: false };
  res.json(status);
});

// DELETE /api/config/api-key
router.delete('/', (_req, res) => {
  clearApiKey();
  res.json({ provider: '', isSet: false });
});

export default router;
