import express from "express";
const admin_router = express.Router();

import admin_auth_controller from "../../controllers/adminControllers/admin_auth.controller.js";
import admin_profile_controller from "../../controllers/adminControllers/admin_profile.controller.js";
import admin_controller from "../../controllers/adminControllers/admin.controller.js";

import auth_middleware from "../../Middlewares/authMiddleware.js";
import { upload_profile_image } from "../../utils/upload.js";

import {
  admin_register_validator,
  admin_login_validator,
  admin_update_profile_validator,
  change_admin_password_validator
} from "../../validators/admin.validator.js";
import { admin } from "googleapis/build/src/apis/admin/index.js";
import { handleValidation } from "../../Middlewares/validate.js";
import block_user_check from "../../Middlewares/blockUserCheck.js";
import user_authController from "../../controllers/userControllers/user_auth.controller.js";

/* User Authentication Routes */
admin_router.post("/register",
  auth_middleware.auth_admin,
  auth_middleware.auth_super_admin,
  upload_profile_image.single('profile_image'),
  admin_register_validator,
  admin_auth_controller.register_admin
);
admin_router.get("/payments",
  auth_middleware.auth_admin,
  auth_middleware.auth_super_admin,
  admin_controller.getAdminPayments
);
admin_router.patch("/payment/approve/:id",
  auth_middleware.auth_admin,
  auth_middleware.auth_super_admin,
  admin_controller.appprove_payment
);
admin_router.patch("/payment/reject/:id",
  auth_middleware.auth_admin,
  auth_middleware.auth_super_admin,
  admin_controller.reject_payment
);
admin_router.post("/login", admin_login_validator, admin_auth_controller.login_admin);
admin_router.post("/logout", auth_middleware.auth_admin, admin_auth_controller.logout_admin);
admin_router.post("/send-reset-otp", admin_auth_controller.send_reset_otp);
admin_router.post("/verify-reset-otp", admin_auth_controller.verify_reset_otp);
admin_router.post("/reset-password", admin_auth_controller.reset_password);

/* Profile Management Routes */
admin_router.post("/upload-profile-image",
  auth_middleware.auth_admin,
  upload_profile_image.single('profile_image'),
  admin_profile_controller.upload_profile_image
);
admin_router.patch("/update-profile",
  auth_middleware.auth_admin,
  admin_update_profile_validator,
  admin_profile_controller.update_admin_profile
);

admin_router.get("/get-profile-image",
  auth_middleware.auth_admin,
  admin_profile_controller.get_admin_profile_image
);

/* CRUD Operations Routes */
admin_router.get("/allAdmins",
  auth_middleware.auth_admin,
  auth_middleware.auth_super_admin,
  admin_controller.get_all_admins
);
admin_router.get("/me",
  auth_middleware.auth_admin,
  admin_controller.get_current_admin
);
admin_router.patch("/update-admin",
  auth_middleware.auth_admin,
  admin_controller.update_admin
);

admin_router.patch(
  '/change-admin-password',
  auth_middleware.auth_admin,
  change_admin_password_validator,
  handleValidation,                  // ⬅️ important
  admin_profile_controller.change_admin_password
);


admin_router.patch(
  '/approve-property/:propertyId',
  auth_middleware.auth_admin,
  auth_middleware.auth_user,
  admin_profile_controller.approve_property_by_admin
);
admin_router.patch(
  '/reject-property/:propertyId',
  auth_middleware.auth_admin,
  admin_profile_controller.property_unapproved_by_admin
);
admin_router.patch(
  "/update-cleaning/:id",
  auth_middleware.auth_admin,
  admin_controller.adminUpdateGloveManagement
);


admin_router.get("/get-user-by-id/:id", auth_middleware.auth_admin, admin_controller.get_current_user);
admin_router.delete("/delete-user-by-admin/:id", auth_middleware.auth_admin, admin_controller.delete_user_by_admin);
admin_router.patch("/restore-user-by-admin/:id", auth_middleware.auth_admin, admin_controller.restore_user_by_admin);
admin_router.patch("/raahtak-verification/:id", auth_middleware.auth_admin, admin_controller.updateRahtakVerification);
export default admin_router;