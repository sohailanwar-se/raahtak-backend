import { body } from "express-validator";

export const user_register_validator = [
  body("fullname")
    .notEmpty().withMessage("Full name is required")
    .isLength({ min: 3 }).withMessage("Full name must be at least 3 characters"),
  body("email")
    .isEmail().withMessage("A valid email is required"),
  body("mobile")
    .optional(),
  body("role")
    .optional()
    .isIn(["guest", "host", "local_partner"])
    .withMessage("Role must 'guest', 'host' or 'local_partner'"),
 body("password")
  .isLength({ min: 8 })
  .withMessage("Password must be at least 8 characters")
  .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/)
  .withMessage(
    "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character"
  ),
];

export const user_login_validator = [
  body("email").isEmail().withMessage("A valid email is required"),
  body("password").notEmpty().withMessage("Password is required"),
];


