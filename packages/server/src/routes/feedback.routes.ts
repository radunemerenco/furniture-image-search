import { Router, type IRouter } from 'express';
import type { FeedbackEntry, FeedbackRelevance } from '../types.js';

const router: IRouter = Router();

// In-memory feedback store
let feedbackStore: FeedbackEntry[] = [];

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// POST /api/feedback
router.post('/', (req, res) => {
  const { productId, searchSessionId, relevance, resultRank, resultScore } = req.body;

  // Validate required fields
  const errors: string[] = [];

  if (typeof productId !== 'string' || productId.trim().length === 0) {
    errors.push('productId must be a non-empty string.');
  }

  if (typeof searchSessionId !== 'string' || searchSessionId.trim().length === 0) {
    errors.push('searchSessionId must be a non-empty string.');
  }

  if (relevance !== 'positive' && relevance !== 'negative') {
    errors.push('relevance must be "positive" or "negative".');
  }

  if (typeof resultRank !== 'number' || !Number.isInteger(resultRank) || resultRank < 1) {
    errors.push('resultRank must be a positive integer.');
  }

  if (typeof resultScore !== 'number' || resultScore < 0 || resultScore > 100) {
    errors.push('resultScore must be a number between 0 and 100.');
  }

  if (errors.length > 0) {
    res.status(400).json({
      error: {
        code: 'INVALID_FEEDBACK',
        message: errors.join(' '),
        details: errors,
      },
    });
    return;
  }

  const entry: FeedbackEntry = {
    id: generateId(),
    productId: (productId as string).trim(),
    searchSessionId: (searchSessionId as string).trim(),
    relevance: relevance as FeedbackRelevance,
    resultRank: resultRank as number,
    resultScore: resultScore as number,
    timestamp: new Date().toISOString(),
  };

  feedbackStore.push(entry);
  res.status(201).json(entry);
});

// GET /api/feedback
router.get('/', (_req, res) => {
  res.json({
    feedback: feedbackStore,
    count: feedbackStore.length,
  });
});

// DELETE /api/feedback
router.delete('/', (_req, res) => {
  const cleared = feedbackStore.length;
  feedbackStore = [];
  res.json({ cleared });
});

export default router;
