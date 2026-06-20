// controllers/booking.controller.js
import booking_service from "../../services/booking.service.js";
import { validationResult } from "express-validator";
import { log_activity } from "../../utils/logger.js";

/* Create Booking */
export const create_booking = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {

    const { property_id, check_in, check_out,total_amount ,type} = req.body;
    const  user_id = req.user?.id 
    const booking_data = {
      property_id,
      type,
      user_id,
        check_in,
        check_out,
        total_amount
    };
     if (req.user && req.user.status === "block") {
      return res.status(403).json({
        success: false,
        message: "Your account is blocked. Please contact support.",
      });
    }
     
    const booking = await booking_service.create_booking(booking_data);
if(!booking){
  return res.status(401).json({
    success:false,
    message:'Booking have existing reservations please try other dates.'
  })
}

    // Log activity
    await log_activity({
      actor_id: req.user?.id || booking.user_id,
      actor_type: "User",
      action: "create_booking",
      details: { 
        booking_id: booking._id,
        property_id: booking.property_id,
        check_in: booking.check_in,
        check_out: booking.check_out
      },
      req,
    });

    return res.status(201).json({
      success: true,
      message: "Booking created successfully",
      booking: {
        id: booking._id,
        property_id: booking.property_id,
        user_id: booking.user_id,
        check_in: booking.check_in,
        check_out: booking.check_out,
        total_amount: booking.total_amount,
        status: booking.status,
        expires_at: booking.expires_at,
        created_at: booking.created_at
      }
    });
  } catch (error) {
    return res.status(500).json({ 
      success: false,
      message: error.message 
    });
  }
};

/* Get All Bookings */
const get_all_bookings = async (req, res) => {
  try {
    const { page = 1, limit = 10, ...filters } = req.query;
    
    const result = await booking_service.get_all_bookings(
      filters,
      parseInt(page),
      parseInt(limit)
    );
    
    return res.status(200).json({
      success: true,
      message: "Bookings retrieved successfully",
      bookings: result.bookings,
      pagination: result.pagination
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* Get Booking By ID */
const get_booking_by_id = async (req, res) => {
  try {
    const { id } = req.params;
    const booking = await booking_service.get_booking_by_id(id);
    
    return res.status(200).json({
      success: true,
      message: "Booking retrieved successfully",
      booking
    });
  } catch (error) {
    const status_code = error.message.includes("not found") ? 404 : 500;
    return res.status(status_code).json({
      success: false,
      message: error.message
    });
  }
};


const get_user_bookings = async (req, res) => {
  try {
    const { user_id } = req.params;
    const { page = 1, limit = 10 } = req.query;

    const result = await booking_service.get_bookings_by_user_id({
      user_id,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });

    return res.status(200).json({
      success: true,
      message: "User bookings retrieved successfully",
      bookings: result.bookings,
      pagination: result.pagination,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Internal server error",
    });
  }
};

/* Get Property Bookings */
const get_property_bookings = async (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, limit = 10 } = req.query;
    
    const result = await booking_service.get_bookings_by_property_id(
      id,
      parseInt(page),
      parseInt(limit)
    );
    
    return res.status(200).json({
      success: true,
      message: "Property bookings retrieved successfully",
      bookings: result.bookings,
      pagination: result.pagination
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* Update Booking */
const update_booking = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { id } = req.params;
    const update_data = req.body;
    
    const booking = await booking_service.update_booking(id, update_data);

    // Log activity
    await log_activity({
      actor_id: req.user?.id || booking.user_id,
      actor_type: "User",
      action: "update_booking",
      details: { 
        booking_id: booking._id,
        updated_fields: Object.keys(update_data)
      },
      req,
    });
    
    return res.status(200).json({
      success: true,
      message: "Booking updated successfully",
      booking
    });
  } catch (error) {
    const status_code = error.message.includes("not found") ? 404 : 
                       error.message.includes("conflicts") ? 409 : 500;
    return res.status(status_code).json({
      success: false,
      message: error.message
    });
  }
};

/* Update Booking Status */
const update_booking_status = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { id } = req.params;
    const { status } = req.body;
    
    const booking = await booking_service.update_booking_status(id, status);

    // Log activity
    await log_activity({
      actor_id: req.user?.id || booking.user_id,
      actor_type: "User",
      action: "update_booking_status",
      details: { 
        booking_id: booking._id,
        new_status: status
      },
      req,
    });
    
    return res.status(200).json({
      success: true,
      message: "Booking status updated successfully",
      booking
    });
  } catch (error) {
    const status_code = error.message.includes("not found") ? 404 : 
                       error.message.includes("Invalid status") ? 400 : 500;
    return res.status(status_code).json({
      success: false,
      message: error.message
    });
  }
};

/* Delete Booking (Soft Delete) */
const delete_booking = async (req, res) => {
  try {
    const { id } = req.params;
    const booking = await booking_service.delete_booking(id);

    // Log activity
    await log_activity({
      actor_id: req.user?.id || booking.user_id,
      actor_type: "User",
      action: "cancel_booking",
      details: { 
        booking_id: booking._id
      },
      req,
    });
    
    return res.status(200).json({
      success: true,
      message: "Booking cancelled successfully",
      booking
    });
  } catch (error) {
    const status_code = error.message.includes("not found") ? 404 : 500;
    return res.status(status_code).json({
      success: false,
      message: error.message
    });
  }
};

/* Permanently Delete Booking */
const permanently_delete_booking = async (req, res) => {
  try {
    const { id } = req.params;
    const booking = await booking_service.permanently_delete_booking(id);

    // Log activity
    await log_activity({
      actor_id: req.user?.id,
      actor_type: "Admin",
      action: "permanently_delete_booking",
      details: { 
        booking_id: booking._id
      },
      req,
    });
    
    return res.status(200).json({
      success: true,
      message: "Booking permanently deleted successfully",
      booking
    });
  } catch (error) {
    const status_code = error.message.includes("not found") ? 404 : 500;
    return res.status(status_code).json({
      success: false,
      message: error.message
    });
  }
};

/* Check Booking Conflicts */
const check_booking_conflicts = async (req, res) => {
  try {
    const { property_id, check_in, check_out } = req.query;
    const { booking_id } = req.params; // optional for updates
    
    if (!property_id || !check_in || !check_out) {
      return res.status(400).json({
        success: false,
        message: "property_id, check_in, and check_out are required"
      });
    }

    const conflicts = await booking_service.check_booking_conflicts(
      property_id,
      check_in,
      check_out,
      booking_id
    );
    
    return res.status(200).json({
      success: true,
      message: conflicts ? "Conflicts found" : "No conflicts found",
      has_conflicts: !!conflicts,
      conflicts: conflicts || []
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* Get Expired Bookings */
const get_expired_bookings = async (req, res) => {
  try {
    const expired_bookings = await booking_service.get_expired_bookings();
    
    return res.status(200).json({
      success: true,
      message: "Expired bookings retrieved successfully",
      bookings: expired_bookings,
      count: expired_bookings.length
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/* Mark Expired Bookings */
const mark_expired_bookings = async (req, res) => {
  try {
    const result = await booking_service.mark_expired_bookings();
    
    return res.status(200).json({
      success: true,
      message: `${result.modifiedCount} bookings marked as expired`,
      data: {
        matched: result.matchedCount,
        modified: result.modifiedCount
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

export default {
  create_booking,
  get_all_bookings,
  get_booking_by_id,
  get_user_bookings,
  get_property_bookings,
  update_booking,
  update_booking_status,
  delete_booking,
  permanently_delete_booking,
  check_booking_conflicts,
  get_expired_bookings,
  mark_expired_bookings,
};