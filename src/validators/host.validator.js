import { body, param } from "express-validator";
import User from "../models/user.model.js";

export const validate_create_host = [
  body("fullname").notEmpty().withMessage("Full name is required."),

  body("email")
    .isEmail()
    .withMessage("Must be a valid email address.")
    .custom(async (value) => {
      const user = await User.findOne({ email: value });
      if (user) {
        return Promise.reject("Email already in use.");
      }
    }),

  body("password")
    .isLength({ min: 6 })
    .withMessage("Password must be at least 6 characters long."),

  body("mobile")
    .optional()
  
];

export const validate_update_host = [
  param("id").isMongoId().withMessage("Invalid host ID."),
  body("fullname").optional().notEmpty().withMessage("Full name is required."),
  body("email")
    .optional()
    .isEmail()
    .withMessage("Must be a valid email address.")
    .custom(async (value, { req }) => {
      const user = await User.findOne({ email: value });
      if (user && user._id.toString() !== req.params.id) {
        return Promise.reject("Email already in use by another account.");
      }
    }),
  body("mobile")
    .optional(),
  body("status")
    .optional()
    .isIn(["active", "block"])
    .withMessage("Invalid status."),
];

export const validate_host_profile_update = [
  body("fullname")
    .optional()
    .notEmpty().withMessage("Full name cannot be empty."),
  body("email")
    .optional()
    .isEmail().withMessage("Must be a valid email address."),
  body("mobile")
    .optional()
    ,
];

export const validate_id_param = [
  param("id").isMongoId().withMessage("Invalid host ID."),
]; 