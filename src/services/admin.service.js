import admin_model from "../models/admin.model.js";
import bcrypt from "bcrypt";
import paymentModel from '../models/payment.model.js'
// Admin Registration
const create_admin = async ({
  fullname,
  email,
  mobile,
  password,
  permissions = [],
  profile_image = "",
}) => {
  if (!fullname || !email || !password) {
    throw new Error("All required fields must be provided");
  }

  const existing_admin = await admin_model.findOne({ email });
  if (existing_admin) {
    throw new Error("Email already exists");
  }

  const hashed_password = await admin_model.hash_password(password);

  const admin = await admin_model.create({
    fullname,
    email,
    mobile,
    password: hashed_password,
    permissions,
    profile_image,
  });

  return admin;
};

// Change Admin Password
async function change_admin_password(admin_id, current_password, new_password) {
  const admin = await admin_model
    .findById(admin_id)
    .select('+password'); // make sure password is selectable

  if (!admin) {
    const err = new Error('Admin not found');
    err.statusCode = 404;
    throw err;
  }

  const match = await bcrypt.compare(current_password, admin.password || '');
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
  admin.password = hashed;
  await admin.save();

  return { _id: admin._id, fullname: admin.fullname, email: admin.email };
}
// Update Admin Profile
const update_admin_profile = async (admin_id, update_data) => {
  const admin = await admin_model.findByIdAndUpdate(
    admin_id,
    update_data,
    { new: true }
  ).select("-password");

  if (!admin) {
    throw new Error("Admin not found");
  }

  return admin;
};

// Update Admin Profile Image
const update_admin_profile_image = async (admin_id, profile_image_url) => {
  const admin = await admin_model.findByIdAndUpdate(
    admin_id,
    { profile_image: profile_image_url },
    { new: true }
  ).select("-password");

  if (!admin) {
    throw new Error("Admin not found");
  }

  return admin;
};


const admin_payments = async (admin_id, options = {}) => {
  try {
    // Extract pagination and filter options
    const {
      page = 0,
      pageSize = 25,
      sortField = 'createdAt',
      sortOrder = 'desc',
      // Filters
      status,           // 'pending', 'paid', 'rejected'
      paymentMethod,
      guestName,
      hostName,
      startDate,
      endDate,
      currency,
      minAmount,
      maxAmount
    } = options;

    const skip = page * pageSize;
    const sortObject = { [sortField]: sortOrder === 'desc' ? -1 : 1 };

    // Build initial match conditions
    const buildInitialMatch = () => {
      const matchConditions = {};

      // Status filter based on payoutsProcessed and is_admin_rejected
      if (status) {
        const statusLower = status.toLowerCase();
        
        if (statusLower === 'pending') {
          // Pending: payoutsProcessed = false AND is_admin_rejected = false
          matchConditions.payoutsProcessed = false;
          matchConditions.is_admin_rejected = false;
        } else if (statusLower === 'paid') {
          // Paid: payoutsProcessed = true (regardless of is_admin_rejected)
          matchConditions.payoutsProcessed = true;
        } else if (statusLower === 'rejected' || statusLower === 'failed' || statusLower === 'cancelled') {
          // Rejected: is_admin_rejected = true AND payoutsProcessed = false
          matchConditions.is_admin_rejected = true;
          matchConditions.payoutsProcessed = false;
        }
      }

      // Payment method filter
      if (paymentMethod) {
        matchConditions.paymentMethod = { $regex: new RegExp(`^${paymentMethod}$`, 'i') };
      }

      // Date range filter
      if (startDate || endDate) {
        matchConditions.createdAt = {};
        if (startDate) {
          matchConditions.createdAt.$gte = new Date(startDate);
        }
        if (endDate) {
          const endDateTime = new Date(endDate);
          endDateTime.setHours(23, 59, 59, 999);
          matchConditions.createdAt.$lte = endDateTime;
        }
      }

      // Currency filter
      if (currency) {
        matchConditions.currency = currency;
      }

      // Amount range filter
      if (minAmount !== undefined || maxAmount !== undefined) {
        matchConditions.amount = {};
        if (minAmount !== undefined) {
          matchConditions.amount.$gte = minAmount;
        }
        if (maxAmount !== undefined) {
          matchConditions.amount.$lte = maxAmount;
        }
      }

      return matchConditions;
    };

    // Build post-lookup match conditions for guest and host names
    const buildPostLookupMatch = () => {
      const conditions = [];

      if (guestName) {
        conditions.push({
          'guestDetails.fullname': { $regex: new RegExp(guestName, 'i') }
        });
      }

      if (hostName) {
        conditions.push({
          'hostDetails.fullname': { $regex: new RegExp(hostName, 'i') }
        });
      }

      return conditions.length > 0 ? { $and: conditions } : null;
    };

    const pipeline = [
      // Stage 1: Initial match with direct payment filters
      {
        $match: buildInitialMatch()
      },

      // Stage 2: Lookup booking details
      {
        $lookup: {
          from: 'bookings',
          localField: 'bookingId',
          foreignField: '_id',
          as: 'bookingDetails'
        }
      },

      // Stage 3: Unwind booking details
      {
        $unwind: {
          path: '$bookingDetails',
          preserveNullAndEmptyArrays: true
        }
      },

      // Stage 4: Lookup property details
      {
        $lookup: {
          from: 'properties',
          localField: 'bookingDetails.property_id',
          foreignField: '_id',
          as: 'propertyDetails',
          pipeline: [
            {
              $project: {
                title: 1,
                description: 1,
                location: 1,
                address: 1,
                city: 1,
                state: 1,
                country: 1,
                zipcode: 1,
                price_per_night: 1,
                property_type: 1,
                bedrooms: 1,
                bathrooms: 1,
                max_guests: 1,
                amenities: 1,
                images: 1,
                status: 1,
                host_id: 1,
                rating: 1,
                reviews_count: 1,
                createdAt: 1,
                updatedAt: 1
              }
            }
          ]
        }
      },

      // Stage 5: Unwind property details
      {
        $unwind: {
          path: '$propertyDetails',
          preserveNullAndEmptyArrays: true
        }
      },

      // Stage 6: Lookup user details (guest)
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: 'guestDetails',
          pipeline: [
            {
              $project: {
                fullname: 1,
                email: 1,
                mobile: 1,
                role: 1,
                rating: 1,
                profile_image: 1
              }
            }
          ]
        }
      },

      // Stage 7: Unwind guest details
      {
        $unwind: {
          path: '$guestDetails',
          preserveNullAndEmptyArrays: true
        }
      },

      // Stage 8: Lookup host details
      {
        $lookup: {
          from: 'users',
          localField: 'propertyDetails.host_id',
          foreignField: '_id',
          as: 'hostDetails',
          pipeline: [
            {
              $project: {
                fullname: 1,
                email: 1,
                mobile: 1,
                role: 1,
                is_host_verified: 1,
                rating: 1,
                profile_image: 1,
                wallet_balance: 1
              }
            }
          ]
        }
      },

      // Stage 9: Unwind host details
      {
        $unwind: {
          path: '$hostDetails',
          preserveNullAndEmptyArrays: true
        }
      },

      // Stage 10: Lookup local partner details
      {
        $lookup: {
          from: 'users',
          let: { 
            partnerId: '$profitDistribution.localPartnerId'
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $ne: ['$$partnerId', null] },
                    { $eq: ['$_id', '$$partnerId'] }
                  ]
                }
              }
            },
            {
              $project: {
                fullname: 1,
                email: 1,
                mobile: 1,
                role: 1,
                is_local_partner_verified: 1,
                rating: 1,
                profile_image: 1,
                wallet_balance: 1
              }
            }
          ],
          as: 'localPartnerDetails'
        }
      },

      // Stage 11: Unwind local partner details
      {
        $unwind: {
          path: '$localPartnerDetails',
          preserveNullAndEmptyArrays: true
        }
      },

      // Stage 12: Lookup host payment methods
      {
        $lookup: {
          from: 'paymentmethods',
          let: { hostId: '$hostDetails._id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $ne: ['$$hostId', null] },
                    { $eq: ['$user_id', '$$hostId'] },
                    { $eq: ['$is_default', true] }
                  ]
                }
              }
            },
            {
              $project: {
                type: 1,
                is_default: 1,
                paypal_email: 1,
                bank_details: 1,
                createdAt: 1
              }
            }
          ],
          as: 'hostPaymentMethods'
        }
      },

      // Stage 13: Lookup local partner payment methods
      {
        $lookup: {
          from: 'paymentmethods',
          let: { localPartnerId: '$localPartnerDetails._id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $ne: ['$$localPartnerId', null] },
                    { $eq: ['$user_id', '$$localPartnerId'] },
                    { $eq: ['$is_default', true] }
                  ]
                }
              }
            },
            {
              $project: {
                type: 1,
                is_default: 1,
                paypal_email: 1,
                bank_details: 1,
                createdAt: 1
              }
            }
          ],
          as: 'localPartnerPaymentMethods'
        }
      },

      // Stage 14: Filter by guest/host names (after lookups)
      ...(buildPostLookupMatch() ? [{
        $match: buildPostLookupMatch()
      }] : []),

      // Stage 15: Project final structure
      {
        $project: {
          _id: 1,
          bookingId: 1,
          userId: 1,
          amount: 1,
          currency: 1,
          paymentMethod: 1,
          status: 1,
          transactionId: 1,
          paymentIntentId: 1,
          paypalOrderId: 1,
          paymentDetails: 1,
          profitDistribution: 1,
          payoutsProcessed: 1,
          is_admin_rejected: 1,
          payoutIds: 1,
          createdAt: 1,
          updatedAt: 1,
          guestDetails: 1,
          bookingDetails: {
            _id: '$bookingDetails._id',
            property_id: '$bookingDetails.property_id',
            type: '$bookingDetails.type',
            check_in: '$bookingDetails.check_in',
            check_out: '$bookingDetails.check_out',
            total_amount: '$bookingDetails.total_amount',
            status: '$bookingDetails.status',
            created_at: '$bookingDetails.created_at',
            updated_at: '$bookingDetails.updated_at'
          },
          propertyDetails: 1,
          hostDetails: 1,
          localPartnerDetails: 1,
          paymentMethods: {
            host: '$hostPaymentMethods',
            localPartner: '$localPartnerPaymentMethods'
          },
          summary: {
            hasHost: { 
              $and: [
                { $ne: ['$hostDetails', null] },
                { $ne: ['$hostDetails', undefined] }
              ]
            },
            hasLocalPartner: { 
              $and: [
                { $ne: ['$localPartnerDetails', null] },
                { $ne: ['$localPartnerDetails', undefined] }
              ]
            },
            hasProperty: { 
              $and: [
                { $ne: ['$propertyDetails', null] },
                { $ne: ['$propertyDetails', undefined] }
              ]
            },
            totalParticipants: {
              $sum: [
                1,
                { $cond: [
                  { $and: [
                    { $ne: ['$hostDetails', null] },
                    { $ne: ['$hostDetails', undefined] }
                  ]}, 
                  1, 
                  0 
                ]},
                { $cond: [
                  { $and: [
                    { $ne: ['$localPartnerDetails', null] },
                    { $ne: ['$localPartnerDetails', undefined] }
                  ]}, 
                  1, 
                  0 
                ]}
              ]
            },
            bookingDuration: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$bookingDetails.check_in', null] },
                    { $ne: ['$bookingDetails.check_out', null] }
                  ]
                },
                {
                  $dateDiff: {
                    startDate: '$bookingDetails.check_in',
                    endDate: '$bookingDetails.check_out',
                    unit: 'day'
                  }
                },
                0
              ]
            }
          }
        }
      },

      // Stage 16: Facet for pagination and statistics
      {
        $facet: {
          payments: [
            { $sort: sortObject },
            { $skip: skip },
            { $limit: pageSize }
          ],
          totalCount: [
            { $count: "count" }
          ],
          statistics: [
            {
              $group: {
                _id: null,
                totalAmount: { $sum: '$amount' },
                averageAmount: { $avg: '$amount' },
                paymentsWithHost: {
                  $sum: { $cond: [
                    { $and: [
                      { $ne: ['$hostDetails', null] },
                      { $ne: ['$hostDetails', undefined] }
                    ]}, 
                    1, 
                    0 
                  ]}
                },
                paymentsWithLocalPartner: {
                  $sum: { $cond: [
                    { $and: [
                      { $ne: ['$localPartnerDetails', null] },
                      { $ne: ['$localPartnerDetails', undefined] }
                    ]}, 
                    1, 
                    0 
                  ]}
                },
                paymentsWithProperty: {
                  $sum: { $cond: [
                    { $and: [
                      { $ne: ['$propertyDetails', null] },
                      { $ne: ['$propertyDetails', undefined] }
                    ]}, 
                    1, 
                    0 
                  ]}
                },
                currencies: { $addToSet: '$currency' },
                paymentMethods: { $addToSet: '$paymentMethod' },
                propertyTypes: { $addToSet: '$propertyDetails.property_type' },
                cities: { $addToSet: '$propertyDetails.city' }
              }
            }
          ]
        }
      }
    ];

    const [result] = await paymentModel.aggregate(pipeline);
    
    const payments = result.payments || [];
    const totalCount = result.totalCount[0]?.count || 0;
    const stats = result.statistics[0] || {
      totalAmount: 0,
      averageAmount: 0,
      paymentsWithHost: 0,
      paymentsWithLocalPartner: 0,
      paymentsWithProperty: 0,
      currencies: [],
      paymentMethods: [],
      propertyTypes: [],
      cities: []
    };

    // Build filter description for message
    const filterDescriptions = [];
    if (status) filterDescriptions.push(`status: ${status}`);
    if (paymentMethod) filterDescriptions.push(`method: ${paymentMethod}`);
    if (guestName) filterDescriptions.push(`guest: ${guestName}`);
    if (hostName) filterDescriptions.push(`host: ${hostName}`);
    
    const filterMessage = filterDescriptions.length > 0
      ? ` with filters (${filterDescriptions.join(', ')})`
      : '';

    return {
      success: true,
      message: `${totalCount} payments retrieved successfully${filterMessage}`,
      rows: payments,
      rowCount: totalCount,
      data: {
        payments,
        pagination: {
          page: page,
          pageSize: pageSize,
          rowCount: totalCount,
          pageCount: Math.ceil(totalCount / pageSize)
        },
        filters: {
          status,
          paymentMethod,
          guestName,
          hostName,
          startDate,
          endDate,
          currency,
          minAmount,
          maxAmount
        },
        statistics: {
          totalPayments: totalCount,
          totalAmount: stats.totalAmount,
          averagePaymentAmount: stats.averageAmount ? stats.averageAmount.toFixed(2) : '0.00',
          paymentsWithHost: stats.paymentsWithHost,
          paymentsWithLocalPartner: stats.paymentsWithLocalPartner,
          paymentsWithProperty: stats.paymentsWithProperty,
          paymentsHostOnly: stats.paymentsWithHost - stats.paymentsWithLocalPartner,
          currencies: stats.currencies,
          paymentMethods: stats.paymentMethods,
          propertyTypes: stats.propertyTypes,
          cities: stats.cities
        }
      }
    };

  } catch (error) {
    console.error('Error in admin_payments service:', error);
    return {
      success: false,
      message: 'Failed to retrieve payments',
      error: error.message,
      rows: [],
      rowCount: 0
    };
  }
};



const approve_payment = async (admin_id, payment_id) => {

  // Implementation for approving payment
  try {
    const payment = await paymentModel.findById(payment_id);
    if (!payment) {
      return { success: false, message: "Payment not found" };
    } 
    if (payment.status !== 'paid') {
      return { success: false, message: "Only paid payments can be approved" };
    }
    payment.payoutsProcessed = true;
    payment.is_admin_rejected = false;
    await payment.save();
    return { success: true, message: "Payment approved successfully", payment };
  }
  catch (error) {
    console.error('Error in approve_payment service:', error);
    return { success: false, message: 'Failed to approve payment', error: error.message };
  }
}
const reject_payment = async (admin_id, payment_id) => {

  // Implementation for rejecting payment
  try {
    const payment = await paymentModel.findById(payment_id);
    if (!payment) {
      return { success: false, message: "Payment not found" };
    }
    if (payment.status !== 'paid') {
      return { success: false, message: "Only paid payments can be rejected" };
    }
    payment.is_admin_rejected = true;
    payment.payoutsProcessed = false;
    await payment.save(); 
    return { success: true, message: "Payment rejected successfully", payment };
  }
  catch (error) {
    console.error('Error in reject_payment service:', error);
    return { success: false, message: 'Failed to reject payment', error: error.message };
  }
}
export default { 
  create_admin, 
  reject_payment,
  approve_payment,
  update_admin_profile, 
  update_admin_profile_image ,
  admin_payments
};