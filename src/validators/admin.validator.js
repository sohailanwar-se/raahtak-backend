import { body } from "express-validator";

export const admin_register_validator = [
  body("fullname")
    .notEmpty()
    .withMessage("Full name is required")
    .isLength({ min: 3 })
    .withMessage("Full name must be at least 3 characters"),
  body("email").isEmail().withMessage("Valid email is required"),
  body("mobile")
    .optional()
    .matches(/^\d{11}$/)
    .withMessage("Mobile number must be 11 digits"),
  body("password")
    .isLength({ min: 6 })
    .withMessage("Password must be at least 6 characters"),
  body("permissions")
    .optional()
    .isArray()
    .withMessage("Permissions must be an array of strings"),
  body("permissions.*")
    .optional()
    .isString()
    .withMessage("Each permission must be a string"),
];
///hello
export const admin_login_validator = [
  body("email").isEmail().withMessage("A valid email is required"),
  body("password").notEmpty().withMessage("Password is required"),
];

export const admin_update_profile_validator = [
  body("fullname")
    .optional()
    .isLength({ min: 3 })
    .withMessage("Full name must be at least 3 characters"),
  body("mobile")
    .optional()
    .matches(/^\d{11}$/)
    .withMessage("Mobile number must be 11 digits"),
  body("permissions")
    .optional()
    .isArray()
    .withMessage("Permissions must be an array of strings"),
  body("permissions.*")
    .optional()
    .isString()
    .withMessage("Each permission must be a string"),
  body("is_active")
    .optional()
    .isBoolean()
    .withMessage("is_active must be a boolean"),
];
export const change_admin_password_validator = [
  body("current_password")
    .notEmpty()
    .withMessage("Current password is required"),
 body("password")
  .isLength({ min: 8 })
  .withMessage("Password must be at least 8 characters")
  .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/)
  .withMessage(
    "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character"
  ),
];