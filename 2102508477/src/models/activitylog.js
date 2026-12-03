
import mongoose from "mongoose";

const activityLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    action: {
      type: String,
      required: true,
      enum: [
        "REGISTER",
        "LOGIN",
        "LOGOUT",
        "DOCUMENT_UPLOAD",
        "DOCUMENT_DOWNLOAD",
        "DOCUMENT_DELETE"
      ]
    },

    description: {
      type: String,
      required: true
    },

    resourceId: {
      type: String,
      default: null
    },

    ipAddress: String,
    userAgent: String
  },
  { timestamps: true }
);

activityLogSchema.index({ userId: 1, createdAt: -1 });

const ActivityLog = mongoose.model(
  "ActivityLog",
  activityLogSchema
);

export default ActivityLog;
