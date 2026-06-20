import User from "../models/user.model.js";
import LocalPartnerInvitation from "../models/local_partner_invitation.model.js";
import PropertyAssignment from "../models/property_assignment.model.js";
import Property from "../models/property.model.js";
import Payment from "../models/payment.model.js";
import Booking from "../models/booking.model.js";

import mongoose from "mongoose";

const get_all_local_partners = async (limit, skip) => {
  const local_partners = await User.find({
    role: {
      $in: ["local_partner"],
    },
  })
    .select("-password -reset_otp -reset_otp_expire_at")
    .limit(limit)
    .skip(skip)
    .sort({
      createdAt: -1,
    });

  const total = await User.countDocuments({
    role: {
      $in: ["local_partner"],
    },
  });

  return {
    local_partners,
    total,
  };
};

const getEmailVerifiedLocalPartners = async (limit = 10, skip = 0) => {
  const local_partners = await User.find({
    role: {
      $in: ["local_partner"],
    },
    email_verified: true,
  })
    .select("-password -reset_otp -reset_otp_expire_at")
    .limit(limit)
    .skip(skip);

  const total = await User.countDocuments({
    role: {
      $in: ["local_partner"],
    },
    email_verified: true,
  });

  return {
    local_partners,
    total,
  };
};

const getUnverifiedLocalPartners = async (limit = 10, skip = 0) => {
  const local_partners = await User.find({
    role: {
      $in: ["local_partner"],
    },
    email_verified: false,
  })
    .select("-password -reset_otp -reset_otp_expire_at")
    .limit(limit)
    .skip(skip);

  const total = await User.countDocuments({
    role: {
      $in: ["local_partner"],
    },
    email_verified: false,
  });

  return {
    local_partners,
    total,
  };
};

const get_local_partner_by_id = async (id) => {
  const local_partner = await User.findOne({
    _id: id,
    role: {
      $in: ["local_partner"],
    },
  }).select("-password -reset_otp -reset_otp_expire_at");

  return local_partner;
};

const update_local_partner = async (id, update_data) => {
  // Remove sensitive fields from update
  const { password, role, ...safe_update_data } = update_data;

  const local_partner = await User.findOneAndUpdate(
    {
      _id: id,
      role: {
        $in: ["local_partner"],
      },
    },
    safe_update_data,
    {
      new: true,
      runValidators: true,
    }
  ).select("-password -reset_otp -reset_otp_expire_at");

  if (!local_partner) {
    throw new Error("Local partner not found");
  }

  return local_partner;
};

const delete_local_partner = async (id) => {
  const local_partner = await User.findOneAndDelete({
    _id: id,
    role: {
      $in: ["local_partner"],
    },
  });

  if (!local_partner) {
    throw new Error("Local partner not found");
  }

  // Also delete related invitations and assignments
  await LocalPartnerInvitation.deleteMany({
    local_partner_id: id,
  });
  await PropertyAssignment.deleteMany({
    local_partner_id: id,
  });

  return local_partner;
};

const invite_local_partner = async (
  host_id,
  local_partner_id,
  message,
  property_id,
  permissions
) => {
  // Verify host exists and has host role
  const host = await User.findOne({
    _id: host_id,
    role: {
      $in: ["host"],
    },
  });
  if (!host) {
    throw new Error("Host not found");
  }

  // Verify property is owned by host
  const property = await Property.findOne({
    _id: property_id,
    host_id: host_id,
  });
  if (!property) {
    throw new Error("Property not found or does not belong to this host");
  }

  // Verify local partner exists
  const local_partner = await User.findOne({
    _id: local_partner_id,
    role: {
      $in: ["local_partner"],
    },
  });
  if (!local_partner) {
    throw new Error("Local partner not found");
  }
  if (!local_partner.email_verified) {
    throw new Error("Local partner's email is not verified");
  }

  // Check for existing invitation to this specific partner for this property
  const existing_invitation = await LocalPartnerInvitation.findOne({
    host_id,
    local_partner_id,
    property_id,
  });

  // If invitation exists and is accepted, don't allow new invitation
  if (existing_invitation && existing_invitation.status === "accepted") {
    throw new Error(
      "This local partner has already accepted the invitation for this property"
    );
  }

  // Check for invitations to OTHER partners for this property
  const invitationForOtherPartner = await LocalPartnerInvitation.findOne({
    host_id,
    property_id,
    local_partner_id: {
      $ne: local_partner_id,
    },
  });

  // Only block if the other partner's invitation is accepted
  if (invitationForOtherPartner && invitationForOtherPartner.status === "accepted") {
    throw new Error(
      "This property already has an accepted invitation with another local partner"
    );
  }

  // Create new invitation
  const invitation = new LocalPartnerInvitation({
    host_id,
    local_partner_id,
    property_id,
    property_title: property.title,
    message,
    permissions,
    status: "pending",
  });

  await invitation.save();

  // Delete previous invitations for this property (pending, declined, or rejected)
  // This ensures only the latest invitation is active
  await LocalPartnerInvitation.deleteMany({
    property_id,
    _id: {
      $ne: invitation._id, // Don't delete the one we just created
    },
    status: {
      $in: ["pending", "declined", "rejected"],
    },
  });

  console.log(`Previous invitations deleted for property ${property_id}`);

  return invitation;
};

const get_host_by_id = async (id) => {
  const host = await User.findOne({
    _id: id,
    role: {
      $in: ["host"],
    },
  }).select("-password -reset_otp -reset_otp_expire_at");
  return host;
};

const assign_property = async (
  host_id,
  local_partner_id,
  property_id,
  invitation_id,
  permissions,
  property_title
) => {
  // Verify host exists and has host role
  const host = await User.findOne({
    _id: host_id,
    role: {
      $in: ["host"],
    },
  });
  if (!host) {
    throw new Error("Host not found");
  }

  // Verify local partner exists
  const local_partner = await User.findOne({
    _id: local_partner_id,
    role: {
      $in: ["local_partner"],
    },
  });
  if (!local_partner) {
    throw new Error("Local partner not found");
  }
  if (!local_partner.email_verified) {
    throw new Error("Local partner's email is not verified");
  }

  // Check if property is already assigned to this local partner
  const existing_assignment = await PropertyAssignment.findOne({
    host_id,
    local_partner_id,
    property_id,
    status: "active",
  });
  if (existing_assignment) {
    throw new Error("Property already assigned to this local partner");
  }

  // Create assignment
  const assignment = new PropertyAssignment({
    host_id,
    local_partner_id,
    property_id,
    invitation_id,
    permissions,
    property_title
  });

  await assignment.save();
  return assignment;
};

const get_profile = async (local_partner_id) => {
  const profile = await User.findOne({
    _id: local_partner_id,
    role: {
      $in: ["local_partner"],
    },
  }).select("-password -reset_otp -reset_otp_expire_at");

  return profile;
};

const update_local_partner_profile_image = async (
  local_partner_id,
  profile_image_url
) => {
  const local_partner = await User.findOneAndUpdate(
    {
      _id: local_partner_id,
      role: {
        $in: ["local_partner"],
      },
    },
    {
      profile_image: profile_image_url,
    },
    {
      new: true,
    }
  ).select("-password -reset_otp -reset_otp_expire_at");

  if (!local_partner) {
    throw new Error("Local partner not found");
  }

  return local_partner;
};

const update_profile = async (local_partner_id, update_data) => {
  // Remove sensitive fields from update
  const { password, role, ...safe_update_data } = update_data;

  const profile = await User.findOneAndUpdate(
    {
      _id: local_partner_id,
      role: {
        $in: ["local_partner"],
      },
    },
    safe_update_data,
    {
      new: true,
      runValidators: true,
    }
  ).select("-password -reset_otp -reset_otp_expire_at");

  if (!profile) {
    throw new Error("Local partner not found");
  }

  return profile;
};

const get_assigned_properties = async (local_partner_id, limit, skip, sort) => {
  const objectId = typeof local_partner_id === "string"
    ? new mongoose.Types.ObjectId(local_partner_id)
    : local_partner_id;

  // ---------- Calculate Total Earned Amount ----------
  const totalEarned = await Payment.aggregate([
    {
      $match: {
        'profitDistribution.localPartnerId': objectId,
        payoutsProcessed: true
      }
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$profitDistribution.localPartnerShare' }
      }
    }
  ]);

  const totalEarnedAmount = totalEarned.length > 0 ? totalEarned[0].total : 0;

  // ---------- Calculate Active Bookings Count ----------
  const currentDate = new Date();
  currentDate.setHours(0, 0, 0, 0);

  const propertiesWithPartner = await Property.find(
    { 
      assigned_partner: objectId,
      is_deleted: { $ne: true }
    },
    { _id: 1 }
  );

  const propertyIds = propertiesWithPartner.map(p => p._id);

  const activeBookingsCount = await Booking.countDocuments({
    property_id: { $in: propertyIds },
    status: { $in: ['confirmed', 'checked_in'] },
    check_in: { $lte: new Date() },
    check_out: { $gte: currentDate }
  });

  // ---------- Pipeline 1: properties assigned to LP by hosts ----------
  const assignedPropertiesPipeline = [
    { $match: { local_partner_id: objectId, status: "active" } },
    {
      $lookup: {
        from: "properties",
        localField: "property_id",
        foreignField: "_id",
        as: "property",
      },
    },
    { $unwind: "$property" },
    {
      $match: {
        $or: [
          { "property.is_deleted": { $exists: false } },
          { "property.is_deleted": false }
        ]
      }
    },
    {
      $lookup: {
        from: "users",
        localField: "host_id",
        foreignField: "_id",
        as: "host",
      },
    },
    { $unwind: "$host" },
    {
      $project: {
        _id: 1,
        assigned_at: "$createdAt",
        permissions: 1,
        property_type: { $literal: "assigned" },
        property: {
          $mergeObjects: [
            { 
              _id: "$property._id",
              title: "$property.title",
              address: "$property.address",
              description: "$property.description",
              photos: "$property.photos",
              basic_properties: "$property.basic_properties",
              amenities: "$property.amenities",
              pricing: "$property.pricing",
              management_plan: "$property.management_plan",
              status: "$property.status",
              createdAt: "$property.createdAt",
              approved_by_host: "$property.approved_by_host",
              glove_management: "$property.glove_management",
              host_id: "$property.host_id",
              post_on_behalf: "$property.post_on_behalf"
            },
            {
              host: {
                _id: "$host._id",
                fullname: "$host.fullname",
                email: "$host.email",
                profile_image: "$host.profile_image",
                is_host_verified: "$host.is_host_verified",
                rating: "$host.rating",
              },
            },
          ],
        },
      },
    },
  ];

  // ---------- Pipeline 2: properties owned by LP (host == LP) ----------
  const ownedPropertiesPipeline = [
    { 
      $match: { 
        host_id: objectId, 
        status: "published",
        $or: [
          { is_deleted: { $exists: false } },
          { is_deleted: false }
        ]
      } 
    },
    {
      $lookup: {
        from: "users",
        localField: "host_id",
        foreignField: "_id",
        as: "host",
      },
    },
    { $unwind: "$host" },
    {
      $project: {
        _id: { $toString: "$_id" },
        assigned_at: "$createdAt",
        permissions: { $literal: "full" },
        property_type: { $literal: "owned" },
        property: {
          $mergeObjects: [
            {
              _id: "$_id",
              title: "$title",
              address: "$address",
              description: "$description",
              photos: "$photos",
              basic_properties: "$basic_properties",
              amenities: "$amenities",
              pricing: "$pricing",
              management_plan: "$management_plan",
              status: "$status",
              createdAt: "$createdAt",
              approved_by_host: "$approved_by_host",
              glove_management: "$glove_management",
              post_on_behalf: "$post_on_behalf"
            },
            {
              host: {
                _id: "$host._id",
                fullname: "$host.fullname",
                email: "$host.email",
                profile_image: "$host.profile_image",
                is_host_verified: "$host.is_host_verified",
                rating: "$host.rating",
              },
            },
          ],
        },
      },
    },
  ];

  // ---------- Pipeline 3: properties where assigned_partner === LP ----------
  const partnerAssignedPipeline = [
    { 
      $match: { 
        assigned_partner: objectId,
        status: "published",
        $or: [
          { is_deleted: { $exists: false } },
          { is_deleted: false }
        ]
      } 
    },
    {
      $lookup: {
        from: "users",
        localField: "host_id",
        foreignField: "_id",
        as: "host",
      },
    },
    { $unwind: "$host" },
    {
      $project: {
        _id: { $toString: "$_id" },
        assigned_at: "$createdAt",
        permissions: { $literal: "partner" },
        property_type: { $literal: "partner_assigned" },
        property: {
          $mergeObjects: [
            {
              _id: "$_id",
              title: "$title",
              address: "$address",
              description: "$description",
              photos: "$photos",
              basic_properties: "$basic_properties",
              amenities: "$amenities",
              pricing: "$pricing",
              management_plan: "$management_plan",
              status: "$status",
              createdAt: "$createdAt",
              approved_by_host: "$approved_by_host",
              glove_management: "$glove_management",
              host_id: "$host_id",
              post_on_behalf: "$post_on_behalf"
            },
            {
              host: {
                _id: "$host._id",
                fullname: "$host.fullname",
                email: "$host.email",
                profile_image: "$host.profile_image",
                is_host_verified: "$host.is_host_verified",
                rating: "$host.rating",
              },
            },
          ],
        },
      },
    },
  ];

  const [assignedProperties, ownedProperties, partnerAssignedProperties] = await Promise.all([
    PropertyAssignment.aggregate(assignedPropertiesPipeline),
    Property.aggregate(ownedPropertiesPipeline),
    Property.aggregate(partnerAssignedPipeline),
  ]);

  // Combine all three types
  const allProperties = [...assignedProperties, ...ownedProperties, ...partnerAssignedProperties];

  // Sorting
  const sortField = Object.keys(sort)[0] || "assigned_at";
  const sortOrder = sort[sortField] ?? -1;

  allProperties.sort((a, b) => {
    const v = (obj, path) =>
      path.split(".").reduce((o, k) => (o && o[k] != null ? o[k] : undefined), obj);
    const aValue = sortField.includes(".") ? v(a, sortField) : a[sortField];
    const bValue = sortField.includes(".") ? v(b, sortField) : b[sortField];

    if (aValue === bValue) return 0;
    if (aValue == null) return 1;
    if (bValue == null) return -1;

    return sortOrder === 1 ? (aValue > bValue ? 1 : -1) : (aValue < bValue ? 1 : -1);
  });

  // Pagination
  const paginatedProperties = allProperties.slice(skip, skip + limit);

  // Totals
  const [assignedTotal, ownedTotal, partnerAssignedTotal] = await Promise.all([
    PropertyAssignment.countDocuments({ local_partner_id: objectId, status: "active" }),
    Property.countDocuments({ 
      host_id: objectId, 
      status: "published",
      $or: [
        { is_deleted: { $exists: false } },
        { is_deleted: false }
      ]
    }),
    Property.countDocuments({ 
      assigned_partner: objectId,
      status: "published",
      $or: [
        { is_deleted: { $exists: false } },
        { is_deleted: false }
      ]
    }),
  ]);

  const total = assignedTotal + ownedTotal + partnerAssignedTotal;

  return { 
    properties: paginatedProperties, 
    total,
    totalEarned: totalEarnedAmount,
    activeBookings: activeBookingsCount
  };
};

// Use the actual collection name, not a hardcoded string
const PROPERTIES_COLLECTION = Property?.collection?.name || "properties";
const USERS_COLLECTION = User?.collection?.name || "users";

export const get_invitations = async (local_partner_id, limit = 10, skip = 0) => {
  // Ensure ObjectId for matching
  const lpId = mongoose.isValidObjectId(local_partner_id)
    ? new mongoose.Types.ObjectId(local_partner_id)
    : local_partner_id;

  const pipeline = [
    { $match: { local_partner_id: lpId } },
    { $sort: { createdAt: -1, _id: -1 } },

    // Validate property exists AND belongs to the same host
    {
      $lookup: {
        from: PROPERTIES_COLLECTION,
        let: { pId: "$property_id", hId: "$host_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$_id", "$$pId"] },
                  { $eq: ["$host_id", "$$hId"] },
                ],
              },
            },
          },
          { $project: { _id: 1, title: 1, property_title: 1 } },
        ],
        as: "prop",
      },
    },
    { $addFields: { prop: { $arrayElemAt: ["$prop", 0] } } },
    {
      $addFields: {
        hasProperty: { $cond: [{ $ifNull: ["$prop._id", false] }, true, false] },
        // prefer invitation.property_title; otherwise fallback to property doc (title/property_title)
        resolved_property_title: {
          $ifNull: ["$property_title", { $ifNull: ["$prop.property_title", "$prop.title"] }],
        },
      },
    },

    // Host lookup for nested object {_id, fullname, email}
    {
      $lookup: {
        from: USERS_COLLECTION,
        localField: "host_id",
        foreignField: "_id",
        as: "host",
      },
    },
    { $addFields: { host: { $arrayElemAt: ["$host", 0] } } },

    {
      $facet: {
        data: [
          { $match: { hasProperty: true } },
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              // ----- EXACT SHAPE -----
              _id: 1,
              host_id: {
                _id: "$host._id",
                fullname: "$host.fullname",
                email: "$host.email",
              },
              local_partner_id: 1,
              property_id: { _id: "$property_id" },
              property_title: "$resolved_property_title", // (included only if present)
              message: 1,
              permissions: 1,
              status: 1,
              responded_at: 1,
              createdAt: 1,
              updatedAt: 1,
              __v: 1,
            },
          },
        ],
        total: [{ $match: { hasProperty: true } }, { $count: "count" }],
        invalid: [
          { $match: { hasProperty: false } },
          { $project: { _id: 1, property_id: 1 } },
        ],
      },
    },
  ];

  const [agg] = await LocalPartnerInvitation.aggregate(pipeline);
  const invitations = agg?.data ?? [];
  const total = agg?.total?.[0]?.count ?? 0;
  const invalid = agg?.invalid ?? [];

  // Cleanup: delete invalid invitations + their property assignments
  if (invalid.length) {
    const invalidInviteIds = invalid.map((d) => d._id);
    const invalidPropertyIds = invalid.map((d) => d.property_id).filter(Boolean);

    if (invalidInviteIds.length) {
      await LocalPartnerInvitation.deleteMany({ _id: { $in: invalidInviteIds } });
    }

    if (invalidPropertyIds.length) {
      await PropertyAssignment.deleteMany({
        local_partner_id: lpId,
        property_id: { $in: invalidPropertyIds },
      });
    }
  }

  return { invitations, total };
};



const getInvitationById = async (invitation_id) => {
  return await LocalPartnerInvitation.findById(invitation_id);
};

const respond_to_invitation = async (
  invitation_id,
  local_partner_id,
  response
) => {
  if (!["accepted", "declined"].includes(response)) {
    throw new Error("Invalid response. Must be 'accepted' or 'declined'");
  }

  // Fetch the invitation first
  const invitation = await LocalPartnerInvitation.findOne({
    _id: invitation_id,
  });

  if (!invitation) {
    throw new Error("Invitation not found");
  }

  // Check if the invitation belongs to this local partner
  if (invitation.local_partner_id.toString() !== local_partner_id.toString()) {
    throw new Error("You are not authorized to respond to this invitation");
  }

  // Only update if status is pending
  if (invitation.status !== "pending") {
    throw new Error("Invitation already responded");
  }

  // Update the invitation
  invitation.status = response;
  invitation.responded_at = new Date();
  await invitation.save();

  // If declined → reset property
  if (response === "declined") {
    await Property.findOneAndUpdate(
      { _id:invitation.property_id },
      {
        $set: {
          assigned_partner: null,
          management_plan: "Host",
        },
      }
    );
  }

  // Optionally, populate host_id if needed
  await invitation.populate("host_id", "fullname email");

  return invitation;
};


// Get a specific assigned property for a local partner
const get_assigned_property_by_id = async (local_partner_id, property_id) => {
  const lpId = typeof local_partner_id === "string"
    ? new mongoose.Types.ObjectId(local_partner_id)
    : local_partner_id;

  const propId = typeof property_id === "string"
    ? new mongoose.Types.ObjectId(property_id)
    : property_id;

  const assignmentsAgg = await PropertyAssignment.aggregate([
    {
      $match: {
        local_partner_id: lpId,
        property_id: propId,
        status: "active",
      },
    },
    // pull property
    {
      $lookup: {
        from: "properties",
        localField: "property_id",
        foreignField: "_id",
        as: "property",
      },
    },
    { $unwind: "$property" },

    // pull host
    {
      $lookup: {
        from: "users",
        localField: "host_id",
        foreignField: "_id",
        as: "host",
      },
    },
    { $unwind: "$host" },

    // ⚡ project only what you need (includes glove_management)
    {
      $project: {
        _id: 1,
        assigned_at: "$createdAt",
        permissions: 1,
        property_type: { $literal: "assigned" },
        property: {
          $mergeObjects: [
            {
              _id: "$property._id",
              title: "$property.title",
              address: "$property.address",
              description: "$property.description",
              photos: "$property.photos",
              basic_properties: "$property.basic_properties",
              amenities: "$property.amenities",
              pricing: "$property.pricing",
              management_plan: "$property.management_plan",
              status: "$property.status",
              createdAt: "$property.createdAt",
              approved_by_host: "$property.approved_by_host",
              glove_management: "$property.glove_management",
            },
            {
              host: {
                _id: "$host._id",
                fullname: "$host.fullname",
                email: "$host.email",
                profile_image: "$host.profile_image",
                is_host_verified: "$host.is_host_verified",
                rating: "$host.rating",
              },
            },
          ],
        },
      },
    },
  ]);

  return assignmentsAgg[0] || null;
};


const get_connected_hosts = async () => {
  try {
    const verifiedHosts = await User.aggregate([
      // Match all users who are verified hosts
      {
        $match: {
          is_host_verified: true,
          // Add any other criteria if needed, e.g., user_type: "host"
        }
      },
      // Project the fields you want to return
      {
        $project: {
          _id: 1,
          fullname: 1,
          email: 1,
          phone: 1,
          profile_image: 1,
          location: 1,
          is_host_verified: 1,
          createdAt: 1,
          // add other host fields you need
        }
      },
      // Sort by creation date (newest first)
      {
        $sort: { createdAt: -1 }
      }
    ]);

    return {
      success: true,
      data: verifiedHosts,
      count: verifiedHosts.length
    };

  } catch (error) {
    console.error('Error fetching verified hosts:', error);
    throw {
      success: false,
      message: 'Failed to fetch verified hosts',
      error: error.message
    };
  }
};

const earningsByPropertiesForLocalPartner = async (local_partner_id, limit, skip, sort) => {
  const objectId = typeof local_partner_id === "string"
    ? new mongoose.Types.ObjectId(local_partner_id)
    : local_partner_id;

  const currentMonth = new Date();
  const startOfMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);

  // ---------- Pipeline 1: properties assigned to LP by hosts ----------
  const assignedPropertiesPipeline = [
    { $match: { local_partner_id: objectId, status: "active" } },

    // property
    {
      $lookup: {
        from: "properties",
        localField: "property_id",
        foreignField: "_id",
        as: "property",
      },
    },
    { $unwind: "$property" },

    // host (who assigned)
    {
      $lookup: {
        from: "users",
        localField: "host_id",
        foreignField: "_id",
        as: "host",
      },
    },
    { $unwind: "$host" },

    // Lookup payments/earnings for this property
    {
      $lookup: {
        from: "payments",
        let: { propertyId: "$property._id", lpId: objectId },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$status", "paid"] },
                  { $eq: ["$payoutsProcessed", true] },
                  { $eq: ["$profitDistribution.localPartnerId", "$$lpId"] }
                ]
              }
            }
          },
          {
            $lookup: {
              from: "bookings",
              localField: "bookingId",
              foreignField: "_id",
              as: "booking"
            }
          },
          { $unwind: "$booking" },
          {
            $match: {
              $expr: { $eq: ["$booking.property_id", "$$propertyId"] }
            }
          },
          {
            $group: {
              _id: null,
              totalEarnings: { $sum: "$profitDistribution.localPartnerShare" },
              monthlyEarnings: {
                $sum: {
                  $cond: [
                    { 
                      $and: [
                        { $gte: ["$createdAt", startOfMonth] },
                        { $lt: ["$createdAt", new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)] }
                      ]
                    },
                    "$profitDistribution.localPartnerShare",
                    0
                  ]
                }
              }
            }
          }
        ],
        as: "propertyEarnings"
      }
    },

    // a slim merged property + host info + earnings
    {
      $project: {
        _id: 1,
        assigned_at: "$createdAt",
        permissions: 1,
        property_type: { $literal: "assigned" },
        property: {
          $mergeObjects: [
            { 
              _id: "$property._id",
              title: "$property.title",
              address: "$property.address",
              description: "$property.description",
              photos: "$property.photos",
              basic_properties: "$property.basic_properties",
              amenities: "$property.amenities",
              pricing: "$property.pricing",
              management_plan: "$property.management_plan",
              status: "$property.status",
              createdAt: "$property.createdAt",
              approved_by_host: "$property.approved_by_host",
              glove_management: "$property.glove_management",
            },
            {
              host: {
                _id: "$host._id",
                fullname: "$host.fullname",
                email: "$host.email",
                profile_image: "$host.profile_image",
                is_host_verified: "$host.is_host_verified",
                rating: "$host.rating",
              },
            },
            {
              earnings: {
                $cond: [
                  { $gt: [{ $size: "$propertyEarnings" }, 0] },
                  {
                    totalEarnings: { $arrayElemAt: ["$propertyEarnings.totalEarnings", 0] },
                    monthlyEarnings: { $arrayElemAt: ["$propertyEarnings.monthlyEarnings", 0] },
                    currency: "USD"
                  },
                  {
                    totalEarnings: 0,
                    monthlyEarnings: 0,
                    currency: "USD"
                  }
                ]
              }
            }
          ],
        },
      },
    },
  ];

  // ---------- Pipeline 2: properties owned by LP (host == LP) ----------
  const ownedPropertiesPipeline = [
    { $match: { host_id: objectId, status: "published" } },
    
    {
      $lookup: {
        from: "users",
        localField: "host_id",
        foreignField: "_id",
        as: "host",
      },
    },
    { $unwind: "$host" },

    // Lookup payments/earnings for this property
    {
      $lookup: {
        from: "payments",
        let: { propertyId: "$_id", hostId: objectId },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$status", "paid"] },
                  { $eq: ["$payoutsProcessed", true] },
                  { $eq: ["$profitDistribution.hostId", "$$hostId"] }
                ]
              }
            }
          },
          {
            $lookup: {
              from: "bookings",
              localField: "bookingId",
              foreignField: "_id",
              as: "booking"
            }
          },
          { $unwind: "$booking" },
          {
            $match: {
              $expr: { $eq: ["$booking.property_id", "$$propertyId"] }
            }
          },
          {
            $group: {
              _id: null,
              totalEarnings: { $sum: "$profitDistribution.hostShare" },
              monthlyEarnings: {
                $sum: {
                  $cond: [
                    { 
                      $and: [
                        { $gte: ["$createdAt", startOfMonth] },
                        { $lt: ["$createdAt", new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)] }
                      ]
                    },
                    "$profitDistribution.hostShare",
                    0
                  ]
                }
              }
            }
          }
        ],
        as: "propertyEarnings"
      }
    },

    {
      $project: {
        _id: { $toString: "$_id" },
        assigned_at: "$createdAt",
        permissions: { $literal: "full" },
        property_type: { $literal: "owned" },
        property: {
          $mergeObjects: [
            {
              // pick fields from property (including glove_management)
              _id: "$_id",
              title: "$title",
              address: "$address",
              description: "$description",
              photos: "$photos",
              basic_properties: "$basic_properties",
              amenities: "$amenities",
              pricing: "$pricing",
              management_plan: "$management_plan",
              status: "$status",
              createdAt: "$createdAt",
              approved_by_host: "$approved_by_host",
              glove_management: "$glove_management",
            },
            {
              host: {
                _id: "$host._id",
                fullname: "$host.fullname",
                email: "$host.email",
                profile_image: "$host.profile_image",
                is_host_verified: "$host.is_host_verified",
                rating: "$host.rating",
              },
            },
            {
              earnings: {
                $cond: [
                  { $gt: [{ $size: "$propertyEarnings" }, 0] },
                  {
                    totalEarnings: { $arrayElemAt: ["$propertyEarnings.totalEarnings", 0] },
                    monthlyEarnings: { $arrayElemAt: ["$propertyEarnings.monthlyEarnings", 0] },
                    currency: "USD"
                  },
                  {
                    totalEarnings: 0,
                    monthlyEarnings: 0,
                    currency: "USD"
                  }
                ]
              }
            }
          ],
        },
      },
    },
  ];

  // ---------- Overall Earnings Pipeline (unchanged) ----------
  const earningsPipeline = [
    {
      $match: {
        status: "paid",
        payoutsProcessed: true,
        $or: [
          { "profitDistribution.localPartnerId": objectId },
          { "profitDistribution.hostId": objectId }
        ]
      }
    },
    {
      $lookup: {
        from: "bookings",
        localField: "bookingId",
        foreignField: "_id",
        as: "booking"
      }
    },
    { $unwind: "$booking" },
    {
      $group: {
        _id: null,
        totalEarnings: {
          $sum: {
            $cond: [
              { $eq: ["$profitDistribution.localPartnerId", objectId] },
              "$profitDistribution.localPartnerShare",
              "$profitDistribution.hostShare"
            ]
          }
        },
        monthlyEarnings: {
          $sum: {
            $cond: [
              { 
                $and: [
                  { $gte: ["$createdAt", startOfMonth] },
                  { $lt: ["$createdAt", new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)] }
                ]
              },
              {
                $cond: [
                  { $eq: ["$profitDistribution.localPartnerId", objectId] },
                  "$profitDistribution.localPartnerShare",
                  "$profitDistribution.hostShare"
                ]
              },
              0
            ]
          }
        }
      }
    }
  ];

  // Execute all pipelines
  const [assignedProperties, ownedProperties, earningsResult] = await Promise.all([
    PropertyAssignment.aggregate(assignedPropertiesPipeline),
    Property.aggregate(ownedPropertiesPipeline),
    Payment.aggregate(earningsPipeline)
  ]);

  // Combine properties
  const allProperties = [...assignedProperties, ...ownedProperties];

  // Sorting - handle undefined/null sort parameter
  const sortField = (sort && Object.keys(sort).length > 0) ? Object.keys(sort)[0] : "assigned_at";
  const sortOrder = (sort && sort[sortField] !== undefined) ? sort[sortField] : -1;

  allProperties.sort((a, b) => {
    const v = (obj, path) =>
      path.split(".").reduce((o, k) => (o && o[k] != null ? o[k] : undefined), obj);
    const aValue = sortField.includes(".") ? v(a, sortField) : a[sortField];
    const bValue = sortField.includes(".") ? v(b, sortField) : b[sortField];

    if (aValue === bValue) return 0;
    if (aValue == null) return 1;
    if (bValue == null) return -1;

    return sortOrder === 1 ? (aValue > bValue ? 1 : -1) : (aValue < bValue ? 1 : -1);
  });

  // Pagination
  const paginatedProperties = allProperties.slice(skip, skip + limit);

  // Totals (match the pipelines)
  const [assignedTotal, ownedTotal] = await Promise.all([
    PropertyAssignment.countDocuments({ local_partner_id: objectId, status: "active" }),
    Property.countDocuments({ host_id: objectId, status: "published" }),
  ]);

  const total = assignedTotal + ownedTotal;

  // Extract overall earnings
  const earnings = earningsResult[0] || { totalEarnings: 0, monthlyEarnings: 0 };

  return { 
    properties: paginatedProperties, 
    total,
    earnings: {
      totalEarnings: earnings.totalEarnings || 0,
      monthlyEarnings: earnings.monthlyEarnings || 0,
      currency: 'USD'
    }
  };
};

export default {
  update_local_partner_profile_image,
  getEmailVerifiedLocalPartners,
  getUnverifiedLocalPartners,
  get_all_local_partners,
  get_local_partner_by_id,
  get_host_by_id,
  update_local_partner,
  delete_local_partner,
  invite_local_partner,
  assign_property,
  get_profile,
  update_profile,
  get_assigned_properties,
  get_invitations,
  respond_to_invitation,
  getInvitationById,
  get_assigned_property_by_id,
  get_connected_hosts,
  earningsByPropertiesForLocalPartner
};
