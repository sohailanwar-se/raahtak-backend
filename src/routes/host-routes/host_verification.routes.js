import express from "express";
import HostVerificationController from "../../controllers/hostControllers/host_verification.controller.js";
import auth_middleware from "../../Middlewares/authMiddleware.js";
import { validate_host_approval } from "../../validators/host_verification.validator.js";

const host_verification_router = express.Router();

/**
 * @route   PATCH /api/host/approve
 * @desc    Approve a host account
 * @access  Admin
 */
host_verification_router.patch(
  "/approve/:id",
  auth_middleware.auth_admin,
  validate_host_approval,
  HostVerificationController.approve_host
);
host_verification_router.patch(
  "/rejecthost/:id",
  auth_middleware.auth_admin,
  validate_host_approval,
  HostVerificationController.reject_host
);
host_verification_router.patch(
  "/approve/local-partner/:id",
  auth_middleware.auth_admin,
  validate_host_approval,
  HostVerificationController.approve_local_partner
);
host_verification_router.patch(
  "/reject/local-partner/:id",
  auth_middleware.auth_admin,
  validate_host_approval,
  HostVerificationController.reject_local_partner
);


export default host_verification_router;