import { projectSaveSchema, projectUpdateSchema } from '../utils/validators.js';
import {
  createProjectRecord,
  deleteProjectRecord,
  getProjectById,
  listProjects,
  updateProjectRecord,
} from '../services/projectService.js';
import { AppError } from '../utils/errors.js';

export function getProjects(req, res, next) {
  try {
    const { domain, complexity, search } = req.query;
    const projects = listProjects({ domain, complexity, search });
    return res.status(200).json({
      success: true,
      count: projects.length,
      data: projects,
    });
  } catch (err) {
    return next(err);
  }
}

export function getProject(req, res, next) {
  try {
    const project = getProjectById(req.params.id);
    if (!project) {
      throw new AppError(404, 'PROJECT_NOT_FOUND', `Project "${req.params.id}" not found.`);
    }
    return res.status(200).json({
      success: true,
      data: project,
    });
  } catch (err) {
    return next(err);
  }
}

export function saveProject(req, res, next) {
  try {
    const parsed = projectSaveSchema.parse(req.body);
    if (parsed.id) {
      const existing = getProjectById(parsed.id);
      if (existing) {
        const updated = updateProjectRecord(parsed.id, parsed);
        return res.status(200).json({
          success: true,
          data: updated,
        });
      }
    }

    const created = createProjectRecord(parsed, parsed.estimate);
    return res.status(201).json({
      success: true,
      data: created,
    });
  } catch (err) {
    return next(err);
  }
}

export function updateProject(req, res, next) {
  try {
    const patch = projectUpdateSchema.parse(req.body);
    const updated = updateProjectRecord(req.params.id, patch);
    if (!updated) {
      throw new AppError(404, 'PROJECT_NOT_FOUND', `Project "${req.params.id}" not found.`);
    }
    return res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

export function deleteProject(req, res, next) {
  try {
    const deleted = deleteProjectRecord(req.params.id);
    if (!deleted) {
      throw new AppError(404, 'PROJECT_NOT_FOUND', `Project "${req.params.id}" not found.`);
    }
    return res.status(200).json({
      success: true,
      message: 'Project deleted successfully',
    });
  } catch (err) {
    return next(err);
  }
}
