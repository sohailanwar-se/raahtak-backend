import User from "../models/user.model.js";

/**
 * Get all hosts (users where the 'role' array contains 'host') with pagination
 */
const get_all_hosts = async (limit, skip) => {
  const filter = { role: { $in: ["host"] } };
  const hosts = await User.find(filter)
    .select("-password")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
  const total = await User.countDocuments(filter);
  return { hosts, total };
};

/**
 * Get all hosts pending approval with pagination
 */
const get_pending_hosts = async (limit, skip) => {
  const filter = {
    role: { $in: ["host"] },
    approved: false,
  };
  const hosts = await User.find(filter)
    .select("fullname email profile_image createdAt")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
  const total = await User.countDocuments(filter);
  return { hosts, total };
};

/**
 * Update a host by ID
 */
const update_host = async (host_id, update_data) => {
  return await User.findByIdAndUpdate(
    host_id,
    { $set: update_data },
    { new: true }
  ).select("-password");
};

/**
 * Delete a host by ID
 */
const delete_host = async (host_id) => {
  return await User.findByIdAndDelete(host_id).select("-password");
};

export default { get_all_hosts, get_pending_hosts, update_host, delete_host };
