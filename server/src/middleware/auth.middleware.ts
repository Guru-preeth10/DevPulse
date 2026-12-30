import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

interface HttpError extends Error {
  statusCode: number;
}

const createHttpError = (statusCode: number, message: string): HttpError => {
  const error = new Error(message) as HttpError;
  error.statusCode = statusCode;
  return error;
};

export const authenticateToken = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    next(createHttpError(401, 'Authorization header is missing'));
    return;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || parts[1].trim().length === 0) {
    next(createHttpError(401, 'Authorization header must use Bearer <token> format'));
    return;
  }

  const token = parts[1];
  const jwtSecret = process.env.JWT_SECRET?.trim();

  if (!jwtSecret) {
    next(createHttpError(500, 'JWT_SECRET is not configured'));
    return;
  }

  try {
    const decoded = jwt.verify(token, jwtSecret);

    if (
      typeof decoded === 'string' ||
      typeof decoded.userId !== 'string' ||
      decoded.userId.trim().length === 0
    ) {
      next(createHttpError(401, 'Invalid token payload'));
      return;
    }

    req.userId = decoded.userId;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      next(createHttpError(401, 'Token has expired'));
      return;
    }
    if (error instanceof jwt.JsonWebTokenError) {
      next(createHttpError(401, 'Invalid token'));
      return;
    }
    next(error);
  }
};
