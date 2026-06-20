import admin_service from "../../services/admin.service.js";
import admin_model from "../../models/admin.model.js";
import blacklist_token_model from "../../models/blacklist_token.model.js";
import { validationResult } from "express-validator";
import { send_otp_email } from "../../utils/sendMail.js";
import bcrypt from "bcrypt";
import { log_activity } from "../../utils/logger.js";

/* Register Admin */
export const register_admin = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { fullname, email, mobile, password, permissions } = req.body;

    // Get profile image URL if uploaded
    const profile_image = req.file ? req.file.path : "";

    // Check if email already exists
    const existing_admin = await admin_model.findOne({ email });
    if (existing_admin) {
      return res.status(400).json({ message: "Email already in use" });
    }

    const admin = await admin_service.create_admin({
      fullname,
      email,
      mobile,
      password,
      permissions,
      profile_image,
    });

    const token = admin.generate_auth_token();

    res.cookie("token", token, { httpOnly: true });

    // Log activity
    await log_activity({
      actor_id: admin._id,
      actor_type: "Admin",
      action: "register",
      details: { email },
      req,
    });

    return res.status(201).json({
      message: "Admin registered successfully",
      admin: {
        id: admin._id,
        fullname: admin.fullname,
        email: admin.email,
        mobile: admin.mobile,
        role: admin.role,
        profile_image: admin.profile_image,
        permissions: admin.permissions,
      },
      token,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

/* Login Admin */
const login_admin = async (req, res) => {
  try {
    const { email, password } = req.body;

    const admin = await admin_model.findOne({ email }).select("+password");
    if (!admin) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const is_match = await admin.compare_password(password);
    if (!is_match) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = admin.generate_auth_token();
    const tokenExpiryTime = Date.now() + 24 * 60 * 60 * 1000; // 24 hours

    // ✅ Cookie config (works in localhost + AWS)
    const isProduction = process.env.NODE_ENV === "production";

    res.cookie("token", token, {
      httpOnly: true,
      secure: isProduction, // cookies only sent over HTTPS in production
      sameSite: isProduction ? "none" : "lax", // allow cross-site cookies for production
      maxAge: 24 * 60 * 60 * 1000, // 1 day
    });

    // ✅ Log activity
    await log_activity({
      actor_id: admin._id,
      actor_type: "Admin",
      action: "login",
      details: { email },
      req,
    });

    // ✅ Return response
    return res.status(200).json({
      success: true,
      message: "Login successful",
      admin: {
        id: admin._id,
        fullname: admin.fullname,
        email: admin.email,
        mobile: admin.mobile,
        role: admin.role,
      },
      token,
      tokenExpiryTime,
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ error: error.message || "Server error" });
  }
};


/* Logout Admin */
const logout_admin = async (req, res) => {
  try {
    const token = req.cookies.token || req.header("Authorization")?.split(" ")[1];
    if (!token) return res.status(401).json({ message: "No token provided" });

    await blacklist_token_model.create({ token });
    res.clearCookie("token");
    return res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

// Send OTP for Password Reset
const send_reset_otp = async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ success: false, message: "Email is required" });
  }

  try {
    const admin = await admin_model.findOne({ email });
    if (!admin) {
      return res.status(404).json({ success: false, message: "Admin not found" });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000)).padStart(6, "0");
    admin.reset_otp = otp;
    admin.reset_otp_expire_at = Date.now() + 2 * 60 * 1000; // 2 minutes
    admin.otp_verified = false;
    await admin.save();

    await send_otp_email(admin.email, admin.fullname, otp);

    return res.json({ success: true, message: "OTP sent to your email" });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Verify OTP
const verify_reset_otp = async (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ success: false, message: "Email and OTP are required" });
  }

  try {
    const admin = await admin_model.findOne({ email });
    if (!admin) {
      return res.status(404).json({ success: false, message: "Admin not found" });
    }

    if (admin.reset_otp !== otp || Date.now() > admin.reset_otp_expire_at) {
      return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
    }

    admin.otp_verified = true;
    admin.reset_otp = "";
    admin.reset_otp_expire_at = 0;
    await admin.save();

    return res.json({ success: true, message: "OTP verified successfully" });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Reset Password
const reset_password = async (req, res) => {
  const { email, newPassword } = req.body;

  if (!email || !newPassword) {
    return res.status(400).json({ success: false, message: "Email and new password are required" });
  }

  try {
    const admin = await admin_model.findOne({ email });
    if (!admin) {
      return res.status(404).json({ success: false, message: "Admin not found" });
    }

    if (!admin.otp_verified) {
      return res.status(400).json({
        success: false,
        message: "OTP not verified. Please verify the OTP first.",
      });
    }

    const hashed_password = await bcrypt.hash(newPassword, 10);
    admin.password = hashed_password;
    admin.otp_verified = false;
    await admin.save();

    res.json({ success: true, message: "Password updated successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};


export default {
  register_admin,
  login_admin,
  logout_admin,
  send_reset_otp,
  verify_reset_otp,
  reset_password,
};