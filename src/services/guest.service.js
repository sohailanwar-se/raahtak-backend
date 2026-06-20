import User from "../models/user.model.js";

  /**
   * Get all guests with pagination.
   */
  const get_all_guests = async (limit, skip)=> {
    const filter = { role: { $in: ["guest"], $nin: ["host"] } };
    const guests = await User.find(filter)
      .select("-password")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
    const total = await User.countDocuments(filter);
    return { guests, total };
  }

  /**
   * Update a guest by ID.
   */
  const update_guest = async (guest_id, update_data) =>{
    return await User.findByIdAndUpdate(guest_id, { $set: update_data }, { new: true }).select("-password");
  }

  /**
   * Delete a guest by ID.
   */
  const delete_guest = async (guest_id) =>{
    return await User.findByIdAndDelete(guest_id).select("-password");
  }

  export default{
    get_all_guests,
    update_guest,
    delete_guest
  }