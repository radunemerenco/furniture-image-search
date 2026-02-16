import multer from 'multer';
import config from '../config.js';
import { AppError } from '../errors.js';
import type { Request, Response, NextFunction } from 'express';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.maxImageSize,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (config.allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new AppError(
          'INVALID_IMAGE',
          `Unsupported image format: ${file.mimetype}. Accepted formats: JPEG, PNG, WebP.`,
        ),
      );
    }
  },
});

/**
 * Middleware that parses a multipart form upload with an 'image' field.
 * After this middleware, req.file contains the uploaded file (or undefined).
 */
export const parseImage: ReturnType<typeof upload.single> = upload.single('image');

/**
 * Middleware that validates the parsed image exists.
 * Must be used AFTER parseImage.
 */
export function requireImage(req: Request, _res: Response, next: NextFunction): void {
  if (!req.file) {
    throw new AppError('INVALID_IMAGE', 'No image file provided. Please upload an image in the "image" field.');
  }

  // Additional validation: reject empty files
  if (req.file.size === 0) {
    throw new AppError('INVALID_IMAGE', 'The uploaded file is empty.');
  }

  next();
}
