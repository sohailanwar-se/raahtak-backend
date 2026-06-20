// validators/booking.validator.js
import { body } from "express-validator";

export const booking_create_validator = [
  body("property_id")
    .notEmpty()
    .withMessage("Property ID is required")
    .isString()
    .withMessage("Property ID must be a string"),

  body("check_in")
    .notEmpty()
    .withMessage("Check-in date is required")
    .isISO8601()
    .withMessage("Check-in date must be a valid date"),
  body("check_out")
    .notEmpty()
    .withMessage("Check-out date is required")
    .isISO8601()
    .withMessage("Check-out date must be a valid date")
    .custom((value, { req }) => {
      if (new Date(value) <= new Date(req.body.check_in)) {
        throw new Error("Check-out date must be after check-in date");
      }
      return true;
    }),
  body("total_amount")
    .notEmpty()
    .withMessage("Total amount is required")
    .isNumeric()
    .withMessage("Total amount must be a number")
    .custom((value) => {
      if (value <= 0) {
        throw new Error("Total amount must be greater than 0");
      }
      return true;
    }),
  body("status")
    .optional()
    .isIn([
      "pending_payment",
      "confirmed",
      "checked_in",
      "checked_out",
      "cancelled",
      "expired",
    ])
    .withMessage("Invalid status value"),
];

export const booking_update_validator = [
  body("property_id")
    .optional()
    .isString()
    .withMessage("Property ID must be a string"),
  body("user_id").optional().isString().withMessage("User ID must be a string"),
  body("check_in")
    .optional()
    .isISO8601()
    .withMessage("Check-in date must be a valid date")
    .custom((value) => {
      if (value && new Date(value) < new Date()) {
        throw new Error("Check-in date cannot be in the past");
      }
      return true;
    }),
  body("check_out")
    .optional()
    .isISO8601()
    .withMessage("Check-out date must be a valid date")
    .custom((value, { req }) => {
      if (
        value &&
        req.body.check_in &&
        new Date(value) <= new Date(req.body.check_in)
      ) {
        throw new Error("Check-out date must be after check-in date");
      }
      return true;
    }),
  body("total_amount")
    .optional()
    .isNumeric()
    .withMessage("Total amount must be a number")
    .custom((value) => {
      if (value && value <= 0) {
        throw new Error("Total amount must be greater than 0");
      }
      return true;
    }),
  body("status")
    .optional()
    .isIn([
      "pending_payment",
      "confirmed",
      "checked_in",
      "checked_out",
      "cancelled",
      "expired",
    ])
    .withMessage("Invalid status value"),
];

export const booking_status_update_validator = [
  body("status")
    .notEmpty()
    .withMessage("Status is required")
    .isIn([
      "pending_payment",
      "confirmed",
      "checked_in",
      "checked_out",
      "cancelled",
      "expired",
    ])
    .withMessage("Invalid status value"),
];

export const booking_conflict_check_validator = [
  body("property_id")
    .notEmpty()
    .withMessage("Property ID is required")
    .isString()
    .withMessage("Property ID must be a string"),
  body("check_in")
    .notEmpty()
    .withMessage("Check-in date is required")
    .isISO8601()
    .withMessage("Check-in date must be a valid date"),
  body("check_out")
    .notEmpty()
    .withMessage("Check-out date is required")
    .isISO8601()
    .withMessage("Check-out date must be a valid date")
    .custom((value, { req }) => {
      if (new Date(value) <= new Date(req.body.check_in)) {
        throw new Error("Check-out date must be after check-in date");
      }
      return true;
    }),
];
