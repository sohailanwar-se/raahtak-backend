import user_model from "../../models/user.model.js";
import userService from "../../services/user.service.js";
import { log_activity } from "../../utils/logger.js";

/* Get Current User Data */
const get_current_user = async (req, res) => {
  try {
    // The user is already attached to req by the auth_middleware
    const user = req.user;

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
      updated_at: user.updatedAt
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

/* Get All Users */
const get_all_users = async (req, res) => {
  try {
    const limit = Math.max(parseInt(req.query.limit, 10) || 10, 1);
    const skip = Math.max(parseInt(req.query.skip, 10) || 0, 0);

    // sort comes like "name_asc" | "email_desc" | "date_desc" | "role_asc" | "properties_desc" | "status_asc"
    const sort_param = (req.query.sort || "date_desc").toLowerCase();
    const [sort_field_raw, sort_order_raw] = sort_param.split("_");
    const sort_order = sort_order_raw === "asc" ? 1 : -1;

    // Map client sort field to DB fields
    // "date" => createdAt; "name" => fullname; "email" => email;
    // "role" => role; "properties" => properties; "status" => status
    const sortFieldMap = {
      date: "createdAt",
      name: "fullname",
      email: "email",
      role: "role",
      properties: "properties",
      status: "status",
    };
    const sortField = sortFieldMap[sort_field_raw] || "createdAt";
    const sort = { [sortField]: sort_order };

    // Filters
    const filter = {};

    // role filter (expects host | guest | local_partner)
    if (req.query.role && typeof req.query.role === "string") {
      filter.role = { $in: [req.query.role] };
    }

    // search filter across fullname, email, and properties (if properties is an array of strings)
    if (req.query.search) {
      const search_regex = new RegExp(req.query.search, "i");
      filter.$or = [
        { fullname: search_regex },
        { email: search_regex },
        // If your schema has `properties: [String]` (titles), this will match any property name
        { properties: { $elemMatch: { $regex: search_regex } } },
      ];
    }

    const users = await user_model
      .find(filter)
      .select("-password")
      .sort(sort)
      .skip(skip)
      .limit(limit);

    const total = await user_model.countDocuments(filter);

    return res.status(200).json({
      limit,
      skip,
      total,
      users,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};


/* Get Users Count */
const get_users_count = async (req, res) => {
  try {
    const total = await user_model.countDocuments();
    return res.status(200).json({ success: true, users_count: total });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

/* Edit user */
const edit_user = async (req, res) => {
  try {
    const user = await user_model.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (req.body.fullname !== undefined) {
      user.fullname = req.body.fullname;
    } else {
      return res.status(400).json({ message: "Fullname is required" });
    }

    await user.save();
    res.json({ message: "User updated successfully", user });
  } catch (error) {
    res.status(500).json({ message: "Server error", error });
  }
};

/* Delete user */
const delete_user = async (req, res) => {
  try {
    const user = await user_model.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    await user_model.findByIdAndDelete(req.params.id);
    res.json({ message: "User deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error", error });
  }
};

/* Toggle block/active user by status */
const toggle_user_block = async (req, res) => {
  try {
    const user = await user_model.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (user.status === "active") {
      user.status = "block";
    } else if (user.status === "block") {
      user.status = "active";
    } else {
      return res.status(400).json({ message: "User status cannot be toggled from current state" });
    }
    await user.save();

    res.json({ message: `User ${user.status === "block" ? "Blocked" : "Activated"} successfully`, user });
  } catch (error) {
    res.status(500).json({ message: "Server error", error });
  }
};


// user change password
const change_user_password = async (req, res) => {
  try {
    const user_id = req.user?._id;
    if (!user_id) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { current_password, new_password } = req.body || {};

    if (!current_password || !new_password) {
      return res.status(400).json({ message: 'current_password, new_password and confirm_password are required' });
    }

    const user = await userService.change_user_password(
      user_id,
      current_password,
      new_password
    );

    // Optional: Invalidate existing refresh tokens for this admin
    // await refresh_token_model.deleteMany({ admin_id });

    // Activity log
    await log_activity({
      actor_id: user._id,
      actor_type: 'User',
      action: 'change_password',
      details: { masked: true }, // don’t log plaintext
      req,
    });

    return res.status(200).json({
      message: 'Password updated successfully',
      success: true,
      user: user,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message });
  }
};



// user profile image upload

const upload_profile_image = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No image file provided" });
    }

    const user_id = req.user?._id;
    if (!user_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const profile_image_url = req.file.path;
    const updated_user = await userService.update_user_profile_image(user_id, profile_image_url);

    // Log activity
    await log_activity({
      actor_id: user_id,
      actor_type: "User",
      action: "update_profile_image",
      details: { profile_image_url },
      req,
    });

    return res.status(200).json({
      success: true,
      message: "Profile image updated successfully",
      user: {
        id: updated_user._id,
        fullname: updated_user.fullname,
        email: updated_user.email,
        profile_image: updated_user.profile_image,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
const get_user_profile_image = async (req, res) => {
  try {
    const user_id = req.user?._id;
    if (!user_id) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = await user_model.findById(user_id)
    if (!user) {
      return res.status(404).json({ message: "user not found" });
    }

    const profile_image = user.profile_image;

    return res.status(200).json({
      success: true,
      message: "Profile image updated successfully",
      profile_image: profile_image
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

export default {
  get_all_users,
  get_users_count,
  edit_user,
  delete_user,
  toggle_user_block,
  get_current_user,
  change_user_password,
  upload_profile_image,
  get_user_profile_image
};
