import mongoose from "mongoose";

const property_schema = new mongoose.Schema(
  {
    title: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    i_want_to_rent: {
      type: String,
      enum: ["Apartment", "House", "Room", "Studio", "Villa", "Condo"],
    },
    address: {
      type: String,
      trim: true,
      maxlength: 255,
    },
    coordinates: {
      latitude: {
        type: Number,
      },
      longitude: {
        type: Number,
      },
    },
    ratings: {
      type: Number,
      default: 0,
    },
    reviews: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        rating: { type: Number, min: 1, max: 5, required: true },
        comment: { type: String, trim: true, maxlength: 1000 },
        date: { type: Date, default: Date.now },
      },
    ],
    arrival_instructions: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    basic_properties: {
      bedrooms: {
        type: Number,
        min: 0,
        max: 20,
      },
      beds: {
        type: Number,
        min: 1,
        max: 50,
      },
      bathrooms: {
        type: Number,
        max: 10,
      },
      landArea: {
        type: Number,
      },
      squareFootage: {
        type: Number,
      },
    },
    photos: [
      {
        url: { type: String, required: true },
        public_id: { type: String, required: true },
        thumbnail: { type: String, required: true },
        medium: { type: String, required: true },
        width: { type: Number, required: true },
        height: { type: Number, required: true },
        format: { type: String, required: true },
        bytes: { type: Number, required: true },
      },
    ],
    property_on: {
      floor_number: {
        type: String,
      },
      has_elevator: {
        type: Boolean,
      },
    },
    amenities: {
      indoor: [
        {
          type: String,
          enum: [
            "airConditioner",
            "gasHeating",
            "highCeiling",
            "vacuumSystem",
            "builtInWardrobes",
            "individualHeating",
            "washingMachine",
            "openFireplace",
            "dishwasher",
            "internet",
          ],
        },
      ],
      outdoor: [
        {
          type: String,
          enum: [
            "balcony",
            "garage",
            "parking",
            "basement",
            "playGround",
            "fence",
            "ramp",
            "courtyard",
            "cameras",
            "openCarSpaces",
          ],
        },
      ],
      nearby: [
        {
          type: String,
          enum: [
            "atm",
            "railwayStation",
            "bank",
            "hospital",
            "cafe",
            "carWash",
            "pharmacy",
            "school",
            "grocery",
            "restaurant",
          ],
        },
      ],
    },
    availability: {
      available_from: {
        type: Date,
      },
      available_to: {
        type: Date,
      },

      available_immediately: {
        type: Boolean,
        default: false,
      },
        blocked_dates: [
    {
      start_date: {
        type: Date,
        required: true,
      },
      end_date: {
        type: Date,
        required: true,
      },
      reason: {
        type: String,
        trim: true,
        maxlength: 200,
        default: "Unavailable",
      },
      created_at: {
        type: Date,
        default: Date.now,
      },
    },
  ],
    },
    contact_info: {
      phone_number: {
        type: String,
      },
      preferred_contact_method: {
        type: String,
        enum: ["whatsapp", "raahtak"],
      },
    },
    pricing: {
      base_price: {
        type: Number,
        min: 0,
      },
      guest_price: {
        type: Number,
        min: 0,
      },
    },
    management_plan: {
      type: String,
      enum: ["Host", "Local Partner", "Raahtak"],
    },
    host_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    assigned_partner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    status: {
      type: String,
      enum: ["published", "draft"],
      default: "draft",
    },
    // Progress tracking fields
    last_completed_step: { 
      type: Number,
      default: 0,
      min: 0,
      max: 13,
    },
    completion_percentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    // Workflow fields
    submitted_at: {
      type: Date,
    },
    reviewed_at: {
      type: Date,
    },
    reviewed_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    rejection_reason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    is_deleted: {
      type: Boolean,
      default: false,
    },
    selected_host:{
type: String,
    },
    post_on_behalf: {
      type: Boolean,
      default: false,
    },
    approved_by_host: {
      type: Boolean,
    },
    rejected_by_host: {
      type: Boolean,
    },
    // Admin approval field
    admin_approved: {
      type: Boolean,
      default: true,
    },
    raahtak_verified:{
    type: Boolean,
    default: false,
    },
    glove_management: {
      property_id: { type: mongoose.Schema.Types.ObjectId, ref: "Property" }, // auto-set by controller
      cleaning_status: {
        type: String,
        enum: ["pending", "scheduled", "in_progress", "done"],
        default: "pending",
      },
      key_exchange_status: {
        type: String,
        enum: ["not_ready", "awaiting", "ready", "handed_over"],
        default: "not_ready",
      },
      cleaning_notes: { type: String, trim: true, maxlength: 1000 },
      keys_notes: { type: String, trim: true, maxlength: 1000 },
      updated_by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      updated_at: { type: Date },
    },
  },
  {
    timestamps: true,
  },
  
);

const Property = mongoose.model("Property", property_schema);

export default Property;
