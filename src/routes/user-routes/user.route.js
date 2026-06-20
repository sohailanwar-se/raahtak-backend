import express from "express";
const router = express.Router();

import user_auth_controller from "../../controllers/userControllers/user_auth.controller.js";
import user_controller from "../../controllers/userControllers/user.controller.js";
import { upload_profile_image, upload_user_profile_image } from "../../utils/upload.js";

import auth_middleware from "../../Middlewares/authMiddleware.js";
import block_user_check from "../../Middlewares/blockUserCheck.js";
import {
  user_register_validator,
  user_login_validator,
} from "../../validators/user.validator.js";
import { change_admin_password_validator } from "../../validators/admin.validator.js";
import { handleValidation } from "../../Middlewares/validate.js";

/* User Authentication */
router.post(
  "/register",
  upload_user_profile_image.single("profile_image"),
  user_register_validator,
  user_auth_controller.register_user
);
// Verify User Email
router.post("/verify-email", user_auth_controller.verifyUserEmail);
// Resend Verification Email
router.post("/resend-verification-email", user_auth_controller.resend_verification_email);
// Login
router.post("/login", user_login_validator, user_auth_controller.login_user);
// Logout
router.post("/logout", auth_middleware.auth_user, user_auth_controller.logout_user);

/* Role Assignment */
router.post("/assign-guest-and-host",
  auth_middleware.auth_user,
  block_user_check,
  user_auth_controller.assign_guest_and_host
);

router.post("/assign-guest-and-local-partner",
  auth_middleware.auth_user,
  block_user_check,
  user_auth_controller.assign_guest_and_local_partner
);

/* Get Current User Data */
router.get("/me", auth_middleware.auth_user, block_user_check, user_controller.get_current_user);

/* CRUD Operations */
router.get("/allUsers",
  auth_middleware.auth_admin,
  auth_middleware.auth_super_admin,
  user_controller.get_all_users
);
router.get("/usersCount",
  auth_middleware.auth_admin,
  user_controller.get_users_count
);
router.patch("/edit-user",
  auth_middleware.auth_user,
  block_user_check,
  user_controller.edit_user
);
router.patch("/change-password",
  auth_middleware.auth_user,
  block_user_check,
  change_admin_password_validator,
  handleValidation,
  user_controller.change_user_password
);
router.post("/upload-profile-image",
  auth_middleware.auth_user,
  upload_profile_image.single('profile_image'),
  user_controller.upload_profile_image
);

router.get("/get-profile-image",
  auth_middleware.auth_user,
  block_user_check,
  user_controller.get_user_profile_image
);

router.delete("/delete/:id",
  auth_middleware.auth_admin,
  user_controller.delete_user
);

/* Password Reset */
router.post("/send-reset-otp", user_auth_controller.send_reset_otp);
router.post("/verify-reset-otp", user_auth_controller.verify_reset_otp);
router.post("/reset-password", user_auth_controller.reset_password);

/* User Status Management */
router.patch("/toggle-block/:id",
  auth_middleware.auth_admin,
  user_controller.toggle_user_block
);

router.post("/refresh-token", user_auth_controller.refresh_token);
router.post("/google", user_auth_controller.getGoogleAuthUrl);
router.post("/google/callback", user_auth_controller.googleCallback);
export default router;
