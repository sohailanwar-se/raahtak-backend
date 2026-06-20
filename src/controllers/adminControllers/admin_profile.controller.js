import mongoose from "mongoose";
import admin_model from "../../models/admin.model.js";
import Property from "../../models/property.model.js";
import admin_service from "../../services/admin.service.js";
import { log_activity } from "../../utils/logger.js";

/* Update Admin Profile */
const update_admin_profile = async (req, res) => {
  try {
    const admin_id = req.admin?._id;
    if (!admin_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { fullname, mobile, permissions, is_active } = req.body;
    const update_data = { fullname, mobile, permissions, is_active };

    // Remove undefined fields
    Object.keys(update_data).forEach(key =>
      update_data[key] === undefined && delete update_data[key]
    );

    if (Object.keys(update_data).length === 0) {
      return res.status(400).json({ message: "No updates provided" });
    }

    const updated_admin = await admin_service.update_admin_profile(admin_id, update_data);

    // Log activity
    await log_activity({
      actor_id: admin_id,
      actor_type: "Admin",
      action: "update_profile",
      details: { updated_fields: Object.keys(update_data) },
      req,
    });

    return res.status(200).json({
      message: "Profile updated successfully",
      fullname: updated_admin.fullname,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

// Change Admin Password
const change_admin_password = async (req, res) => {
  try {
    const admin_id = req.admin?._id;
    if (!admin_id) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { current_password, new_password } = req.body || {};

    if (!current_password || !new_password) {
      return res.status(400).json({ message: 'current_password, new_password and confirm_password are required' });
    }

    const adminPublic = await admin_service.change_admin_password(
      admin_id,
      current_password,
      new_password
    );

    // Optional: Invalidate existing refresh tokens for this admin
    // await refresh_token_model.deleteMany({ admin_id });

    // Activity log
    await log_activity({
      actor_id: admin_id,
      actor_type: 'Admin',
      action: 'change_password',
      details: { masked: true }, // don’t log plaintext
      req,
    });

    return res.status(200).json({
      message: 'Password updated successfully',
      success: true,
      admin: adminPublic,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message });
  }
};

// Upload Profile Image
const upload_profile_image = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No image file provided" });
    }

    const admin_id = req.admin?._id;
    if (!admin_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const profile_image_url = req.file.path;
    const updated_admin = await admin_service.update_admin_profile_image(admin_id, profile_image_url);

    // Log activity
    await log_activity({
      actor_id: admin_id,
      actor_type: "Admin",
      action: "update_profile_image",
      details: { profile_image_url },
      req,
    });

    return res.status(200).json({
      success: true,
      message: "Profile image updated successfully",
      admin: {
        id: updated_admin._id,
        fullname: updated_admin.fullname,
        email: updated_admin.email,
        profile_image: updated_admin.profile_image,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};


const get_admin_profile_image = async (req, res) => {
  try {
    const admin_id = req.admin?._id;
    if (!admin_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const admin = await admin_model.findById(admin_id)
    if (!admin) {
      return res.status(404).json({ message: "Admin not found" });
    }

    const profile_image = admin.profile_image;

    return res.status(200).json({
      success: true,
      message: "Profile image updated successfully",
      profile_image: profile_image
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};



export const approve_property_by_admin = async (req, res) => {
  try {
    const adminId = req.admin?._id;
    if (!adminId) return res.status(401).json({ message: "Unauthorized" });

    const { propertyId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(propertyId)) {
      return res.status(400).json({ message: "Invalid property id" });
    }

    const property = await Property.findOne({
      _id: propertyId,
      is_deleted: false,
    });

    if (!property) {
      return res.status(404).json({ message: "Property not found" });
    }

    // idempotent: if already approved, just return OK
    if (property.admin_approved === true) {
      return res.status(200).json({
        success: true,
        message: "Property already approved",
        property,
      });
    }

    property.admin_approved = true;
    property.rejection_reason = '';


    if (property.status === "draft") property.status = "published";

    await property.save();

    return res.status(200).json({
      success: true,
      message: "Property approved successfully",

    });
  } catch (err) {
    console.error("approve_property_by_id error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to approve property",
    });
  }
};

export const property_unapproved_by_admin = async (req, res) => {
  try {
    const adminId = req.admin?._id;
    if (!adminId) return res.status(401).json({ message: "Unauthorized" });

    const { propertyId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(propertyId)) {
      return res.status(400).json({ message: "Invalid property id" });
    }
    const { rejection_reason } = req.body || {};
    if (!rejection_reason || !String(rejection_reason).trim()) {
      return res.status(400).json({ message: "Rejection reason is required" });
    }

    const property = await Property.findOne({
      _id: propertyId,
      is_deleted: false,
    });

    if (!property) {
      return res.status(404).json({ message: "Property not found" });
    }

    // Always set to false, regardless of current value
    property.admin_approved = false;
    property.rejection_reason = String(rejection_reason).trim();
    property.reviewed_by = adminId;
    property.reviewed_at = new Date();
    if (property.status === "draft") {
      property.status = "published";
    }

    await property.save();

    return res.status(200).json({
      success: true,
      message: "Property rejected successfully",
    });
  } catch (err) {
    console.error("property_unapproved_by_admin error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to reject property",
    });
  }
};

export default {
  update_admin_profile,
  upload_profile_image,
  change_admin_password,
  get_admin_profile_image,
  approve_property_by_admin,
  property_unapproved_by_admin
};
