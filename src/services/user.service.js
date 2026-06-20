import user_model from "../models/user.model.js";
import bcrypt from "bcrypt";
const create_user = async ({ fullname, email, mobile, password, profile_image, role }) => {
  // Input validation
  if (!fullname || !email || !password) {
    throw new Error("Fullname, email, and password are required");
  }

  try {
    // Check for existing user by email
    const existing_user = await user_model.findOne({ email });
    if (existing_user) {
      throw new Error("User already exists with this email");
    }

    // Hash the password
    const hashed_password = await user_model.hash_password(password);

    // Validate role
    let user_role = ["guest"];
    const allowed_roles = ["guest", "host", "local_partner", "admin"];
    if (role) {
      if (Array.isArray(role)) {
        user_role = role.filter(r => allowed_roles.includes(r));
        if (user_role.length === 0) user_role = ["guest"];
      } else if (allowed_roles.includes(role)) {
        user_role.push(role);
      }
    }

    const user = await user_model.create({
      fullname,
      email,
      mobile,
      password: hashed_password,
      profile_image,
      role: user_role,
    });

    return user;
  } catch (error) {
    throw new Error("Error creating user: " + error.message);
  }
};

const get_users_count = async (filter = {}) => {
  return await user_model.countDocuments(filter);
};

const verifyUserEmailService = async (email, token) => {
  try {
    const isEmail = await user_model.findOne({
      email: email,
    });
    if (isEmail.email_verified) {
      throw new Error("Email is already verified.");
    }

    const user = await user_model.findOne({
      email: email,
      email_verification_token: { $in: [token] }
    });

    if (!user) {
      throw new Error("Invalid or expired token.");
    }


    if (user.reset_token_expire_at < Date.now()) {
      throw new Error("Token expired");
    }

    user.email_verified = true;
    user.email_verification_token = "";
    user.reset_token_expire_at = 0;
    await user.save();

    return user;

  } catch (error) {

    throw new Error(error.message);
  }
};


const assign_guest_and_host = async (user_id) => {
  try {
    const user = await user_model.add_host_role(user_id);
    return user;
  } catch (error) {
    throw new Error("Error assigning guest and host roles: " + error.message);
  }
};

const assign_guest_and_local_partner = async (user_id) => {
  try {
    const user = await user_model.add_local_partner_role(user_id);
    return user;
  } catch (error) {
    throw new Error("Error upgrading to local_partner: " + error.message);
  }
};
async function change_user_password(user_id, current_password, new_password) {
  const user = await user_model
    .findById(user_id)
    .select('+password'); // make sure password is selectable

  if (!user) {
    const err = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  const match = await bcrypt.compare(current_password, user.password || '');
  if (!match) {
    const err = new Error('Current password is incorrect');
    err.statusCode = 400;
    throw err;
  }

  if (current_password === new_password) {
    const err = new Error('New password must be different from current password');
    err.statusCode = 400;
    throw err;
  }

  const hashed = await bcrypt.hash(new_password, 10);
  user.password = hashed;
  await user.save();

  return { _id: user._id, fullname: user.fullname, email: user.email };
}


const update_user_profile_image = async (user_id, profile_image_url) => {
  const user = await user_model.findByIdAndUpdate(
    user_id,
    { profile_image: profile_image_url },
    { new: true }
  ).select("-password");

  if (!user) {
    throw new Error("Admin not found");
  }

  return user;
};
export default {
  create_user, get_users_count,
  assign_guest_and_host,
  assign_guest_and_local_partner,
  verifyUserEmailService,
  change_user_password,
  update_user_profile_image
};