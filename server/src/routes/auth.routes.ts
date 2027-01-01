import { Router } from 'express';
import {
  registerUser,
  loginUser,
  getCurrentUser,
} from '../controllers/auth.controller';
import { authenticateToken } from '../middleware/auth.middleware';

const router = Router();

// Route: POST /api/auth/register
router.post('/register', registerUser);

// Route: POST /api/auth/login
router.post('/login', loginUser);

// Route: GET /api/auth/me
router.get('/me', authenticateToken, getCurrentUser);

export default router;
