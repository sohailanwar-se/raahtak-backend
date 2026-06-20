import ActivityLog from "../models/activity_log.model.js";

/**
 * GET /api/activity
 * Query params: limit, skip, actor_type, action, actor_id
 * Admin only
 */
export const get_activity_logs = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 5;
    const skip = parseInt(req.query.skip) || 0;
    const query = {};
    if (req.query.actor_type) query.actor_type = req.query.actor_type;
    if (req.query.action) query.action = req.query.action;
    if (req.query.actor_id) query.actor_id = req.query.actor_id;

    const logs = await ActivityLog.find(query)
      .sort({ created_at: -1 })
      .skip(skip)
      .limit(limit);
    const total = await ActivityLog.countDocuments(query);

    res.status(200).json({
      success: true,
      total,
      limit,
      skip,
      logs,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

export default { get_activity_logs }; 