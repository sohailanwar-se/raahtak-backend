import local_partner_service from "../../services/local_partner.service.js";
import { validationResult } from "express-validator";
import { log_activity } from "../../utils/logger.js";

export const get_profile = async (req, res) => {
  try {
    const local_partner_id = req.user.id; // From auth middleware
    const profile = await local_partner_service.get_profile(local_partner_id);
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Profile not found"
      });
    }

    res.status(200).json({
      success: true,
      data: { profile }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch profile.",
      error: error.message,
    });
  }
};

export const update_profile = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      success: false,
      errors: errors.array() 
    });
  }

  try {
    const local_partner_id = req.user.id; // From auth middleware
    const updated_profile = await local_partner_service.update_profile(local_partner_id, req.body);
    
    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: { profile: updated_profile }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

export const upload_profile_image = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No image file provided" });
    }

    const local_partner_id = req.user.id;
    if (!local_partner_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const profile_image_url = req.file.path;
    const updated_local_partner = await local_partner_service.update_local_partner_profile_image(local_partner_id, profile_image_url);

    await log_activity({
      actor_id: local_partner_id,
      actor_type: "LocalPartner",
      action: "update_profile_image",
      details: { profile_image_url },
      req,
    });

    return res.status(200).json({
      message: "Profile image updated successfully",
      user: {
        id: updated_local_partner._id,
        fullname: updated_local_partner.fullname,
        email: updated_local_partner.email,
        profile_image: updated_local_partner.profile_image,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};




