import mongoose from "mongoose";

const activity_log_schema = new mongoose.Schema({
  actor_id: { type: mongoose.Schema.Types.ObjectId, required: true }, 
  actor_type: { type: String, enum: ["User", "Admin"], required: true },
  action: { type: String, required: true }, 
  details: { type: Object }, 
  ip: { type: String },
  user_agent: { type: String },
  created_at: { type: Date, default: Date.now },
});

const ActivityLog = mongoose.model("ActivityLog", activity_log_schema);
export default ActivityLog;    