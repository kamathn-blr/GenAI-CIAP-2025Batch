import { verifyToken } from '../utils/token.js';
import { db } from '../config/db.js';

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Please log in with your student account.',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    if (!decoded || !decoded.id) {
      return res.status(401).json({
        success: false,
        error: 'Session expired or invalid token. Please log in again.',
      });
    }

    const student = await db.collection('profiles').findById(decoded.id);
    if (!student) {
      return res.status(401).json({
        success: false,
        error: 'Student account not found.',
      });
    }

    if (student.is_banned) {
      return res.status(403).json({
        success: false,
        error: 'Account access has been restricted. Please contact university support.',
      });
    }

    req.user = student;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) return next();

    const decoded = verifyToken(token);
    if (!decoded || !decoded.id) return next();

    const student = await db.collection('profiles').findById(decoded.id);
    if (student && !student.is_banned) req.user = student;
    return next();
  } catch (err) {
    return next(err);
  }
}

// Backward-compatible alias
export const authenticateUser = requireAuth;
