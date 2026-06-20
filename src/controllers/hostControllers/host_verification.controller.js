import host_verification_service from "../../services/host_verification.service.js";
import { validationResult } from "express-validator";

/**
 * Approve a host account
 */
const approve_host = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const host_id = req.params.id;
    const admin_id = req.admin._id;

    const host = await host_verification_service.approve_host(host_id, admin_id);

    return res.status(200).json({
      success: true,
      message: "Host approved successfully",
      data: {
        host_id: host._id,
        approved: host.approved,
        approved_at: host.verification_metadata.approved_at
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to approve host",
      error: error.message
    });
  }
}
// reject host
const reject_host = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const host_id = req.params.id;
    const admin_id = req.admin._id;

    const host = await host_verification_service.reject_host(host_id, admin_id);

    return res.status(200).json({
      success: true,
      message: "Host rejected successfully",
      data: {
        host_id: host._id,
        approved: host.approved,
        approved_at: host.verification_metadata.approved_at
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to approve host",
      error: error.message
    });
  }
}

const approve_local_partner = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const local_partner_id = req.params.id;
    const admin_id = req.admin._id;

    const local_partner = await host_verification_service.approve_local_partner(local_partner_id, admin_id);

    return res.status(200).json({
      success: true,
      message: "Local Partner approved successfully",
      data: {
        local_partner_id: local_partner._id,
        approved: local_partner.approved,
        approved_at: local_partner.verification_metadata.approved_at
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to approve Local Partner",
      error: error.message
    });
  }
}
const reject_local_partner = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const local_partner_id = req.params.id;
    const admin_id = req.admin._id;

    const local_partner = await host_verification_service.reject_local_partner(local_partner_id, admin_id);

    return res.status(200).json({
      success: true,
      message: "Local Partner rejected successfully",
      data: {
        local_partner_id: local_partner._id,
        approved: local_partner.approved,
        approved_at: local_partner.verification_metadata.approved_at
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to approve Local Partner",
      error: error.message
    });
  }
}
export default { approve_host, approve_local_partner, reject_host, reject_local_partner };
