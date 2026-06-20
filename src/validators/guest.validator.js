import { body, param } from "express-validator";
import User from "../models/user.model.js";

export const validate_update_guest = [
  param("id").isMongoId().withMessage("Invalid guest ID."),
  body("fullname").optional().notEmpty().withMessage("Full name cannot be empty."),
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
    .withMessage("Invalid status. Must be 'active' or 'block'."),
];

export const validate_id_param = [
  param("id").isMongoId().withMessage("Invalid guest ID."),
];

export const validate_guest_profile_update = [
  body("fullname")
    .optional()
    .notEmpty().withMessage("Full name cannot be empty."),
  body("email")
    .optional()
    .isEmail().withMessage("Must be a valid email address."),
  body("mobile")
    .optional()
   
]; 