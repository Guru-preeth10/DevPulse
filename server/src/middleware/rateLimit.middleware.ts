import rateLimit from 'express-rate-limit';

// Rate limiter for authentication endpoints (register and login)
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 20, // max 20 requests per IP per window
  standardHeaders: true, // send standard RateLimit-* headers
  legacyHeaders: false, // disable deprecated X-RateLimit-* headers
  message: {
    error: {
      message: 'Too many authentication attempts. Please try again later.',
      status: 429,
    },
  },
});
