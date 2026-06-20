import ActivityLog from "../models/activity_log.model.js";

/**
 * Log an activity (user/admin action)
 */
export async function log_activity({ actor_id, actor_type, action, details = {}, req }) {
  try {
    const log = new ActivityLog({
      actor_id,
      actor_type,
      action,
      details,
      ip: req?.ip || req?.headers["x-forwarded-for"] || undefined,
      user_agent: req?.headers["user-agent"] || undefined,
    });
    await log.save();   
  } catch (err) {
    
    console.error("Activity log error:", err);
  }
} 