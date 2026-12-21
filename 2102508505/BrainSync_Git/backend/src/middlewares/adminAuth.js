export const requirePlatformAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      error: 'Access denied. Platform administrator privileges required.',
    });
  }
  next();
};

export default requirePlatformAdmin;
