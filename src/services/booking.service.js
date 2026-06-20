import mongoose from "mongoose";
import booking_model from "../models/booking.model.js";
import property_model from "../models/property.model.js";
import User from "../models/user.model.js"; // Import User model
import { sendBookingNotificationToHost } from "../socket/socketManager.js";

import { DateTime } from 'luxon';

// Helper: convert a date string/value picked in Syria timezone to UTC for storage
const toSyriaUTC = (dateStr) => {
  return DateTime.fromISO(
    typeof dateStr === 'string' ? dateStr : dateStr.toISOString().split('T')[0],
    { zone: 'Asia/Damascus' }
  )
    .startOf('day')
    .toUTC()
    .toJSDate();
};
// Admin ID for Raahtak management
const RAAHTAK_ADMIN_ID = "6893a527c41904d1918f839f";

// Helper function to get recipient ID based on management plan
const getRecipientId = (property) => {
  const managementPlan = property.management_plan;
  
  switch (managementPlan) {
    case "Host":
      return property.host_id?.toString();
      
    case "Local Partner":
      if (!property.assigned_partner) {
        console.warn(`⚠️ Property ${property._id} has Local Partner plan but no assigned_partner`);
        return property.host_id?.toString(); // Fallback to host
      }
      return property.assigned_partner.toString();
      
    case "Raahtak":
      return RAAHTAK_ADMIN_ID;
      
    default:
      console.warn(`⚠️ Unknown management plan: ${managementPlan}, defaulting to host`);
      return property.host_id?.toString();
  }
};

// Helper function to get recipient role based on management plan
const getRecipientRole = (managementPlan) => {
  switch (managementPlan) {
    case "Host":
      return "host";
    case "Local Partner":
      return "local_partner";
    case "Raahtak":
      return "admin";
    default:
      return "host";
  }
};

// Create a new booking
const create_booking = async (booking_data) => {
  try {
    const { property_id, user_id, check_in, check_out, type } = booking_data;

    if (!property_id || !user_id || !check_in || !check_out) {
      throw new Error("All required fields must be provided");
    }

    const property = await property_model.findById(property_id);
    if (!property) {
      throw new Error("Property not found");
    }

    if (String(property.host_id) === String(user_id)) {
      throw new Error("You cannot book your own property");
    }

    // ✅ Normalize check_in and check_out to Syria midnight in UTC before anything else
    const checkInDate = toSyriaUTC(check_in);
    const checkOutDate = toSyriaUTC(check_out);

    if (checkInDate >= checkOutDate) {
      throw new Error("Check-out date must be after check-in date");
    }

    // ✅ Override booking_data with Syria-normalized UTC dates
    booking_data.check_in = checkInDate;
    booking_data.check_out = checkOutDate;

    // Check for booking conflicts using normalized dates
    const conflicts = await check_booking_conflicts(property_id, checkInDate, checkOutDate);

    if (conflicts) {
      throw new Error("Sorry, this booking slot has already been reserved. Please choose a different time.");
    }

    // Set status to 'confirmed' for manual bookings
    if (type === 'manual') {
      booking_data.status = 'confirmed';
    }

    const booking = await booking_model.create(booking_data);

    // Send notification to appropriate recipient ONLY for manual bookings
    if (type === 'manual') {
      try {
        const guest = await User.findById(user_id).select('fullname email');

        if (!guest) {
          console.warn('Guest user not found for notification');
        } else {
          const recipientId = getRecipientId(property);
          const recipientRole = getRecipientRole(property.management_plan);

          console.log(`📋 Management Plan: ${property.management_plan}`);
          console.log(`👤 Sending notification to: ${recipientRole} (${recipientId})`);

          const notificationData = {
            bookingId: booking._id.toString(),
            propertyId: property._id.toString(),
            hostId: recipientId,
            guestId: user_id.toString(),
            guestName: guest.fullname || 'Guest',
            propertyName: property.title || 'Property',
            checkIn: booking.check_in,
            checkOut: booking.check_out,
            totalAmount: booking.total_price || booking.total_amount || 0,
            guests: booking.guests || booking.number_of_guests || 1,
            recipientRole: recipientRole,
            managementPlan: property.management_plan
          };

          await sendBookingNotificationToHost(notificationData);
          console.log(`✅ Manual booking notification sent to ${recipientRole}`);
        }
      } catch (notificationError) {
        console.error('❌ Failed to send booking notification:', notificationError);
        console.error('Booking created successfully, but notification failed');
      }
    } else {
      console.log('ℹ️ Online booking created - notification will be sent after payment confirmation');
    }

    return booking;

  } catch (error) {
    console.log('Create booking error:', error);
    throw error;
  }
};
// Get all bookings with optional filters
const get_all_bookings = async (filters = {}, page = 1, limit = 10) => {
  const skip = (page - 1) * limit;
  const query = {};

  // Apply filters
  if (filters.user_id) query.user_id = filters.user_id;
  if (filters.property_id) query.property_id = filters.property_id;
  if (filters.status) query.status = filters.status;
  if (filters.check_in) query.check_in = { $gte: new Date(filters.check_in) };
  if (filters.check_out) query.check_out = { $lte: new Date(filters.check_out) };

  const bookings = await booking_model.find(query)
    .sort({ created_at: -1 })
    .skip(skip)
    .limit(limit);

  const total = await booking_model.countDocuments(query);

  return {
    bookings,
    pagination: {
      current_page: page,
      total_pages: Math.ceil(total / limit),
      total_bookings: total,
      per_page: limit
    }
  };
};

// Get booking by ID with property details, host info, and reviews
const get_booking_by_id = async (booking_id) => {
  const booking = await booking_model.aggregate([
    {
      $match: { 
        _id: new mongoose.Types.ObjectId(booking_id) 
      }
    },
    {
      // Join with properties collection
      $lookup: {
        from: "properties", 
        localField: "property_id",
        foreignField: "_id",
        as: "property"
      }
    },
    {
      $unwind: {
        path: "$property",
        preserveNullAndEmptyArrays: true 
      }
    },
    {
      // Join with users collection to get host information
      $lookup: {
        from: "users",
        localField: "property.host_id",
        foreignField: "_id",
        as: "host",
        pipeline: [
          {
            $project: {
              fullname: 1,
              email: 1,
              mobile: 1,
              profile_image: 1
            }
          }
        ]
      }
    },
    {
      $unwind: {
        path: "$host",
        preserveNullAndEmptyArrays: true
      }
    },
    {
      // Join with reviews collection to get property reviews
      $lookup: {
        from: "reviews",
        localField: "property._id",
        foreignField: "property_id",
        as: "reviews",
        pipeline: [
          {
            // Join with users collection to get reviewer information
            $lookup: {
              from: "users",
              localField: "user",
              foreignField: "_id",
              as: "reviewer",
              pipeline: [
                {
                  $project: {
                    fullname: 1,
                    profile_image: 1
                  }
                }
              ]
            }
          },
          {
            $unwind: {
              path: "$reviewer",
              preserveNullAndEmptyArrays: true
            }
          },
          {
            $project: {
              rating: 1,
              comment: 1,
              createdAt: 1,
              updatedAt: 1,
              reviewer: 1
            }
          },
          {
            // Sort reviews by most recent first
            $sort: { createdAt: -1 }
          }
        ]
      }
    },
    {
      // Add computed fields for review statistics
      $addFields: {
        "property.review_stats": {
          total_reviews: { $size: "$reviews" },
          average_rating: {
            $cond: {
              if: { $gt: [{ $size: "$reviews" }, 0] },
              then: {
                $round: [
                  { $avg: "$reviews.rating" },
                  1
                ]
              },
              else: 0
            }
          }
        }
      }
    }
  ]);

  if (!booking || booking.length === 0) {
    throw new Error("Booking not found");
  }

  return booking[0]; 
};

const get_bookings_by_user_id = async ({ user_id, page = 1, limit = 10 }) => {
  const skip = (page - 1) * limit;

  const pipeline = [
    // match user strictly as string (your model stores user_id as String)
   {
  $match: { user_id: new mongoose.Types.ObjectId(user_id) }
}
,
    { $sort: { created_at: -1, _id: -1 } },

    // If property_id is a 24-char hex string, cast to ObjectId for lookup; else leave as-is
    {
      $addFields: {
        property_id_obj: {
          $cond: [
            {
              $and: [
                { $eq: [{ $type: "$property_id" }, "string"] },
                { $eq: [{ $strLenCP: "$property_id" }, 24] },
              ],
            },
            { $toObjectId: "$property_id" },
            "$property_id",
          ],
        },
      },
    },

    // Join property by _id only (as requested)
    {
      $lookup: {
        from: "properties",
        localField: "property_id_obj",
        foreignField: "_id",
        as: "property",
      },
    },
    { $unwind: { path: "$property", preserveNullAndEmptyArrays: true } },

    // Compute (a) whether property exists and (b) pick a single image (first)
    {
      $addFields: {
        property_exists: { $cond: [{ $ifNull: ["$property._id", false] }, true, false] },

        // Choose one image: prefer property.image (single) else first of property.photos[]
        property_image_obj: {
          $let: {
            vars: {
              single: "$property.image",
              photos: { $ifNull: ["$property.photos", []] },
            },
            in: {
              $cond: [
                { $ifNull: ["$$single", false] },
                "$$single",
                {
                  $cond: [
                    { $gt: [{ $size: "$$photos" }, 0] },
                    { $arrayElemAt: ["$$photos", 0] },
                    null,
                  ],
                },
              ],
            },
          },
        },
      },
    },

    // Shape the final property object.
    // If property exists: include _id, title, description, image (single).
    // If missing: include message + echo the original property_id.
    {
      $addFields: {
        property_final: {
          $cond: [
            "$property_exists",
            {
              _id: "$property._id",
              title: "$property.title",
              description: "$property.description",
              image: "$property_image_obj",
              address:"$property.address"
            },
            {
              _id: "$property_id_obj",
              message: "This property is no longer available.",
            },
          ],
        },

        // Optional convenience mirrors (keep if your frontend uses these top-level fields)
        property_title: {
          $cond: ["$property_exists", "$property.title", null],
        },
        property_description: {
          $cond: ["$property_exists", "$property.description", null],
        },
        property_image: "$property_image_obj",
      },
    },

    // Project booking fields + nested property
    {
      $project: {
        _id: 1,
        property_id: 1,
        user_id: 1,
        type: 1,
        check_in: 1,
        check_out: 1,
        total_amount: 1,
        status: 1,
        expires_at: 1,
        created_at: 1,
        updated_at: 1,

        // Top-level mirrors (safe to keep; your frontend already reads these)
        property_title: 1,
        property_description: 1,
        property_image: 1,
       
        // The nested property object with either real data or the "no longer available" message
        property: "$property_final",
      },
    },

    // Pagination + total
    { $facet: { data: [{ $skip: skip }, { $limit: limit }], total: [{ $count: "count" }] } },
  ];

  const [agg] = await booking_model.aggregate(pipeline);
  const rows = agg?.data || [];
  const total = agg?.total?.[0]?.count || 0;

  return {
    bookings: rows,
    pagination: {
      current_page: page,
      total_pages: Math.ceil(total / limit) || 1,
      total_bookings: total,
      per_page: limit,
    },
  };
};


const get_bookings_by_property_id = async (property_id, page = 1, limit = 10) => {
  const skip = (page - 1) * limit;

  const pipeline = [
    // Match bookings by property_id
    {
      $match: { property_id: new mongoose.Types.ObjectId(property_id),status: "confirmed" }
    },
    // Sort newest first
    {
      $sort: { created_at: -1 }
    },
    // Lookup user details
    {
      $lookup: {
        from: "users", // users collection
        localField: "user_id",
        foreignField: "_id",
        as: "user"
      }
    },
    // Flatten the array
    {
      $unwind: {
        path: "$user",
        preserveNullAndEmptyArrays: true // in case user is missing
      }
    },
    // Project: keep all booking fields + only needed user fields
    {
      $project: {
        // all booking fields
        _id: 1,
        property_id: 1,
        user_id: 1,
        created_at: 1,
        // keep everything else from booking doc
        booking: "$$ROOT",
        // selected user fields
        "user._id": 1,
        "user.fullname": 1,
        "user.email": 1,
        "user.profile_image": 1
      }
    },
    // Flatten structure: merge booking + user
    {
      $replaceRoot: {
        newRoot: {
          $mergeObjects: ["$booking", { user: "$user" }]
        }
      }
    },
    // Pagination
    { $skip: skip },
    { $limit: limit }
  ];

  // Fetch bookings
  const bookings = await booking_model.aggregate(pipeline);

  // Count total
  const totalResult = await booking_model.aggregate([
    { $match: { property_id: new mongoose.Types.ObjectId(property_id) } },
    { $count: "total" }
  ]);
  const total = totalResult.length > 0 ? totalResult[0].total : 0;

  return {
    bookings,
    pagination: {
      current_page: page,
      total_pages: Math.ceil(total / limit),
      total_bookings: total,
      per_page: limit
    }
  };
};

// Update booking
const update_booking = async (booking_id, update_data) => {
  // If updating dates, check for conflicts
  if (update_data.check_in || update_data.check_out) {
    const current_booking = await get_booking_by_id(booking_id);
    const check_in = update_data.check_in || current_booking.check_in;
    const check_out = update_data.check_out || current_booking.check_out;
    
    const conflicts = await check_booking_conflicts(
      current_booking.property_id,
      check_in,
      check_out,
      booking_id
    );

    if (conflicts) {
      throw new Error("Updated booking conflicts with existing reservations");
    }
  }

  const booking = await booking_model.findByIdAndUpdate(
    booking_id,
    { ...update_data, updated_at: new Date() },
    { new: true, runValidators: true }
  );
  
  if (!booking) {
    throw new Error("Booking not found");
  }
  
  return booking;
};

// Update booking status
const update_booking_status = async (booking_id, status) => {
  const valid_statuses = ['pending_payment', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'expired'];
  
  if (!valid_statuses.includes(status)) {
    throw new Error("Invalid status");
  }

  const booking = await booking_model.findByIdAndUpdate(
    booking_id,
    { status, updated_at: new Date() },
    { new: true }
  );
  
  if (!booking) {
    throw new Error("Booking not found");
  }
  
  return booking;
};

// Delete booking (soft delete by updating status)
const delete_booking = async (booking_id) => {
  const booking = await booking_model.findByIdAndDelete(
    booking_id
  );
  
  if (!booking) {
    throw new Error("Booking not found");
  }
  
  return booking;
};

// Permanently delete booking
const permanently_delete_booking = async (booking_id) => {
  const booking = await booking_model.findByIdAndDelete(booking_id);
  
  if (!booking) {
    throw new Error("Booking not found");
  }
  
  return booking;
};

// Check for booking conflicts
const check_booking_conflicts = async (property_id, check_in, check_out, exclude_booking_id = null) => {
  try {
    const current_time = new Date();

    // Dates passed here are already normalized to Syria UTC, just cast them
    const newCheckIn = new Date(check_in);
    const newCheckOut = new Date(check_out);

    if (isNaN(newCheckIn.getTime()) || isNaN(newCheckOut.getTime())) {
      throw new Error('Invalid date format provided');
    }

    const query = {
      property_id,
      $and: [
        {
          $or: [
            { status: 'confirmed' },
            {
              status: 'pending_payment',
              expires_at: { $gt: current_time }
            }
          ]
        },
        {
          $and: [
            { check_in: { $lt: newCheckOut } },
            { check_out: { $gt: newCheckIn } }
          ]
        }
      ]
    };

    if (exclude_booking_id) {
      query._id = { $ne: exclude_booking_id };
    }

    console.log('Conflict query:', JSON.stringify(query, null, 2));

    const conflicts = await booking_model.find(query);
    console.log('Found conflicts:', conflicts.length, conflicts);

    return conflicts.length > 0;

  } catch (error) {
    console.error('Booking conflict check failed:', error);
    throw new Error('Unable to verify booking availability: ' + error.message);
  }
};


// Get expired bookings
const get_expired_bookings = async () => {
  const expired_bookings = await booking_model.find({
    status: 'pending_payment',
    expires_at: { $lt: new Date() }
  });
  
  return expired_bookings;
};

// Mark expired bookings
const mark_expired_bookings = async () => {
  const result = await booking_model.updateMany(
    {
      status: 'pending_payment',
      expires_at: { $lt: new Date() }
    },
    {
      status: 'expired',
      updated_at: new Date()
    }
  );
  
  return result;
};

export default {
  create_booking,
  get_all_bookings,
  get_booking_by_id,
  get_bookings_by_user_id,
  get_bookings_by_property_id,
  update_booking,
  update_booking_status,
  delete_booking,
  permanently_delete_booking,
  check_booking_conflicts,
  get_expired_bookings,
  mark_expired_bookings
};