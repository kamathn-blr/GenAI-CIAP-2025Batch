import mongoose from "mongoose";

const taskSchema = new mongoose.Schema({
  day: String,
  date: String,
  subject: String,
  topic: String,
  activity: String,
  durationMinutes: Number,
  status: { type: String, enum: ["pending", "completed"], default: "pending" }
});

const planSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: String,
  examDate: String,
  dailyHours: Number,
  level: String,
  tasks: [taskSchema],
  aiSummary: String
}, { timestamps: true });

export default mongoose.model("Plan", planSchema);
