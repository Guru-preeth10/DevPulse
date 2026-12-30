import { Router } from 'express';
import {
  createProject,
  getProjects,
  getProjectById,
  updateProject,
  deleteProject,
} from '../controllers/project.controller';
import { authenticateToken } from '../middleware/auth.middleware';

const router = Router();

// Protect all project routes with JWT authentication
router.use(authenticateToken);

// Route: POST /api/projects
router.post('/', createProject);

// Route: GET /api/projects
router.get('/', getProjects);

// Route: GET /api/projects/:id
router.get('/:id', getProjectById);

// Route: PATCH /api/projects/:id
router.patch('/:id', updateProject);

// Route: DELETE /api/projects/:id
router.delete('/:id', deleteProject);

export default router;
