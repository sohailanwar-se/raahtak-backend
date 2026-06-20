import mongoose from "mongoose";

const local_partner_invitation_schema = new mongoose.Schema(
  {
    host_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    local_partner_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    property_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Property", // Update to your actual property model name if different
      required: true,
    },
    property_title: {
      type: String,
    },
    invitation_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LocalPartnerInvitation",
      required: false,
    },
    message: {
      type: String,
      maxlength: 500,
      trim: true,
      default: "",
    },
    permissions: {
      type: [String],
      enum: [
        "view",
        "manage_bookings",
        "manage_guests",
        "maintenance",
        "full_access",
        "can_edit",
        "can_delete",
      ],
      default: ["view", "manage_bookings"],
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined"],
      default: "pending",
    },
    responded_at: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Index for efficient queries
local_partner_invitation_schema.index({ host_id: 1, local_partner_id: 1 });
local_partner_invitation_schema.index({ local_partner_id: 1, status: 1 });
local_partner_invitation_schema.index({ host_id: 1, status: 1 });

const LocalPartnerInvitation = mongoose.model(
  "LocalPartnerInvitation",
  local_partner_invitation_schema
);

export default LocalPartnerInvitation;
