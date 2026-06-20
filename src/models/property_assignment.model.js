import mongoose from "mongoose";

const property_assignment_schema = new mongoose.Schema(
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
      ref: "Property", // Assuming you have a Property model
      required: true,
    },
    status: {
      type: String,
      enum: ["active", "inactive", "suspended"],
      default: "active",
    },
    assigned_at: {
      type: Date,
      default: Date.now,
    },
    invitation_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LocalPartnerInvitation",
      required: true,
    },
    property_title: {
      type: String,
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
    notes: {
      type: String,
      maxlength: 1000,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

// Index for efficient queries
property_assignment_schema.index({
  host_id: 1,
  local_partner_id: 1,
});
property_assignment_schema.index({
  local_partner_id: 1,
  status: 1,
});
property_assignment_schema.index({
  property_id: 1,
  status: 1,
});
property_assignment_schema.index({
  host_id: 1,
  property_id: 1,
});

// Compound index to ensure unique active assignments
property_assignment_schema.index(
  {
    host_id: 1,
    local_partner_id: 1,
    property_id: 1,
    status: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      status: "active",
    },
  }
);

const PropertyAssignment = mongoose.model(
  "PropertyAssignment",
  property_assignment_schema
);

export default PropertyAssignment;
