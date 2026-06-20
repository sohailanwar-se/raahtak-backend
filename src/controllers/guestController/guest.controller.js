import guest_service from "../../services/guest.service.js";
import { validationResult } from "express-validator";

const get_all_guests = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const skip = parseInt(req.query.skip) || 0;
    const { guests, total } = await guest_service.get_all_guests(limit, skip);
    res.status(200).json({
      success: true,
      data: {
        guests,
        total,
        limit,
        skip,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch guests.",
      error: error.message,
    });
  }
};

const update_guest = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const guest = await guest_service.update_guest(req.params.id, req.body);
    if (!guest) {
      return res
        .status(404)
        .json({ success: false, message: "Guest not found." });
    }
    res.status(200).json({
      success: true,
      message: "Guest updated successfully.",
      data: guest,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to update guest.",
      error: error.message,
    });
  }
};

const delete_guest = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const guest = await guest_service.delete_guest(req.params.id);
    if (!guest) {
      return res
        .status(404)
        .json({ success: false, message: "Guest not found." });
    }
    res
      .status(200)
      .json({ success: true, message: "Guest deleted successfully." });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to delete guest.",
      error: error.message,
    });
  }
};

export default {
  get_all_guests,
  update_guest,
  delete_guest,
};