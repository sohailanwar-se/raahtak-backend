import { body, param } from "express-validator";

export const validate_host_approval = [
  param("id")
    .notEmpty().withMessage("Host ID is required")
    .isMongoId().withMessage("Invalid host ID format")
];