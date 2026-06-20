import express from "express";
import guest_controller from "../../controllers/guestController/guest.controller.js";
import guest_profile_controller from "../../controllers/guestController/guest_profile.controller.js";
import {
  validate_update_guest,
  validate_id_param,
  validate_guest_profile_update,
} from "../../validators/guest.validator.js";
import auth_middleware from "../../Middlewares/authMiddleware.js";
import { upload_user_profile_image } from "../../utils/upload.js";
import block_user_check from "../../Middlewares/blockUserCheck.js";

const guest_router = express.Router();

/* Admin routes */
guest_router.get("/all", auth_middleware.auth_admin, guest_controller.get_all_guests);
guest_router.patch(
  "edit/:id",
  auth_middleware.auth_admin,
  validate_update_guest,
  guest_controller.update_guest
);
guest_router.delete(
  "delete/:id",
  auth_middleware.auth_admin,
  validate_id_param,
  guest_controller.delete_guest
);

/* Guest self-service routes */
guest_router.patch(
  "/edit-profile",
  auth_middleware.auth_user,
  auth_middleware.is_guest,
  block_user_check,
  validate_guest_profile_update,
  guest_profile_controller.update_own_profile
);
guest_router.patch(
  "/upload-profile-pic",
  auth_middleware.auth_user,
  auth_middleware.is_guest,
  block_user_check,
  upload_user_profile_image.single("profile_image"),
  guest_profile_controller.upload_profile_picture
);

export default guest_router;
