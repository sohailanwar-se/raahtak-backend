import user_service from "../../services/user.service.js";
import user_model from "../../models/user.model.js";
import blacklist_token_model from "../../models/blacklist_token.model.js";
import { validationResult } from "express-validator";
import User from "../../models/user.model.js";
import { send_otp_email, send_verification_email } from "../../utils/sendMail.js";
import { log_activity } from "../../utils/logger.js";
import crypto from "crypto";
import { google } from "googleapis";
import dotenv from "dotenv";
import e from "express";
import jwt from "jsonwebtoken";
dotenv.config();

const oauth2Client = new google.auth.OAuth2(
  process.env.CLIENT,
  process.env.SECRET,
  process.env.REDIRECT_URI
);

/* Register */
const register_user = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { fullname, email, mobile, password, role } = req.body;
    console.log(role, 'role');

    // Check if email already exists
    const existing_user = await user_model.findOne({ email });
    if (existing_user) {
      return res.status(400).json({ message: "Email already in use" });
    }

    // Validate role
    let user_role = ["guest"];
    if (role) {
      const allowed_roles = ["guest", "host", "local_partner", "admin"];
      // if (role === 'local_partner') {
      //   user_role = ['local_partner'];
      // }
      if (Array.isArray(role)) {
        user_role = role.filter(r => allowed_roles.includes(r));
        if (user_role.length === 0) user_role = ["guest"];
      } else if (allowed_roles.includes(role)) {
        user_role.push(role);
      }
    }

    const user_data = {
      fullname,
      email,
      mobile,
      password,
      role: user_role,
    };

    if (req.file) {
      user_data.profile_image = req.file.path; // Add image URL if uploaded
    }

    const user = await user_service.create_user(user_data);


    const emailVerificationToken = crypto.randomBytes(16).toString('hex');
    user.email_verification_token = emailVerificationToken;
    user.reset_token_expire_at = Date.now() + 24 * 60 * 60 * 1000;
    await user.save();


    // Send verification email with the random token
    const verification_link = `${process.env.FRONTEND_URL}/verify-email?email=${user.email}&token=${emailVerificationToken}`;
    await send_verification_email(user.email, user.fullname, verification_link);



    // Log activity
    await log_activity({
      actor_id: user._id,
      actor_type: "User",
      action: "register",
      details: { email },
      req,
    });

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      user: {
        _id: user._id,
        fullname: user.fullname,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        profile_image: user.profile_image,
      },

    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

/* verifyEmail */
const verifyUserEmail = async (req, res) => {
  try {
    const email = req.query?.email;
    const token = req.query?.token;
    if (!email || !token) {
      return res.status(401).json({ message: "Email and token are required." });
    }
    await user_service.verifyUserEmailService(email, token);
    res.status(200).json({ success: true, message: "Email verified successfully!" });
  } catch (err) {
    console.log(err);

    if (err.message.includes("Token expired")) {
      return res.status(400).json({ message: "Token expired. Please try again to get verified." });
    }

    if (err.message.includes("Email is already verified.")) {
      return res.status(422).json({ message: "Email is already verified." });
    }

    return res.status(500).json({ message: err.message || "Invalid email or token. Please try again." });
  }
};

/* Resend Verification Email */
const resend_verification_email = async (req, res) => {
  try {

    const email = req.body?.email;

    if (!email) {
      return res.status(400).json({ message: "Authenticated user email not found" });
    }

    const user = await user_model.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    if (user.email_verified) {
      return res.status(400).json({ message: "Email is already verified. Thank you!" });
    }

    const emailVerificationToken = crypto.randomBytes(16).toString('hex');
    user.email_verification_token = emailVerificationToken;
    user.reset_token_expire_at = Date.now() + 24 * 60 * 60 * 1000;
    await user.save();

    const verification_link = `${process.env.FRONTEND_URL}/verify-email?email=${email}&token=${emailVerificationToken}`;
    await send_verification_email(user.email, user.fullname, verification_link);

    return res.status(200).json({ message: "Verification email resent successfully, please check your email." });
  } catch (error) {
    console.log("Error in resend_verification_email:", error);
    return res.status(500).json({ error: error.message });
  }
};

/* Assign Guest and Host Roles */
const assign_guest_and_host = async (req, res) => {
  try {
    const userId = req.user?._id || req.body.id || req.params.id;
    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    const user = await user_service.assign_guest_and_host(userId);

    const token = user.generate_auth_token();
    const refresh_token = user.generate_refresh_token();
    res.cookie("token", token, {
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000
    });
    res.cookie("refresh_token", refresh_token, {
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    // Log activity
    await log_activity({
      actor_id: user._id,
      actor_type: "User",
      action: "assign_guest_and_host",
      details: { email: user.email, role: user.role },
      req,
    });

    return res.status(200).json({
      success: true,
      message: "Guest and Host roles assigned successfully",
      user: {
        _id: user._id,
        fullname: user.fullname,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        is_host_verified:true,
        is_local_partner_verified:true,
      },
      token,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

/* Become Local Partner */
const assign_guest_and_local_partner = async (req, res) => {
  try {
    const userId = req.user?._id || req.body.id || req.params.id;
    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    const user = await user_service.assign_guest_and_local_partner(userId);

    const token = user.generate_auth_token();
    const refresh_token = user.generate_refresh_token();
    res.cookie("token", token, {
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000
    });
    res.cookie("refresh_token", refresh_token, {
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    // Log activity
    await log_activity({
      actor_id: user._id,
      actor_type: "User",
      action: "assign_guest_and_local_partner",
      details: { email: user.email, role: user.role },
      req,
    });

    return res.status(200).json({
      success: true,
      message: "User is now a local_partner",
      user: {
        _id: user._id,
        fullname: user.fullname,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        profile_image: user.profile_image,
          is_host_verified:true,
        is_local_partner_verified:true,
      },
      token,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

/* Login */
const login_user = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await user_model.findOne({ email }).select("+password");
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const is_match = await user.compare_password(password);
    if (!is_match) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    
    if (!user.email_verified) {
      return res.status(403).json({ message: "Please verify your email before logging in." });
    }
    
    if (user.status === 'block') {
      return res.status(403).json({ message: "Your account is blocked. Please contact support." });
    }
    
    const token = user.generate_auth_token();
    const refresh_token = user.generate_refresh_token();
    const tokenExpiryTime = Date.now() + 24 * 60 * 60 * 1000; // 24 hours

    // ✅ Cookie config (works in localhost + AWS)
    const isProduction = process.env.NODE_ENV === "production";

    res.cookie("token", token, {
      httpOnly: true,
      secure: isProduction, // cookies only sent over HTTPS in production
      sameSite: isProduction ? "none" : "lax", // allow cross-site cookies for production
      maxAge: 24 * 60 * 60 * 1000, // 1 day
    });

    res.cookie("refresh_token", refresh_token, {
      httpOnly: true,
      secure: isProduction, // cookies only sent over HTTPS in production
      sameSite: isProduction ? "none" : "lax", // allow cross-site cookies for production
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    // Log activity
    await log_activity({
      actor_id: user._id,
      actor_type: "User",
      action: "login",
      details: { email },
      req,
    });

    return res.status(200).json({
      success: true,
      message: "Login successful",
      user: {
        _id: user._id,
        fullname: user.fullname,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        is_host_verified: user.is_host_verified,
        is_local_partner_verified: user.is_local_partner_verified,
        profile_image: user.profile_image,
      },
      token,
      tokenExpiryTime,
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ error: error.message || "Server error" });
  }
};

/* Logout */
const logout_user = async (req, res) => {
  try {
    const token =
      req.cookies.token || req.header("Authorization")?.split(" ")[1];
    if (!token) return res.status(401).json({ message: "No token provided" });

    await blacklist_token_model.create({ token });
    res.clearCookie("token");
    res.clearCookie("refresh_token"); // <-- Clear refresh token as well
    oauth2Client.setCredentials(null); // Clear Google OAuth credentials

    return res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

/* Send OTP for Password Reset */
const send_reset_otp = async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res
      .status(400)
      .json({ success: false, message: "Email is required" });
  }

  try {
    const user = await user_model.findOne({ email });
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000)).padStart(
      6,
      "0"
    );
    user.reset_otp = otp;
    user.reset_otp_expire_at = Date.now() + 2 * 60 * 1000; // Expires in 15 minutes
    user.otp_verified = false;
    await user.save();

    await send_otp_email(user.email, user.fullname, otp);

    return res.json({ success: true, message: "OTP sent to your email" });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/* Verify OTP */
const verify_reset_otp = async (req, res) => {

  try {
    console.log("Verifying OTP:", req.body);
    const { email, otp } = req.body;
    console.log(req.body);

    if (!email || !otp) {
      return res
        .status(400)
        .json({ success: false, message: "Email and OTP are required" });
    }

    const user = await user_model.findOne({ email });
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    if (user.reset_otp !== otp || Date.now() > user.reset_otp_expire_at) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid or expired OTP" });
    }

    user.otp_verified = true;
    user.reset_otp = ""; // Clear OTP after verification
    user.reset_otp_expire_at = 0;
    await user.save();

    return res.json({ success: true, message: "OTP verified successfully" });
  } catch (error) {
    return res.status(500).json({ success: false, message: error });
  }
};

/* Reset Password */
const reset_password = async (req, res) => {
  const { email, newPassword } = req.body;
  console.log(email, newPassword);

  if (!email || !newPassword) {
    return res
      .status(400)
      .json({ success: false, message: "Email and new password are required" });
  }

  try {
    const user = await user_model.findOne({ email });
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    if (!user.otp_verified) {
      return res.status(400).json({
        success: false,
        message: "OTP not verified. Please verify the OTP first.",
      });
    }

    const hashed_password = await User.hash_password(newPassword);
    user.password = hashed_password;
    user.otp_verified = false; // Reset the flag after successful password reset
    await user.save();

    res.json({ success: true, message: "Password updated successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/* Refresh Token */
const refresh_token = async (req, res) => {
  try {
    const oldRefreshToken = req.cookies?.refresh_token;

    if (!oldRefreshToken) {
      return res.status(401).json({ message: "session expired" });
    }

    // Verify the refresh token
    jwt.verify(oldRefreshToken, process.env.REFRESH_SECRET_KEY, (err, userData) => {
      if (err) {
        return res.status(403).json({ message: "Invalid or expired refresh token" });
      }

      const newAccessToken = jwt.sign(
        {
          _id: userData._id,
          email: userData.email,
          role: userData.role,
          approved: userData.approved,
          is_host_verified: userData.is_host_verified
        },
        process.env.SECRET_KEY,
        { expiresIn: "24h" }
      );

      const newRefreshToken = jwt.sign(
        {
          _id: userData._id,
          email: userData.email,
          role: userData.role,
          approved: userData.approved,
          is_host_verified: userData.is_host_verified
        },
        process.env.REFRESH_SECRET_KEY,
        { expiresIn: "7d" }
      );


      res.cookie("token", newAccessToken, {
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000
      });

      res.cookie("refresh_token", newRefreshToken, {
        httpOnly: true,

        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      return res.status(200).json({
        message: "Tokens refreshed",
        token: newAccessToken,
      });
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

/* Google Auth */
const getGoogleAuthUrl = (req, res) => {
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
     redirect_uri: process.env.REDIRECT_URI,
    scope: [
      "https://www.googleapis.com/auth/userinfo.profile",
      "https://www.googleapis.com/auth/userinfo.email",
    ],
  });
  res.json({ authUrl });
};

/* Google Callback */
const googleCallback = async (req, res) => {
  const code = req.query.code;

  if (!code) {
    return res.status(400).json({ error: "Authorization code not provided" });
  }

  try {

    const { tokens } = await oauth2Client.getToken({
      code: code,
      redirect_uri: process.env.REDIRECT_URI
    });
    oauth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ auth: oauth2Client, version: "v2" });
    const { data: googleUser } = await oauth2.userinfo.get();

    if (!googleUser.email) {
      return res.status(400).json({ error: "Email not found in Google account" });
    }


    let user = await User.findOne({ email: googleUser.email });

    if (!user) {
      const dummyPassword = jwt.sign({ email: googleUser.email }, process.env.SECRET_KEY || "secret");
      user = new User({
        fullname: googleUser.name || "Google User",
        email: googleUser.email,
        password: await User.hash_password(dummyPassword),
        profile_image: googleUser.picture || "",
        role: ["guest"],
        otp_verified: true,
        email_verified:true
      });

      await user.save();
    }

    const accessToken = user.generate_auth_token();
    const refreshToken = user.generate_refresh_token();

    res.cookie("token", accessToken, {
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000
    });

    res.cookie("refresh_token", refreshToken, {
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    // Send response
    return res.status(200).json({
      success: true,
      message: "Login via Google successful",
      user: {
        _id: user._id,
        fullname: user.fullname,
        email: user.email,
        profile_image: user.profile_image,
        role: user.role,
      },
      token: accessToken,
    });

  } catch (error) {
    console.error("Google OAuth Error:", error);
    res.status(500).json({ error: "Failed to authenticate with Google" });
  }
};


export default {
  register_user,
  verifyUserEmail,
  resend_verification_email,
  assign_guest_and_host,
  assign_guest_and_local_partner,
  login_user,
  logout_user,
  send_reset_otp,
  verify_reset_otp,
  reset_password,
  refresh_token,
  getGoogleAuthUrl,
  googleCallback,
};
