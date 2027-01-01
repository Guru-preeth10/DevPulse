import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import jwt, { SignOptions } from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/user.model';

const SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface HttpError extends Error {
  statusCode: number;
}

const createHttpError = (statusCode: number, message: string): HttpError => {
  const error = new Error(message) as HttpError;
  error.statusCode = statusCode;
  return error;
};

const isDuplicateKeyError = (error: unknown): boolean => {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: number }).code === 11000
  );
};

// POST /api/auth/register
export const registerUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      next(createHttpError(400, 'Invalid request body'));
      return;
    }

    const { name, email, password } = req.body;

    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      next(createHttpError(400, 'Name, email, and password are required and must be strings'));
      return;
    }

    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      next(createHttpError(400, 'Name must be between 2 and 100 characters'));
      return;
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      next(createHttpError(400, 'Please provide a valid email address'));
      return;
    }

    if (password.length < 6) {
      next(createHttpError(400, 'Password must be at least 6 characters'));
      return;
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      next(createHttpError(409, 'Email is already registered'));
      return;
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password: hashedPassword,
    });

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      next(createHttpError(409, 'Email is already registered'));
      return;
    }
    if (error instanceof mongoose.Error.ValidationError) {
      next(createHttpError(400, error.message));
      return;
    }
    next(error);
  }
};

// POST /api/auth/login
export const loginUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      next(createHttpError(400, 'Invalid request body'));
      return;
    }

    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string') {
      next(createHttpError(400, 'Email and password are required and must be strings'));
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      next(createHttpError(400, 'Please provide a valid email address'));
      return;
    }

    if (password.length === 0) {
      next(createHttpError(400, 'Password is required'));
      return;
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      next(createHttpError(401, 'Invalid email or password'));
      return;
    }

    const isPasswordMatch = await bcrypt.compare(password, user.password);
    if (!isPasswordMatch) {
      next(createHttpError(401, 'Invalid email or password'));
      return;
    }

    const jwtSecret = process.env.JWT_SECRET?.trim();
    if (!jwtSecret) {
      next(createHttpError(500, 'JWT_SECRET is not configured'));
      return;
    }

    const expiresIn = (process.env.JWT_EXPIRES_IN?.trim() || '1d') as SignOptions['expiresIn'];

    const token = jwt.sign({ userId: user._id.toString() }, jwtSecret, {
      expiresIn,
    });

    res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/auth/me
export const getCurrentUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.userId;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      next(createHttpError(401, 'Authentication required'));
      return;
    }

    const user = await User.findById(userId).select(
      '_id name email createdAt updatedAt'
    );

    if (!user) {
      next(createHttpError(404, 'User not found'));
      return;
    }

    res.status(200).json({
      message: 'User profile retrieved successfully',
      user,
    });
  } catch (error) {
    next(error);
  }
};
