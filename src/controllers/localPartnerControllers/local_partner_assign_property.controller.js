import local_partner_service from "../../services/local_partner.service.js";
import { validationResult } from "express-validator";

/*Get assigned properties */
export const get_assigned_properties = async (req, res) => {
  try {
    const local_partner_id = req.user.id;
    const limit = parseInt(req.query.limit) || 10;
    const skip = parseInt(req.query.skip) || 0;

    // default to assigned_at desc (works for both owned & assigned)
    let sort = { assigned_at: -1 };
    if (req.query.sort) {
      const sort_array = req.query.sort.split("_");
      if (sort_array.length === 2) {
        const field = sort_array[0];
        const order = sort_array[1] === "asc" ? 1 : -1;
        sort = { [field]: order };
      }
    }

    const { properties: assignments, total, totalEarned, activeBookings } =
      await local_partner_service.get_assigned_properties(
        local_partner_id,
        limit,
        skip,
        sort
      );

    res.status(200).json({
      success: true,
      data: { 
        assignments, 
        total, 
        limit, 
        skip,
        totalEarned,
        activeBookings
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch assigned properties.",
      error: error.message,
    });
  }
};

// Get a specific assigned property for a local partner
export const get_assigned_property = async (req, res) => {
  try {
    const local_partner_id = req.user.id;
    const property_id = req.params.property_id || req.query.property_id;

    if (!property_id) {
      return res
        .status(400)
        .json({ success: false, message: "property_id is required" });
    }

    const assignment = await local_partner_service.get_assigned_property_by_id(
      local_partner_id,
      property_id
    );
    console.log(assignment);

    if (!assignment) {
      return res
        .status(404)
        .json({ success: false, message: "Assigned property not found" });
    }

    res.status(200).json({ success: true, data: assignment });
  } catch (error) {
    console.log(error);
    res
      .status(500)
      .json({ success: false, message: error.message || "Server Error" });
  }
};
