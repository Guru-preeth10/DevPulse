import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Project, IProject, ProjectStatus } from '../models/project.model';

const VALID_STATUSES: ProjectStatus[] = ['active', 'completed', 'archived'];
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const ALLOWED_SORT_FIELDS = ['name', 'createdAt', 'updatedAt', 'status'] as const;
const ALLOWED_SORT_ORDERS = ['asc', 'desc'] as const;

type SortField = (typeof ALLOWED_SORT_FIELDS)[number];
type SortOrder = (typeof ALLOWED_SORT_ORDERS)[number];

const escapeRegex = (value: string): string => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const parsePositiveInteger = (
  value: unknown,
  defaultValue: number,
  fieldName: string
): { value: number } | { error: string } => {
  if (value === undefined) {
    return { value: defaultValue };
  }

  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) {
    return { error: `${fieldName} must be a positive integer` };
  }

  const parsed = Number(value.trim());
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return { error: `${fieldName} must be a positive integer` };
  }

  return { value: parsed };
};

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

    // 1. Validate pagination query parameters
    const pageResult = parsePositiveInteger(req.query.page, DEFAULT_PAGE, 'page');
    if ('error' in pageResult) {
      next(createHttpError(400, pageResult.error));
      return;
    }

    const limitResult = parsePositiveInteger(req.query.limit, DEFAULT_LIMIT, 'limit');
    if ('error' in limitResult) {
      next(createHttpError(400, limitResult.error));
      return;
    }

    const page = pageResult.value;
    const limit = limitResult.value;

    if (limit > MAX_LIMIT) {
      next(createHttpError(400, `limit cannot exceed ${MAX_LIMIT}`));
      return;
    }

    // 2. Build ownership-scoped filter
    const filter: mongoose.QueryFilter<IProject> = {
      owner: ownerId,
    };

    // 3. Validate and apply optional status filter
    const rawStatus = req.query.status;
    if (rawStatus !== undefined) {
      if (
        typeof rawStatus !== 'string' ||
        !VALID_STATUSES.includes(rawStatus as ProjectStatus)
      ) {
        next(
          createHttpError(
            400,
            `Project status must be one of: ${VALID_STATUSES.join(', ')}`
          )
        );
        return;
      }
      filter.status = rawStatus as ProjectStatus;
    }

    // 4. Validate and apply optional case-insensitive regex search
    const rawSearch = req.query.search;
    if (rawSearch !== undefined) {
      if (typeof rawSearch !== 'string') {
        next(createHttpError(400, 'search must be a string'));
        return;
      }

      const trimmedSearch = rawSearch.trim();
      if (trimmedSearch.length > 0) {
        const searchRegex = new RegExp(escapeRegex(trimmedSearch), 'i');
        filter.$or = [{ name: searchRegex }, { description: searchRegex }];
      }
    }

    // 5. Validate and apply sorting using allowlisted fields and order
    let sortBy: SortField = 'createdAt';
    const rawSortBy = req.query.sortBy;
    if (rawSortBy !== undefined) {
      if (
        typeof rawSortBy !== 'string' ||
        !ALLOWED_SORT_FIELDS.includes(rawSortBy as SortField)
      ) {
        next(
          createHttpError(
            400,
            `sortBy must be one of: ${ALLOWED_SORT_FIELDS.join(', ')}`
          )
        );
        return;
      }
      sortBy = rawSortBy as SortField;
    }

    let order: SortOrder = 'desc';
    const rawOrder = req.query.order;
    if (rawOrder !== undefined) {
      if (
        typeof rawOrder !== 'string' ||
        !ALLOWED_SORT_ORDERS.includes(rawOrder as SortOrder)
      ) {
        next(
          createHttpError(
            400,
            `order must be one of: ${ALLOWED_SORT_ORDERS.join(', ')}`
          )
        );
        return;
      }
      order = rawOrder as SortOrder;
    }

    const sortDirection: 1 | -1 = order === 'asc' ? 1 : -1;
    const sortOptions: Partial<Record<SortField, 1 | -1>> = {
      [sortBy]: sortDirection,
    };

    // 6. Execute paginated query and total count in parallel
    const skip = (page - 1) * limit;

    const [projects, totalProjects] = await Promise.all([
      Project.find(filter).sort(sortOptions).skip(skip).limit(limit),
      Project.countDocuments(filter),
    ]);

    const totalPages = totalProjects === 0 ? 0 : Math.ceil(totalProjects / limit);

    res.status(200).json({
      message: 'Projects retrieved successfully',
      projects,
      pagination: {
        currentPage: page,
        totalPages,
        totalProjects,
        limit,
        hasNextPage: totalPages > 0 && page < totalPages,
        hasPrevPage: totalPages > 0 && page > 1,
      },
    });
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
