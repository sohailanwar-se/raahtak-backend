import mongoose from "mongoose";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

const user_schema = new mongoose.Schema(
  {
    fullname: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      match: /.+\@.+\..+/
    },
    mobile: {
      type: String,
      trim: true,
    },
    password: {
      type: String,
      required: true
    },
    role: {
      type: [String],
      enum: ["guest", "host", "local_partner",],
      default: ["guest"],
    },
    status: {
      type: String,
      enum: ["pending", "active", "block"],
      default: "active",
    },
    preferred_language: {
      type: String,
      enum: ["en", "ar", "fr"],
      default: "en",
    },
    email_verified: {
      type: Boolean,
      default: false,
    },
    approved: {  // New approval status field
      type: Boolean,
      default: false
    },
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    email_verification_token: {
      type: String,
      default: ""
    },
    reset_token_expire_at: {
      type: Number,
      default: 0
    },
    reset_otp: {
      type: String,
      default: ""
    },
    reset_otp_expire_at: {
      type: Number,
      default: 0
    },
    otp_verified: {
      type: Boolean,
      default: false
    },
    mfa_enabled: {
      type: Boolean,
      default: false
    },
    is_host_verified: {
      type: Boolean,
      default: true
    },
    is_local_partner_verified: {
      type: Boolean,
      default: true
    },

    host_verification_step: {
      type: String,
      enum: ["none", "self_certified", "admin_approved", "admin_reject"],
      default: "none",
    },
    is_local_partner_verified: {
      type: Boolean,
      default: true
    },

    local_partner_verification_step: {
      type: String,
      enum: ["none", "self_certified", "admin_approved"],
      default: "none",
    },
    profile_image: {
      type: String,
      default: "",
    },
    host_verification_docs: [{
      type: {
        type: String,
        enum: ["id", "property_proof", "attestation"]
      },
      url: String,
      uploaded_at: {
        type: Date,
        default: Date.now
      }
    }],
    verification_metadata: {
      submitted_at: Date,
      approved_by: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AdminUser'
      },
      approved_at: Date,
      rejection_reason: String,
      rejected_by: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AdminUser'
      },
      rejected_at: Date
    },
    payment_method_verified: {
      type: Boolean,
      default: false
    },
    chat_id: {
      type: String,
      default: null
    },
    wallet_balance: {
      type: Number,
      default: 0
    },
    is_deleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
  }
);

// Pre-save middleware for role constraints
user_schema.pre("save", function (next) {
  const roles = this.role;

  // Only allow "guest", "host", "local_partner"
  const allowedRoles = ["guest", "host", "local_partner"];
  const invalidRoles = roles.filter(r => !allowedRoles.includes(r));
  if (invalidRoles.length > 0) {
    throw new Error(`Invalid roles: ${invalidRoles.join(", ")}`);
  }

  // If both "local_partner" and "host" are present, throw error
  if (roles.includes("local_partner") && roles.includes("host")) {
    throw new Error("A user cannot have both 'local_partner' and 'host' roles at the same time.");
  }

  // If no roles, default to guest
  if (!roles || roles.length === 0) {
    this.role = ["guest"];
  }

  // Prevent duplicate roles
  this.role = [...new Set(this.role)];

  next();
});

// Add host role method
user_schema.statics.add_host_role = async function (user_id) {
  const user = await this.findById(user_id);
  if (!user) throw new Error("User not found");

  if (user.role.includes("local_partner")) {
    throw new Error("Cannot add 'host' role to a local_partner user.");
  }

  if (!user.role.includes("host")) {
    user.role.push("host");
    user.is_host_verified===true;
    await user.save();
  }
  return user;
};

// Add local_partner role method
user_schema.statics.add_local_partner_role = async function (user_id) {
  const user = await this.findById(user_id);
  if (!user) throw new Error("User not found");

  if (user.role.includes("host")) {
    throw new Error("Cannot become a local_partner while being a host.");
  }

  if (!user.role.includes("local_partner")) {
    user.role.push("local_partner");
    user.is_local_partner_verified === true;
    await user.save();
  }
  return user;
};

// Password hashing
user_schema.statics.hash_password = async function (password) {
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(password, salt);
};

// Password comparison
user_schema.methods.compare_password = async function (password) {
  return await bcrypt.compare(password, this.password);
};

// JWT token generation
user_schema.methods.generate_auth_token = function () {
  return jwt.sign(
    {
      _id: this._id,
      email: this.email,
      role: this.role,
      approved: this.approved,
      is_host_verified: this.is_host_verified,
      is_local_partner_verified: this.is_local_partner_verified
    },
    process.env.SECRET_KEY,
    { expiresIn: "24h" }
  );
};

// Verification status check
user_schema.methods.check_verification_status = function () {
  return {
    is_verified: this.is_host_verified,
    is_approved: this.approved,
    current_step: this.host_verification_step,
    docs_submitted: this.host_verification_docs.length
  };
};

user_schema.methods.generate_refresh_token = function () {
  return jwt.sign(
    {
      _id: this._id,
      email: this.email,
      role: this.role,
      approved: this.approved,
      is_host_verified: this.is_host_verified,
      is_local_partner_verified: this.is_local_partner_verified,
    },
    process.env.REFRESH_SECRET_KEY,
    { expiresIn: "7d" }
  );
};
const User = mongoose.model("User", user_schema);
export default User;