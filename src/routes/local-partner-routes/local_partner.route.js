import express from "express";
const local_partner_router = express.Router();

// Controllers
import * as local_partner_controller from "../../controllers/localPartnerControllers/local_partner.controller.js";
import * as local_partner_profile_controller from "../../controllers/localPartnerControllers/local_partner_profile.controller.js";
import * as local_partner_assign_property_controller from "../../controllers/localPartnerControllers/local_partner_assign_property.controller.js";
import * as local_partner_invitations_controller from "../../controllers/localPartnerControllers/local_partner_invitations.controller.js";
import { upload_user_profile_image } from "../../utils/upload.js";

// Middlewares
import auth_middleware from "../../Middlewares/authMiddleware.js";
import blockUserCheck from "../../Middlewares/blockUserCheck.js";
import host_approval_check from "../../Middlewares/hostApprovalCheck.js";

// Validators
import {
  validate_invitation,
  validate_invitation_response,
  validate_property_assignment,
} from "../../validators/local_partner.validator.js";

/* CRUD Operations Routes */
local_partner_router.get(
  "/get-local-partners",
  auth_middleware.auth_admin,
  local_partner_controller.get_all_local_partners
);
local_partner_router.get(
  "/get-email-verified-local-partners",
  auth_middleware.authenticate, // Accepts both user and admin tokens
  auth_middleware.auth_admin_host, // Only admin or host can access
  local_partner_controller.get_email_verified_local_partners
);
local_partner_router.get(
  "/get-unverified-local-partners",
  auth_middleware.auth_admin,
  local_partner_controller.get_unverified_local_partners
);
local_partner_router.get(
  "/get-local-partner-by-id/:id",
  auth_middleware.auth_admin,
  local_partner_controller.get_local_partner_by_id
);
local_partner_router.patch(
  "/edit-local-partners/:id",
  auth_middleware.auth_admin,
  local_partner_controller.update_local_partner
);
local_partner_router.delete(
  "/delete-local-partners/:id",
  auth_middleware.auth_admin,
  local_partner_controller.delete_local_partner
);

/* Profile Management Routes */
local_partner_router.get(
  "/get-profile",
  auth_middleware.auth_user,
  auth_middleware.is_local_partner,
  local_partner_profile_controller.get_profile
);
local_partner_router.patch(
  "/edit-profile",
  auth_middleware.auth_user,
  auth_middleware.is_local_partner,
  blockUserCheck,
  local_partner_profile_controller.update_profile
);
local_partner_router.post(
  "/upload-profile-image",
  auth_middleware.auth_user,
  auth_middleware.is_local_partner,
  blockUserCheck,
  upload_user_profile_image.single("profile_image"),
  local_partner_profile_controller.upload_profile_image
);

/* Invitation Routes */
local_partner_router.get(
  "/get-invitations",
  auth_middleware.auth_user,
  auth_middleware.is_local_partner,
  blockUserCheck,
  local_partner_invitations_controller.get_invitations
);
local_partner_router.post(
  "/invitation-respond/:id",
  auth_middleware.auth_user,
  auth_middleware.is_local_partner,
  blockUserCheck,
  validate_invitation_response,
  local_partner_invitations_controller.respond_to_invitation
);
local_partner_router.post(
  "/invite",
  auth_middleware.auth_user,
  auth_middleware.is_host,
  host_approval_check,
  blockUserCheck,
  validate_invitation,
  local_partner_invitations_controller.invite_local_partner
);

/* Properties Routes for Local Partner */
local_partner_router.get(
  "/get-assigned-properties",
  auth_middleware.auth_user,
  auth_middleware.is_local_partner,
  blockUserCheck,
  local_partner_assign_property_controller.get_assigned_properties
);
local_partner_router.get(
  "/get-assigned-property/:property_id",
  auth_middleware.auth_user,
  auth_middleware.is_local_partner,
  blockUserCheck,
  local_partner_assign_property_controller.get_assigned_property
);

local_partner_router.get(
  "/get-connected-hosts",
  auth_middleware.auth_user,
  auth_middleware.is_local_partner,
  local_partner_controller.getConnectedHosts
);
local_partner_router.get(
  "/property-earning",
  auth_middleware.auth_user,
  auth_middleware.is_local_partner,
  local_partner_invitations_controller.earningsByPropertiesLocalPartner
);
export default local_partner_router;
