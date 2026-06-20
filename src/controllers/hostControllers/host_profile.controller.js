import { validationResult } from "express-validator";

const update_own_profile = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  const user = req.user;
  try {
    const allowed_fields = ["fullname", "email", "mobile"];
    allowed_fields.forEach((field) => {
      if (req.body[field] !== undefined) {
        user[field] = req.body[field];
      }
    });
    await user.save();
    res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      user: {
        _id: user._id,
        fullname: user.fullname,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        status: user.status,
        updated_at: user.updatedAt,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update profile.",
      error: error.message,
    });
  }
};

const upload_profile_picture = async (req, res) => {
  try {
    const user = req.user;
    if (!req.file) {
      return res
        .status(400)
        .json({ success: false, message: "No image file provided." });
    }

    user.profile_image = req.file.path; // Save the Cloudinary URL
    await user.save();

    res.status(200).json({
      success: true,
      message: "Profile picture uploaded successfully.",
      data: {
        profile_image_url: user.profile_image,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to upload profile picture.",
      error: error.message,
    });
  }
};

export default {
  update_own_profile,
  upload_profile_picture,
};
