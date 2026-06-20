import mongoose from "mongoose";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

const admin_user_schema = new mongoose.Schema(
  {
    fullname: { type: String, required: true, trim: true },
    email: {
      type: String,
      unique: true,
      lowercase: true,
      required: true,
    },
    mobile: {
      type: String,
      match: [/^\d{11}$/, "Mobile number must be 11 digits"],
    },
    password: {
      type: String,
      select: false,
      required: true,
    },
    role: {
      type: String,
      enum: ["admin", "superadmin"],
      default: "admin",
    },
    is_active: { type: Boolean, default: true },
    last_login: { type: Date },
    reset_otp: {
      type: String,
      default: "",
    },
    reset_otp_expire_at: {
      type: Number,
      default: 0,
    },
    otp_verified: {
      type: Boolean,
      default: false,
    },
    permissions: {
      type: [String],
      default: [],
    },
    profile_image: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

// Hashing static
admin_user_schema.statics.hash_password = async function (password) {
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(password, salt);
};

// Compare method
admin_user_schema.methods.compare_password = async function (password) {
  return await bcrypt.compare(password, this.password);
};

// Token generator
admin_user_schema.methods.generate_auth_token = function () {
  return jwt.sign(
    {
      _id: this._id,
      email: this.email,
      role: this.role,
      is_host_verified:this.is_host_verified
    },
    process.env.SECRET_KEY,
    { expiresIn: "24h" }
  );
};

const AdminUser = mongoose.model("AdminUser", admin_user_schema);
export default AdminUser;
