export const ErrorCode = {
  NO_API_KEY: 'NO_API_KEY',
  INVALID_API_KEY: 'INVALID_API_KEY',
  INVALID_IMAGE: 'INVALID_IMAGE',
  AI_PROVIDER_ERROR: 'AI_PROVIDER_ERROR',
  AI_PROVIDER_TIMEOUT: 'AI_PROVIDER_TIMEOUT',
  CATALOG_UNAVAILABLE: 'CATALOG_UNAVAILABLE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = typeof ErrorCode[keyof typeof ErrorCode];

const httpStatusMap: Record<ErrorCode, number> = {
  NO_API_KEY: 401,
  INVALID_API_KEY: 401,
  INVALID_IMAGE: 400,
  AI_PROVIDER_ERROR: 502,
  AI_PROVIDER_TIMEOUT: 504,
  CATALOG_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly httpStatus: number;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatusMap[code];
    this.details = details;
  }
}
