/**
 * Health Check Controller
 * Returns platform operational status, environment, and server timestamp.
 */
export const getHealth = (req, res) => {
  res.status(200).json({
    success: true,
    status: 'ok',
    message: 'BrainSync Backend is running smoothly',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
    service: 'brainsync-backend',
    version: '1.0.0',
  });
};

export default {
  getHealth,
};
