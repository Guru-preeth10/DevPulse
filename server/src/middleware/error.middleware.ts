import { Request, Response, NextFunction } from 'express';

// Centralized error handling middleware
export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Error:', err.stack || err);
  
  const statusCode =
    typeof err.statusCode === 'number'
      ? err.statusCode
      : typeof err.status === 'number'
        ? err.status
        : 500;

  let message = err.message || 'Internal Server Error';

  if (err.type === 'entity.too.large' || statusCode === 413) {
    message = 'Request payload is too large (limit: 10kb)';
  } else if (err.type === 'entity.parse.failed') {
    message = 'Invalid JSON payload';
  }

  res.status(statusCode).json({
    error: {
      message,
      status: statusCode
    }
  });
};
