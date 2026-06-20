import { body, param, query } from "express-validator";

// Update validation
export const validate_update = [
  param("id").isMongoId().withMessage("Invalid local partner ID"),

  body("fullname")
    .optional()
    .isLength({ min: 2, max: 50 })
    .withMessage("Full name must be between 2 and 50 characters")
    .trim(),

  body("mobile")
    .optional(),

  body("preferred_language")
    .optional()
    .isIn(["en", "ar", "fr"])
    .withMessage("Preferred language must be en, ar, or fr"),
];

// Profile update validation
export const validate_profile_update = [
  body("fullname")
    .optional()
    .isLength({ min: 2, max: 50 })
    .withMessage("Full name must be between 2 and 50 characters")
    .trim(),

  body("mobile")
    .optional(),

  body("preferred_language")
    .optional()
    .isIn(["en", "ar", "fr"])
    .withMessage("Preferred language must be en, ar, or fr"),
];

// ID parameter validation
export const validate_id = [
  param("id").isMongoId().withMessage("Invalid local partner ID"),
];

// Invitation validation
export const validate_invitation = [
  query("local_partner_id").isMongoId().withMessage("Invalid local partner ID"),
  query("property_id").isMongoId().withMessage("Invalid property ID"),

  body("message")
    .optional()
    .isLength({ max: 500 })
    .withMessage("Message must not exceed 500 characters")
    .trim(),
  body("permissions")
    .optional()
    .isIn([
      "view",
      "manage_bookings",
      "manage_guests",
      "maintenance",
      "full_access",
      "can_edit",
      "can_delete",
    ])
    .withMessage(
      "permissions must be one of the following: view, manage_bookings, manage_guests, maintenance, full_access, can_edit, can_delete"
    )
];

// Property assignment validation
export const validate_property_assignment = [
  param("id").isMongoId().withMessage("Invalid local partner ID"),

  body("property_id").isMongoId().withMessage("Invalid property ID"),
];

// Invitation response validation
export const validate_invitation_response = [
  param("id").isMongoId().withMessage("Invalid invitation ID"),

  body("response")
    .isIn(["accepted", "declined"])
    .withMessage("Response must be either 'accepted' or 'declined'"),
];

export default {
  validate_update,
  validate_profile_update,
  validate_id,
  validate_invitation,
  validate_property_assignment,
  validate_invitation_response,
};
