import express from "express";
import booking_controller from "../../controllers/bookingControllers/booking.controller.js";
import { 
  booking_create_validator,
  booking_update_validator,
  booking_status_update_validator,
} from "../../validators/booking.validator.js";
import auth_middleware from "../../Middlewares/authMiddleware.js";

const router = express.Router();

// Create a new booking
router.post(
  "/create",
  booking_create_validator,
  auth_middleware.auth_user,
  booking_controller.create_booking
);

// Get all bookings with optional filters and pagination
// Query params: page, limit, user_id, property_id, status, check_in, check_out
router.get("/", booking_controller.get_all_bookings);

// Get bookings by user ID
router.get("/user/:user_id", booking_controller.get_user_bookings);

// Get bookings by property ID
router.get("/property/:id", booking_controller.get_property_bookings);

// Check for booking conflicts
// Query params: property_id, check_in, check_out
router.get("/conflicts/check", booking_controller.check_booking_conflicts);

// Check for booking conflicts when updating (excludes current booking)
router.get("/:booking_id/conflicts/check", booking_controller.check_booking_conflicts);

// Get expired bookings
router.get("/status/expired", booking_controller.get_expired_bookings);

// Mark expired bookings
router.patch("/status/mark-expired", booking_controller.mark_expired_bookings);

// Update booking status only
router.patch("/:id/status", booking_status_update_validator, booking_controller.update_booking_status);

// Update booking
router.put("/:id", booking_update_validator, booking_controller.update_booking);

// Delete booking (soft delete - sets status to cancelled)
router.delete("/:id", booking_controller.delete_booking);

// Permanently delete booking
router.delete("/:id/permanent", booking_controller.permanently_delete_booking);

// ✅ This must be LAST to avoid conflicts
router.get("/:id", booking_controller.get_booking_by_id);

export default router;
