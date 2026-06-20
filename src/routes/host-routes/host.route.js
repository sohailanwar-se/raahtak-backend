import express from "express";
const host_router = express.Router();

import host_controller from "../../controllers/hostControllers/host.controller.js";
import host_profile_controller from "../../controllers/hostControllers/host_profile.controller.js";
import {
  validate_update_host,
  validate_id_param,
  validate_host_profile_update,
} from "../../validators/host.validator.js";
import auth_middleware from "../../Middlewares/authMiddleware.js";
import { upload_user_profile_image } from "../../utils/upload.js";
import block_user_check from "../../Middlewares/blockUserCheck.js";
import host_approval_check from "../../Middlewares/hostApprovalCheck.js";

/* Admin-only routes */
host_router.get("/", auth_middleware.auth_admin, host_controller.get_all_hosts);
host_router.get(
  "/pending",
  auth_middleware.auth_admin,
  host_controller.get_pending_hosts
);
host_router.patch(
  "/edit/:id",
  auth_middleware.auth_admin,
  validate_update_host,
  host_controller.update_host
);
host_router.delete(
  "/delete/:id",
  auth_middleware.auth_admin,
  validate_id_param,
  host_controller.delete_host
);

/* Host self-service routes */
host_router.patch(
  "/edit-profile",
  auth_middleware.auth_user,
  auth_middleware.is_host,
  host_approval_check,
  block_user_check,
  validate_host_profile_update,
  host_profile_controller.update_own_profile
);
host_router.patch(
  "/upload-profile-pic",
  auth_middleware.auth_user,
  auth_middleware.is_host,
  host_approval_check,
  block_user_check,
  upload_user_profile_image.single("profile_image"),
  host_profile_controller.upload_profile_picture
);


host_router.patch(
  "/update-cleaning/:id",
  auth_middleware.auth_user,
    auth_middleware.is_host,
  host_controller.hostUpdateGloveManagement
);
export default host_router;