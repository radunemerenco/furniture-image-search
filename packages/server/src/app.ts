import express from 'express';
import cors from 'cors';
import apiKeyRoutes from './routes/api-key.routes.js';
import configRoutes from './routes/config.routes.js';
import searchRoutes from './routes/search.routes.js';
import feedbackRoutes from './routes/feedback.routes.js';
import evaluationRoutes from './routes/evaluation.routes.js';
import { errorHandler } from './middleware/error-handler.js';

export function createApp(): express.Express {
  const app = express();

  // Global middleware
  app.use(cors());
  app.use(express.json());

  // Routes (api-key registered before config so /api/config/api-key matches first)
  app.use('/api/config/api-key', apiKeyRoutes);
  app.use('/api/config', configRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/feedback', feedbackRoutes);
  app.use('/api/evaluation', evaluationRoutes);

  // Health check (useful for deployment verification)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Global error handler (MUST be registered last)
  app.use(errorHandler);

  return app;
}
