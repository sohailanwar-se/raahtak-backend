import express from "express";
const property_router = express.Router();

import host_property from "../../controllers/propertyController/property.controller.js";
import auth_middleware from "../../Middlewares/authMiddleware.js";
import { property_photo_upload_fields, upload_property_photos, organizePropertyFiles } from "../../utils/upload.js";
import block_user_check from "../../Middlewares/blockUserCheck.js";
import host_approval_check from "../../Middlewares/hostApprovalCheck.js";


property_router.post(
  "/create-or-update-property",
  auth_middleware.auth_user,
  // auth_middleware.is_host, // Make sure only hosts can create properties
  // host_approval_check,
  // block_user_check,
  property_photo_upload_fields,
  host_property.create_or_update_property
);
property_router.post(
  "/blocked-dates/:propertyId",
  auth_middleware.auth_user,
  // auth_middleware.is_host, // Make sure only hosts can create properties
  // host_approval_check,
  // block_user_check,
  host_property.addBlockedDates
);
property_router.get(
  "/blocked-dates/:propertyId",
  auth_middleware.auth_user,
  // auth_middleware.is_host, // Make sure only hosts can create properties
  // host_approval_check,
  // block_user_check,
  host_property.getBlockedDates
);
property_router.delete(
  "/blocked-dates/:propertyId/:blockedDateId",
  auth_middleware.auth_user,
  // auth_middleware.is_host, // Make sure only hosts can create properties
  // host_approval_check,
  // block_user_check,
  host_property.removeBlockedDates
);
property_router.patch(
  "/edit-property/:id",
  auth_middleware.auth_user,
  property_photo_upload_fields, // photos | replacement_photos | new_photos in memory
  organizePropertyFiles,        // populates req.organizedFiles
  host_property.editProperty
);

property_router.get(
  "/search",
  host_property.searchProperties
);

property_router.get(
  "/search/local-partners",
  host_property.searchLocalPartnersController
);

property_router.get(
  "/pending-properties",
  auth_middleware.auth_user,

  host_property.getHostPendingPropertiesWithPagination
);

property_router.get(
  "/properties",
  host_property.getApprovedProperties
);

property_router.get(
  "/local-partners",
  host_property.getLocalPartners
);

property_router.get(
  "/host-properties",
  auth_middleware.auth_user,
  host_property.getHostProperties
);

property_router.get(
  "/property/draft/:id",
  auth_middleware.auth_user,
  host_property.get_property_draft
);

property_router.get(
  "/property/drafts",
  auth_middleware.auth_user,
  auth_middleware.is_host,
  host_approval_check,
  block_user_check,
  host_property.get_user_drafts
);

property_router.delete(
  "/property/draft/:id",
  auth_middleware.auth_user,
  auth_middleware.is_host,
  host_approval_check,
  block_user_check,
  host_property.delete_draft
);

property_router.post(
  "/property/submit/:id",
  auth_middleware.auth_user,
  auth_middleware.is_host,
  host_approval_check,
  block_user_check,
  host_property.submit_property
);

property_router.delete(
  "/:id",
  auth_middleware.auth_user,
  host_property.deleteHostProperty
);

property_router.get("/get-all-properties",
  auth_middleware.auth_admin,
  host_property.get_all_properties
);

property_router.get(
  "/get-my-properties",
  auth_middleware.auth_user,
  auth_middleware.is_host,
  host_property.get_properties_by_host
);

property_router.get("/get-pending-properties",
  auth_middleware.auth_admin,
  host_property.get_pending_properties
);

property_router.put("/approve-reject-property/:id",
  auth_middleware.auth_admin,
  host_property.approve_reject_property
);

property_router.get(
  "/get-my-assigned-properties",
  auth_middleware.auth_user,
  auth_middleware.is_local_partner,
  host_property.get_properties_by_local_partner
);

property_router.get(
  "/:id",
  host_property.getPropertyDetails
);
property_router.get(
  "/view-property/:id",
  auth_middleware.authenticate, // Use the authenticate middleware that works for both users and admins
  host_property.view_property
);

property_router.patch(
  "/:id",
  auth_middleware.auth_user,
  auth_middleware.is_host,
  host_property.approveAndReject
);



export default property_router;