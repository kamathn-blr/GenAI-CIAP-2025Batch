
import activitylog from '../models/activitylog.js';

const logActivity = async ({
  userId,
  action,
  description,
  resourceId = null,
  req
}) => {
  try {
    if (!userId) return;

    await ActivityLog.create({
      userId,
      action,
      description,
      resourceId,
      ipAddress: req?.ip,
      userAgent: req?.get("user-agent")
    });

  } catch (error) {
    console.error("Activity logging error:", error.message);
  }
};

export default logActivity;
