import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { setupSwagger } from './docs/swagger.js';
import { db } from './config/db.js';

// Route handlers
import authRoutes from './routes/authRoutes.js';
import groupRoutes from './routes/groupRoutes.js';
import resourceRoutes from './routes/resourceRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import discussionRoutes from './routes/discussionRoutes.js';
import sessionRoutes from './routes/sessionRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import v1Routes from './routes/v1Routes.js';
import apiKeyRoutes from './routes/apiKeyRoutes.js';
import webhookRoutes from './routes/webhookRoutes.js';

const app = express();

// Security and CORS
app.use(
  helmet({
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: false,
  })
);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || config.clientOrigins.includes(origin)) return callback(null, true);
    const error = new Error('Origin is not allowed by BrainSync CORS policy.');
    error.statusCode = 403;
    return callback(error);
  },
  credentials: true,
}));

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Swagger documentation
setupSwagger(app);

// Platform Health Endpoint
app.get('/api/health', async (req, res) => {
  try {
    await db.ping();
    return res.json({
      status: 'healthy',
      database: 'connected',
      timestamp: new Date().toISOString(),
      service: 'BrainSync Student Platform API',
      version: '1.0.0',
      environment: config.nodeEnv,
    });
  } catch (err) {
    console.error('[Health] Database check failed:', err.message);
    return res.status(503).json({
      status: 'unhealthy',
      database: 'unavailable',
      service: 'BrainSync Student Platform API',
    });
  }
});

// Primary Student Application Endpoints
app.use('/api/auth', authRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/resources', resourceRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/discussions', discussionRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/api-keys', apiKeyRoutes);

// Developer REST API v1
const aiTutorLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'AI tutor request limit reached. Please try again later.' },
});
app.use('/api/v1/ai/tutor', aiTutorLimiter);
app.use('/api/v1', v1Routes);

// 404 handler for API routes
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: `API endpoint '${req.originalUrl}' not found.` });
});

// Centralized error handling
app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  app.listen(config.port, () => {
    console.log(`[BrainSync] Server listening on port ${config.port}`);
    console.log(`[BrainSync] API Docs: http://localhost:${config.port}/api-docs`);
  });
}

export default app;
