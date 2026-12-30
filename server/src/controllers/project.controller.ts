import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Project, IProject, ProjectStatus } from '../models/project.model';

const VALID_STATUSES: ProjectStatus[] = ['active', 'completed', 'archived'];

interface HttpError extends Error {
  statusCode: number;
}

const createHttpError = (statusCode: number, message: string): HttpError => {
  const error = new Error(message) as HttpError;
  error.statusCode = statusCode;
  return error;
};

const getAuthenticatedUserId = (
  req: Request,
  next: NextFunction
): mongoose.Types.ObjectId | null => {
  const userId = req.userId;

  if (!userId || !mongoose.isValidObjectId(userId)) {
    next(createHttpError(401, 'Authentication required'));
    return null;
  }

  return new mongoose.Types.ObjectId(userId);
};

// POST /api/projects
export const createProject = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const ownerId = getAuthenticatedUserId(req, next);
    if (!ownerId) {
      return;
    }

    const { name, description, status } = req.body ?? {};

    if (typeof name !== 'string' || name.trim().length === 0) {
      next(createHttpError(400, 'Project name is required'));
      return;
    }

    if (description !== undefined && typeof description !== 'string') {
      next(createHttpError(400, 'Project description must be a string'));
      return;
    }

    if (typeof status !== 'string' || !VALID_STATUSES.includes(status as ProjectStatus)) {
      next(
        createHttpError(
          400,
          `Project status must be one of: ${VALID_STATUSES.join(', ')}`
        )
      );
      return;
    }

    const project = await Project.create({
      name: name.trim(),
      description: description?.trim(),
      status: status as ProjectStatus,
      owner: ownerId,
    });

    res.status(201).json(project);
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      next(createHttpError(400, error.message));
      return;
    }
    next(error);
  }
};

// GET /api/projects
export const getProjects = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const ownerId = getAuthenticatedUserId(req, next);
    if (!ownerId) {
      return;
    }

    const projects = await Project.find({ owner: ownerId }).sort({ createdAt: -1 });
    res.status(200).json(projects);
  } catch (error) {
    next(error);
  }
};

// GET /api/projects/:id
export const getProjectById = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const ownerId = getAuthenticatedUserId(req, next);
    if (!ownerId) {
      return;
    }

    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      next(createHttpError(400, 'Invalid project ID'));
      return;
    }

    const project = await Project.findOne({ _id: id, owner: ownerId });

    if (!project) {
      next(createHttpError(404, 'Project not found'));
      return;
    }

    res.status(200).json(project);
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      next(createHttpError(400, 'Invalid project ID'));
      return;
    }
    next(error);
  }
};

// PATCH /api/projects/:id
export const updateProject = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const ownerId = getAuthenticatedUserId(req, next);
    if (!ownerId) {
      return;
    }

    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      next(createHttpError(400, 'Invalid project ID'));
      return;
    }

    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      next(createHttpError(400, 'Invalid request body'));
      return;
    }

    const { name, description, status } = req.body;
    const updates: Partial<Pick<IProject, 'name' | 'description' | 'status'>> = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length === 0) {
        next(createHttpError(400, 'Project name must be a non-empty string'));
        return;
      }
      updates.name = name.trim();
    }

    if (description !== undefined) {
      if (typeof description !== 'string') {
        next(createHttpError(400, 'Project description must be a string'));
        return;
      }
      updates.description = description.trim();
    }

    if (status !== undefined) {
      if (typeof status !== 'string' || !VALID_STATUSES.includes(status as ProjectStatus)) {
        next(
          createHttpError(
            400,
            `Project status must be one of: ${VALID_STATUSES.join(', ')}`
          )
        );
        return;
      }
      updates.status = status as ProjectStatus;
    }

    if (Object.keys(updates).length === 0) {
      next(
        createHttpError(
          400,
          'Provide at least one valid field to update: name, description, status'
        )
      );
      return;
    }

    const updatedProject = await Project.findOneAndUpdate(
      { _id: id, owner: ownerId },
      updates,
      {
        returnDocument: 'after',
        runValidators: true,
      }
    );

    if (!updatedProject) {
      next(createHttpError(404, 'Project not found'));
      return;
    }

    res.status(200).json(updatedProject);
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      next(createHttpError(400, error.message));
      return;
    }
    if (error instanceof mongoose.Error.CastError) {
      next(createHttpError(400, 'Invalid project ID'));
      return;
    }
    next(error);
  }
};

// DELETE /api/projects/:id
export const deleteProject = async (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const ownerId = getAuthenticatedUserId(req, next);
    if (!ownerId) {
      return;
    }

    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      next(createHttpError(400, 'Invalid project ID'));
      return;
    }

    const deletedProject = await Project.findOneAndDelete({
      _id: id,
      owner: ownerId,
    });

    if (!deletedProject) {
      next(createHttpError(404, 'Project not found'));
      return;
    }

    res.status(200).json({
      message: 'Project deleted successfully',
      project: deletedProject,
    });
  } catch (error) {
    if (error instanceof mongoose.Error.CastError) {
      next(createHttpError(400, 'Invalid project ID'));
      return;
    }
    next(error);
  }
};
