import type { ErrorRequestHandler } from 'express';
import { AppError, ErrorCode } from '../errors.js';
import type { ErrorResponse } from '../types.js';

/**
 * Sanitizes error messages by redacting anything that looks like an API key.
 * Replaces strings starting with "sk-" or similar patterns with "[REDACTED]".
 */
function sanitizeMessage(message: string): string {
  // Redact strings that look like API keys (e.g., sk-proj-..., sk-ant-...)
  return message.replace(/\bsk-[a-zA-Z0-9_-]{10,}\b/g, '[REDACTED]');
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const sanitizedMessage = sanitizeMessage(err.message);

  // Log full error server-side (including stack trace), with sanitized message
  console.error('[Error]', {
    code: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
    message: sanitizedMessage,
    stack: err.stack,
    details: err instanceof AppError ? err.details : undefined,
  });

  if (err instanceof AppError) {
    const body: ErrorResponse = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined && { details: err.details }),
      },
    };
    res.status(err.httpStatus).json(body);
    return;
  }

  // Multer-specific errors (file too large, etc.)
  if (err.code === 'LIMIT_FILE_SIZE') {
    const body: ErrorResponse = {
      error: {
        code: ErrorCode.INVALID_IMAGE,
        message: 'Image file is too large. Maximum size is 5 MB.',
      },
    };
    res.status(400).json(body);
    return;
  }

  // Unknown errors -- do not expose internals
  const body: ErrorResponse = {
    error: {
      code: ErrorCode.INTERNAL_ERROR,
      message: 'An unexpected error occurred.',
    },
  };
  res.status(500).json(body);
};
