import mongoose from "mongoose";
import User from "../models/user.model.js";
import { log_activity } from "../utils/logger.js";
import { send_host_approval_email } from "../utils/sendMail.js";


/**
 * Approve a host
 */
const approve_host = async (host_id, admin_id) => {
  if (!mongoose.Types.ObjectId.isValid(host_id)) {
    throw new Error("Invalid host id");
  }
  // Fetch user to verify role first
  const user = await User.findById(host_id).select("role email fullname");
  if (!user) {
    throw new Error("Host not found");
  }

  // Ensure this user has the 'host' role
  if (!Array.isArray(user.role) || !user.role.includes("host")) {
    throw new Error("User does not have 'host' role");
  }
  const updated_user = await User.findByIdAndUpdate(
    host_id,
    {
      $set: {
        approved: true,
        is_host_verified: true,
        host_verification_step: "admin_approved",
        "verification_metadata.approved_by": admin_id,
        "verification_metadata.approved_at": new Date()
      }
    },
    { new: true }
  );

  if (!updated_user) {
    throw new Error("Host not found");
  }

  // Notify host
  await send_host_approval_email(
    updated_user.email,
    updated_user.fullname
  );

  // Log activity
  await log_activity({
    actor_id: admin_id,
    actor_type: "Admin",
    action: "host_approval",
    target_id: host_id,
    details: {
      old_status: "pending_approval",
      new_status: "approved"
    }
  });

  return updated_user;
}

// reject host
const reject_host = async (host_id, admin_id) => {
  if (!mongoose.Types.ObjectId.isValid(host_id)) {
    throw new Error("Invalid host id");
  }
  // Fetch user to verify role first
  const user = await User.findById(host_id).select("role email fullname");
  if (!user) {
    throw new Error("Host not found");
  }

  // Ensure this user has the 'host' role
  if (!Array.isArray(user.role) || !user.role.includes("host")) {
    throw new Error("User does not have 'host' role");
  }
  const updated_user = await User.findByIdAndUpdate(
    host_id,
    {
      $set: {
        approved: false,
        is_host_verified: false,
        host_verification_step: "admin_reject",
        "verification_metadata.approved_by": admin_id,
        "verification_metadata.approved_at": new Date()
      }
    },
    { new: true }
  );

  if (!updated_user) {
    throw new Error("Host not found");
  }


  // Log activity
  await log_activity({
    actor_id: admin_id,
    actor_type: "Admin",
    action: "host_approval",
    target_id: host_id,
    details: {
      old_status: "pending_approval",
      new_status: "approved"
    }
  });

  return updated_user;
}




const approve_local_partner = async (local_partner_id, admin_id) => {
  if (!mongoose.Types.ObjectId.isValid(local_partner_id)) {
    throw new Error("Invalid local partner id");
  }
  // Fetch user to verify role first
  const user = await User.findById(local_partner_id).select("role email fullname");
  if (!user) {
    throw new Error("Local Partner not found");
  }

  // Ensure this user has the 'Local Partner' role
  if (!Array.isArray(user.role) || !user.role.includes("local_partner")) {
    throw new Error("User does not have 'local-partner' role");
  }
  const updated_user = await User.findByIdAndUpdate(
    local_partner_id,
    {
      $set: {
        approved: true,
        is_local_partner_verified: true,
        local_partner_verification_step: "admin_approved",
        "verification_metadata.approved_by": admin_id,
        "verification_metadata.approved_at": new Date()
      }
    },
    { new: true }
  );

  if (!updated_user) {
    throw new Error("Local Partner not found");
  }

  // Notify Local Partner
  await send_host_approval_email(
    updated_user.email,
    updated_user.fullname
  );

  // Log activity
  await log_activity({
    actor_id: admin_id,
    actor_type: "Admin",
    action: "local_partner_approval",
    target_id: local_partner_id,
    details: {
      old_status: "pending_approval",
      new_status: "approved"
    }
  });

  return updated_user;
}



const reject_local_partner = async (local_partner_id, admin_id) => {
  if (!mongoose.Types.ObjectId.isValid(local_partner_id)) {
    throw new Error("Invalid local partner id");
  }
  // Fetch user to verify role first
  const user = await User.findById(local_partner_id).select("role email fullname");
  if (!user) {
    throw new Error("Local Partner not found");
  }

  // Ensure this user has the 'Local Partner' role
  if (!Array.isArray(user.role) || !user.role.includes("local_partner")) {
    throw new Error("User does not have 'local-partner' role");
  }
  const updated_user = await User.findByIdAndUpdate(
    local_partner_id,
    {
      $set: {
        approved: false,
        is_local_partner_verified: false,
        local_partner_verification_step: "admin_reject",
        "verification_metadata.approved_by": admin_id,
        "verification_metadata.approved_at": new Date()
      }
    },
    { new: true }
  );

  if (!updated_user) {
    throw new Error("Local Partner not found");
  }

  // Log activity
  await log_activity({
    actor_id: admin_id,
    actor_type: "Admin",
    action: "local_partner_approval",
    target_id: local_partner_id,
    details: {
      old_status: "pending_approval",
      new_status: "approved"
    }
  });

  return updated_user;
}

export default { approve_host, approve_local_partner, reject_host, reject_local_partner };