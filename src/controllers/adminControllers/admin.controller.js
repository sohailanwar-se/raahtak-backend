import { validationResult } from "express-validator";
import admin_model from "../../models/admin.model.js";
import Property from "../../models/property.model.js";
import admin_service from "../../services/admin.service.js";
import { log_activity } from "../../utils/logger.js";
import User from "../../models/user.model.js";

/* Get All Admins */
const get_all_admins = async (req, res) => {
  try {
    const admins = await admin_model.find().select("-password");
    return res.status(200).json(admins);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

/* Get Current Admin */
const get_current_admin = async (req, res) => {
  try {
    const admin_id = req.admin?._id;
    if (!admin_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    const admin = await admin_model.findById(admin_id).select("-password");
    if (!admin) {
      return res.status(404).json({ message: "Admin not found" });
    }
    return res.status(200).json(admin);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

// Update Admin 
const update_admin = async (req, res) => {
  try {
    const admin_id = req.admin?._id;
    if (!admin_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { fullname, mobile, permissions, is_active, profile_image } = req.body;
    const update_data = { fullname, mobile, permissions, is_active, profile_image };

    // Remove undefined fields
    Object.keys(update_data).forEach(key =>
      update_data[key] === undefined && delete update_data[key]
    );

    if (Object.keys(update_data).length === 0) {
      return res.status(400).json({ message: "No updates provided" });
    }

    const updated_admin = await admin_service.update_admin_profile(admin_id, update_data);

    // Log activity
    await log_activity({
      actor_id: admin_id,
      actor_type: "Admin",
      action: "update_admin",
      details: { updated_fields: Object.keys(update_data) },
      req,
    });

    return res.status(200).json({
      message: "Admin updated successfully",
      admin: updated_admin,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

const getAdminPayments = async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    // Extract admin ID from authenticated user
    const admin_id = req.admin?._id;

    if (!admin_id) {
      return res.status(401).json({
        success: false,
        message: 'Admin authentication required'
      });
    }

    // Extract query parameters with defaults
    const {
      page = '0',
      pageSize = '25',
      sortField = 'createdAt',
      sortOrder = 'desc',
      // Filters
      status,           // 'pending', 'paid', 'failed', 'cancelled'
      paymentMethod,    // 'manual', 'stripe', 'paypal'
      guestName,        // Search by guest name
      hostName,         // Search by host name
      startDate,
      endDate,
      currency,
      minAmount,
      maxAmount
    } = req.query;

    // Parse and validate pagination parameters
    const parsedPage = parseInt(page);
    const parsedPageSize = parseInt(pageSize);

    if (parsedPage < 0) {
      return res.status(400).json({
        success: false,
        message: 'Page number must be 0 or greater'
      });
    }

    if (parsedPageSize < 1 || parsedPageSize > 100) {
      return res.status(400).json({
        success: false,
        message: 'Page size must be between 1 and 100'
      });
    }

    // Validate sort order
    if (!['asc', 'desc'].includes(sortOrder)) {
      return res.status(400).json({
        success: false,
        message: 'Sort order must be either "asc" or "desc"'
      });
    }

    // Validate date formats if provided
    if (startDate && !isValidDate(startDate)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid start date format. Use YYYY-MM-DD'
      });
    }

    if (endDate && !isValidDate(endDate)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid end date format. Use YYYY-MM-DD'
      });
    }

    // Build options object with all filters
    const options = {
      page: parsedPage,
      pageSize: parsedPageSize,
      sortField,
      sortOrder,
      // Pass all filters to service
      ...(status && { status }),
      ...(paymentMethod && { paymentMethod }),
      ...(guestName && { guestName }),
      ...(hostName && { hostName }),
      ...(startDate && { startDate }),
      ...(endDate && { endDate }),
      ...(currency && { currency }),
      ...(minAmount && { minAmount: parseFloat(minAmount) }),
      ...(maxAmount && { maxAmount: parseFloat(maxAmount) })
    };

    // Call the service
    const result = await admin_service.admin_payments(admin_id, options);

    // Handle service errors
    if (!result.success) {
      return res.status(500).json({
        success: false,
        message: result.message,
        error: result.error
      });
    }

    // Success response
    return res.status(200).json({
      success: true,
      message: result.message,
      rows: result.rows,
      rowCount: result.rowCount,
      pagination: result.data.pagination,
      statistics: result.data.statistics,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Controller error in getAdminPayments:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
    });
  }
};

// Helper function to validate date format
function isValidDate(dateString) {
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateString)) return false;
  const date = new Date(dateString);
  return date instanceof Date && !isNaN(date);
}


const appprove_payment = async (req, res) => {
  try {
    const admin_id = req.admin?._id;
    if (!admin_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ message: "Payment ID is required" });
    }

    const result = await admin_service.approve_payment(admin_id, id);
    if (!result.success) {
      return res.status(400).json({ message: result.message });
    }

    // Log activity
    await log_activity({
      actor_id: admin_id,
      actor_type: "Admin",
      action: "approve_payment",
      details: { id },
      req,
    });

    return res.status(200).json({
      success: true,
      message: "Payment approved successfully",
      payment: result.payment,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

const reject_payment = async (req, res) => {
  try {
    const admin_id = req.admin?._id;
    if (!admin_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ message: "Payment ID is required" });
    }

    const result = await admin_service.reject_payment(admin_id, id);
    if (!result.success) {
      return res.status(400).json({ message: result.message });
    }

    // Log activity
    await log_activity({
      actor_id: admin_id,
      actor_type: "Admin",
      action: "reject_payment",
      details: { id },
      req,
    });

    return res.status(200).json({
      success: true,
      message: "Payment rejected successfully",
      payment: result.payment,
    });
  }
  catch (error) {
    return res.status(500).json({ error: error.message });
  }

}
export const adminUpdateGloveManagement = async (req, res) => {
  try {
    const propertyId = req.params.id;
    console.log(propertyId);

    const { cleaning_status, key_exchange_status } = req.body;
    const adminId = req.admin?.id; // assuming middleware attaches admin object
    const adminRole = req.admin?.role; // e.g., "admin", "host", "local-partner"

    // 1. Validate propertyId
    if (!propertyId || !propertyId.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({ success: false, message: "Invalid property ID" });
    }

    // 2. Find property
    const property = await Property.findById(propertyId);
    if (!property) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    // 3. Check management_plan + permissions
    if (!(property.management_plan === "Raahtak" && adminRole?.includes("admin"))) {
      return res.status(403).json({
        success: false,
        message: "admin can edit the that",
      });
    }

    // 4. Build update object (only include provided fields)
    const updateFields = {};
    if (cleaning_status) {
      if (!["pending", "scheduled", "in_progress", "done"].includes(cleaning_status)) {
        return res.status(400).json({ success: false, message: "Invalid cleaning_status" });
      }
      updateFields["glove_management.cleaning_status"] = cleaning_status;
    }
    console.log(updateFields);

    if (key_exchange_status) {
      if (!["not_ready", "awaiting", "ready", "handed_over"].includes(key_exchange_status)) {
        return res.status(400).json({ success: false, message: "Invalid key_exchange_status" });
      }
      updateFields["glove_management.key_exchange_status"] = key_exchange_status;
    }

    if (Object.keys(updateFields).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid glove management fields provided",
      });
    }

    // 5. Update tracking info
    updateFields["glove_management.updated_by"] = adminId;
    updateFields["glove_management.updated_at"] = new Date();

    // 6. Perform update
    const updatedProperty = await Property.findByIdAndUpdate(
      propertyId,
      { $set: updateFields },
      { new: true }
    );

    return res.status(200).json({
      success: true,
      message: "Glove management fields updated successfully",
      data: updatedProperty,
    });
  } catch (error) {
    console.error("Update glove management error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const get_current_user = async (req, res) => {
  try {
    // The user is already attached to req by the auth_middleware
    const userId = req.params.id;
    const admin = req.admin._id;
    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized"
      });
    }
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }
    // Return user data without password
    const user_data = {
      _id: user._id,
      fullname: user.fullname,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      profile_image: user.profile_image,
      is_host_verified: user.is_host_verified,
      is_local_partner_verified: user.is_local_partner_verified,
      status: user.status,
      created_at: user.createdAt,
      updated_at: user.updatedAt,
      rating: user.rating,

    };

    return res.status(200).json({
      success: true,
      message: "Current user data retrieved successfully",
      user: user_data
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

const delete_user_by_admin = async (req, res) => {
  try {
    const admin_id = req.admin._id;
    if (!admin_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    user.is_deleted = true;
    user.status = "block";
    await user.save();
    res.status(200).json({ success: true, message: "User deleted successfully", user });
  } catch (error) {
    res.status(500).json({ message: "Server error", error });
  }
};
const restore_user_by_admin = async (req, res) => {
  try {
    const admin_id = req.admin._id;
    if (!admin_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });



    user.is_deleted = false;
    user.status = "active";

    await user.save();
    res.status(200).json({ success: true, message: "User restored successfully", user });
  } catch (error) {
    res.status(500).json({ message: "Server error", error });
  }
};

 const updateRahtakVerification = async (req, res) => {
  try {
    const propertyId = req.params.id;
    const { raahtak_verified } = req.body;
    const adminId = req.admin?._id;

    if (typeof raahtak_verified !== "boolean") {
      return res.status(400).json({ success: false, message: "raahtak_verified must be a boolean" });
    }
    const property = await Property.findById(propertyId);
    if (!property) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }
    property.raahtak_verified = raahtak_verified;

    await property.save();
    return res.status(200).json({ success: true, message: "Raahtak verification updated successfully", data: property });
  } catch (error) {
    console.error("Update raahtak verification error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export default {
  get_current_user,
  updateRahtakVerification,
  delete_user_by_admin,
  restore_user_by_admin,
  get_all_admins,
  get_current_admin,
  update_admin,
  getAdminPayments,
  appprove_payment,
  reject_payment,
  adminUpdateGloveManagement
};
