import Stripe from 'stripe';
import paypal from '@paypal/checkout-server-sdk';
import Payment from '../models/payment.model.js';
import Booking from '../models/booking.model.js';
import User from '../models/user.model.js';
import Property from '../models/property.model.js';
import ProfitDistribution from '../models/profit_distribution.model.js';
import mongoose from 'mongoose';
import { sendBookingNotificationToHost } from '../socket/socketManager.js';
import Message from  '../models/message.model.js'
import Conversation from '../models/conversation.model.js'
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

//paypal
const environment =new paypal.core.SandboxEnvironment(process.env.PAYPAL_CLIENT_ID, process.env.PAYPAL_CLIENT_SECRET);

const paypalClient = new paypal.core.PayPalHttpClient(environment);

// Get profit distribution configuration from database
const getProfitDistributionConfig = async () => {
  try {
    const config = await ProfitDistribution.findOne({ isActive: true }).sort({ createdAt: -1 });
    if (!config) {
      // Fallback to default values if no active config found in DB
      return {
        platformFeeFromGuest: 5,
        platformFeeFromHost: 3,
        localPartnerCommission: 10,
        rahtakCommission: 15
      };
    }
    return {
      platformFeeFromGuest: config.platformFeeFromGuest,
      platformFeeFromHost: config.platformFeeFromHost,
      localPartnerCommission: config.localPartnerCommission,
      rahtakCommission: config.rahtakCommission,
      configId: config._id
    };
  } catch (error) {
    console.error('Error fetching profit distribution config:', error);
    // Return default values on error
    return {
      platformFeeFromGuest: 5,
      platformFeeFromHost: 3,
      localPartnerCommission: 10,
      rahtakCommission: 15
    };
  }
};

// Calculate profit distribution for a booking based on management plan
const calculateProfitDistribution = async (bookingId, totalAmount) => {
  try {
    // Get the booking
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new Error('Booking not found');
    }

    // Get the property
    const property = await Property.findById(booking.property_id);
    if (!property) {
      throw new Error('Property not found');
    }

    // Get profit distribution config from database
    const config = await getProfitDistributionConfig();
    console.log('Using profit distribution config:', {
      platformFeeFromGuest: config.platformFeeFromGuest + '%',
      platformFeeFromHost: config.platformFeeFromHost + '%',
      localPartnerCommission: config.localPartnerCommission + '%',
      rahtakCommission: config.rahtakCommission + '%'
    });

    console.log('Property found:', property.title || property._id);
    console.log('Management Plan:', property.management_plan);
    console.log('Host ID:', property.host_id);
    console.log('Local Partner ID:', property.assigned_partner);

    const distribution = {
      totalAmount: totalAmount,
      platformShare: 0,
      hostShare: 0,
      localPartnerShare: 0,
      hostId: property.host_id,
      localPartnerId: property.assigned_partner || null,
      hasLocalPartner: !!property.assigned_partner,
      managementPlan: property.management_plan,
      distributionPercentages: config.configId || null, // Reference to the ProfitDistribution document
      calculationBreakdown: {
        basePriceFromHost: 0,
        platformFeeFromGuest: 0,
        platformFeeFromHost: 0,
        localPartnerCommission: 0,
        rahtakCommission: 0
      }
    };

    // Calculate platform fee from guest (default 5% of total amount)
    const platformFeeFromGuest = (totalAmount * config.platformFeeFromGuest) / 100;
    distribution.calculationBreakdown.platformFeeFromGuest = platformFeeFromGuest;

    // Calculate base price from host (what guest paid minus platform fee from guest)
    const basePriceFromHost = totalAmount - platformFeeFromGuest;
    distribution.calculationBreakdown.basePriceFromHost = basePriceFromHost;

    // Calculate platform fee from host (default 3% of base price from host)
    const platformFeeFromHost = (basePriceFromHost * config.platformFeeFromHost) / 100;
    distribution.calculationBreakdown.platformFeeFromHost = platformFeeFromHost;

    // Net amount available for distribution after platform fees
    const netAmountForDistribution = basePriceFromHost - platformFeeFromHost;

    // Total platform share = fee from guest + fee from host
    distribution.platformShare = platformFeeFromGuest + platformFeeFromHost;

    // Distribution based on management plan
    switch (property.management_plan) {
      case 'Host':
        // Host manages everything - gets all net amount
        distribution.hostShare = netAmountForDistribution;
        distribution.localPartnerShare = 0;
        break;

      case 'Local Partner':
        // Local partner gets commission (default 10%), host gets the rest
        const localPartnerCommission = (netAmountForDistribution * config.localPartnerCommission) / 100;
        distribution.localPartnerShare = localPartnerCommission;
        distribution.hostShare = netAmountForDistribution - localPartnerCommission;
        distribution.calculationBreakdown.localPartnerCommission = localPartnerCommission;
        break;

      case 'Raahtak':
        // RaahTak gets commission (default 15%), host gets the rest
        const rahtakCommission = (netAmountForDistribution * config.rahtakCommission) / 100;
        distribution.platformShare += rahtakCommission; // Add to platform share
        distribution.hostShare = netAmountForDistribution - rahtakCommission;
        distribution.localPartnerShare = 0;
        distribution.calculationBreakdown.rahtakCommission = rahtakCommission;
        break;

      default:
        // Default to Host management if plan is not recognized
        distribution.hostShare = netAmountForDistribution;
        distribution.localPartnerShare = 0;
        break;
    }

    // Ensure all shares are rounded to 2 decimal places
    distribution.platformShare = Math.round(distribution.platformShare * 100) / 100;
    distribution.hostShare = Math.round(distribution.hostShare * 100) / 100;
    distribution.localPartnerShare = Math.round(distribution.localPartnerShare * 100) / 100;

    // Round calculation breakdown values
    Object.keys(distribution.calculationBreakdown).forEach(key => {
      distribution.calculationBreakdown[key] = Math.round(distribution.calculationBreakdown[key] * 100) / 100;
    });

    console.log('Calculated distribution:', distribution);
    
    // Verify totals add up correctly
    const totalDistributed = distribution.platformShare + distribution.hostShare + distribution.localPartnerShare;
    const difference = Math.abs(totalAmount - totalDistributed);
    if (difference > 0.02) { // Allow for small rounding differences
      console.warn(`Warning: Distribution total (${totalDistributed}) doesn't match payment amount (${totalAmount}). Difference: ${difference}`);
    }

    return distribution;
  } catch (error) {
    console.error('Error calculating profit distribution:', error);
    throw error;
  }
};

// Update payment with profit distribution (called when payment is completed)
const updatePaymentWithProfitDistribution = async (paymentId) => {
  try {
    console.log(`Starting profit distribution calculation for payment ${paymentId}`);
    
    const payment = await Payment.findById(paymentId);
    if (!payment) {
      throw new Error('Payment not found');
    }

    console.log(`Payment found - Status: ${payment.status}, Amount: ${payment.amount}`);

    if (payment.status !== 'paid') {
      throw new Error('Payment is not in paid status');
    }

    // Check if profit distribution already exists
    if (payment.profitDistribution && payment.profitDistribution.totalAmount) {
      console.log(`Profit distribution already exists for payment ${paymentId}`);
      return {
        success: true,
        payment,
        distribution: payment.profitDistribution,
        message: 'Profit distribution already exists'
      };
    }

    // Calculate and store profit distribution
    const distribution = await calculateProfitDistribution(payment.bookingId, payment.amount);
    
    payment.profitDistribution = distribution;
    await payment.save();

    console.log(`✅ Profit distribution calculated and stored for payment ${payment._id}`);
    console.log(`📊 Distribution Summary:`);
    console.log(`   Management Plan: ${distribution.managementPlan}`);
    console.log(`   Base Price (Host Set): ${distribution.calculationBreakdown.basePriceFromHost.toFixed(2)}`);
    console.log(`   Guest Paid: ${distribution.totalAmount.toFixed(2)}`);
    console.log(`   Platform Fee (from Guest): ${distribution.calculationBreakdown.platformFeeFromGuest.toFixed(2)}`);
    console.log(`   Platform Fee (from Host): ${distribution.calculationBreakdown.platformFeeFromHost.toFixed(2)}`);
    console.log(`   Host Share: ${distribution.hostShare.toFixed(2)}`);
    console.log(`   Local Partner Share: ${distribution.localPartnerShare.toFixed(2)}`);
    console.log(`   Total Platform Share: ${distribution.platformShare.toFixed(2)}`);

    return {
      success: true,
      payment,
      distribution,
      message: 'Profit distribution calculated and stored successfully'
    };

  } catch (error) {
    console.error(`Error updating payment with profit distribution for payment ${paymentId}:`, error);
    throw error;
  }
};

// Create Payment Intent (Stripe)
const createStripePaymentIntent = async (paymentData) => {
  try {
    const { bookingId, userId, amount, currency = 'USD', successUrl, cancelUrl, propertyName } = paymentData;

    // Validate booking and user
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new Error('Booking not found');
    }

    const user = await User.findById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    // Create or retrieve Stripe customer
    let customer;
    const existingCustomers = await stripe.customers.list({ email: user.email, limit: 1 });
    if (existingCustomers.data.length > 0) {
      customer = existingCustomers.data[0];
    } else {
      customer = await stripe.customers.create({
        email: user.email,
        name: user.name || `${user.firstName} ${user.lastName}`,
        metadata: {
          userId: userId.toString(),
          bookingId: bookingId.toString()
        }
      });
    }

    // Create Checkout Session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      customer: customer.id,
      line_items: [
        {
          price_data: {
            currency: currency.toLowerCase(),
            product_data: {
              name: propertyName,
            },
            unit_amount: Math.round(amount * 100), // cents
          },
          quantity: 1,
        },
      ],
      metadata: {
        bookingId: bookingId.toString(),
        userId: userId.toString()
      },
      success_url: successUrl || `${process.env.CLIENT_URL}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl || `${process.env.CLIENT_URL}/payment-cancel`,
    });

    // Save a pending payment record
    const payment = new Payment({
      bookingId,
      userId,
      amount,
      currency,
      paymentMethod: 'stripe',
      status: 'pending',
      transactionId: session.id,
      paymentDetails: {
        stripeCustomerId: customer.id,
        checkoutSessionId: session.id,
        createdAt: new Date()
      }
    });

    await payment.save();

    booking.paymentId = payment._id;
    booking.paymentStatus = 'pending';
    await booking.save();

    return {
      success: true,
      url: session.url,
      checkoutSessionId: session.id,
      paymentId: payment._id,
      customerId: customer.id
    };
  } catch (error) {
    console.error('Stripe createCheckoutSession error:', error);
    throw new Error(`Failed to create checkout session: ${error.message}`);
  }
};

const createPayPalPaymentIntent = async (paymentData) => {
  try {
    const { bookingId, userId, amount, currency = 'USD', successUrl, cancelUrl, propertyName } = paymentData;

    // Validate booking and user
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new Error('Booking not found');
    }

    const user = await User.findById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    const request = new paypal.orders.OrdersCreateRequest();
    request.prefer("return=representation");
    request.requestBody({
      intent: 'CAPTURE',
      application_context: {
        brand_name: process.env.APP_NAME || 'Your App Name',
        landing_page: 'BILLING',
        user_action: 'PAY_NOW',
        return_url: successUrl || `${process.env.CLIENT_URL}/payment-success`,
        cancel_url: cancelUrl || `${process.env.CLIENT_URL}/payment-cancel`
      },
      purchase_units: [
        {
          reference_id: bookingId.toString(),
          custom_id: `${bookingId}_${userId}`,
          description: `Payment for ${propertyName}`,
          amount: {
            currency_code: currency.toUpperCase(),
            value: amount.toFixed(2),
            breakdown: {
              item_total: {
                currency_code: currency.toUpperCase(),
                value: amount.toFixed(2)
              }
            }
          },
          items: [
            {
              name: propertyName,
              description: `Booking payment for ${propertyName}`,
              unit_amount: {
                currency_code: currency.toUpperCase(),
                value: amount.toFixed(2)
              },
              quantity: '1',
              category: 'DIGITAL_GOODS'
            }
          ]
        }
      ]
    });

    const order = await paypalClient.execute(request);

    // Save a pending payment record (profit distribution will be added when payment completes)
    const payment = new Payment({
      bookingId,
      userId,
      amount,
      currency,
      paymentMethod: 'paypal',
      status: 'pending',
      transactionId: order.result.id,
      paymentDetails: {
        paypalOrderId: order.result.id,
        paypalStatus: order.result.status,
        createdAt: new Date()
      }
    });

    await payment.save();

    booking.paymentId = payment._id;
    booking.paymentStatus = 'pending';
    await booking.save();

    // Find approval URL
    const approvalUrl = order.result.links.find(link => link.rel === 'approve')?.href;

    return {
      success: true,
      url: approvalUrl,
      orderId: order.result.id,
      paymentId: payment._id,
      status: order.result.status
    };
  } catch (error) {
    console.error('PayPal createOrder error:', error);
    throw new Error(`Failed to create PayPal order: ${error.message}`);
  }
};

const capturePayPalPayment = async (orderId) => {
  try {
    const request = new paypal.orders.OrdersCaptureRequest(orderId);
    request.requestBody({});

    const capture = await paypalClient.execute(request);
    
    // Update payment status
    const payment = await Payment.findOne({
      'paymentDetails.paypalOrderId': orderId
    });

    if (!payment) {
      throw new Error('Payment record not found');
    }

    payment.status = 'paid';
    payment.paymentDetails.paypalCaptureId = capture.result.purchase_units[0].payments.captures[0].id;
    payment.paymentDetails.capturedAt = new Date();
    await payment.save();

    // Mark related booking as confirmed
    await Booking.updateOne(
      { _id: payment.bookingId },
      { $set: { status: 'confirmed', paymentStatus: 'paid' } }
    );

    // Calculate and store profit distribution after successful payment
    setTimeout(async () => {
      try {
        await updatePaymentWithProfitDistribution(payment._id);
        console.log(`✅ Profit distribution stored for payment ${payment._id}`);
      } catch (error) {
        console.error(`❌ Failed to store profit distribution for payment ${payment._id}:`, error);
      }
    }, 2000);

    return {
      success: true,
      captureId: capture.result.purchase_units[0].payments.captures[0].id,
      status: capture.result.status,
      paymentId: payment._id
    };
  } catch (error) {
    console.error('PayPal capture error:', error);
    throw new Error(`Failed to capture PayPal payment: ${error.message}`);
  }
};

// Handle Stripe Webhooks
const handleStripeWebhook = async (req, signature) => {
  const sig = signature;
  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error("❌ Webhook signature verification failed:", err.message);
    return { error: `Webhook Error: ${err.message}` };
  }
  
  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutSessionCompleted(event.data.object);
      break;

    default:
      console.log(`Unhandled event type: ${event.type}`);
  }

  return { success: true };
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

const handleCheckoutSessionCompleted = async (session) => {
  try {
    console.log(`🔔 Processing checkout session completed: ${session.id}`);
    
    const payment = await Payment.findOne({
      'paymentDetails.checkoutSessionId': session.id
    });

    if (!payment) {
      console.warn(`⚠️ No Payment found for session ${session.id}`);
      return;
    }

    console.log(`📝 Found payment ${payment._id} for session ${session.id}`);

    payment.status = 'paid';
    await payment.save(); 

    // Mark related booking as paid
    const updatedBooking = await Booking.findOneAndUpdate(
      { _id: payment.bookingId },
      { $set: { status: 'confirmed', paymentStatus: 'paid' } },
      { new: true } // Return the updated document
    );

    console.log(`✅ Payment ${payment.id} & booking ${payment.bookingId} marked as paid.`);

    // Send notification to appropriate recipient based on management plan
    if (updatedBooking) {
      setTimeout(async () => {
        try {
          console.log(`📨 Sending booking notification for booking ${updatedBooking._id}`);
          
          // Get property and guest details
          const property = await Property.findById(updatedBooking.property_id || updatedBooking.propertyId);
          const guest = await User.findById(updatedBooking.user_id || updatedBooking.guestId).select('fullname email');

          if (property && guest) {
            // Determine recipient based on management plan
            const recipientId = getRecipientId(property);
            const recipientRole = getRecipientRole(property.management_plan);
            
            console.log(`📋 Management Plan: ${property.management_plan}`);
            console.log(`👤 Sending notification to: ${recipientRole} (${recipientId})`);

            const notificationData = {
              bookingId: updatedBooking._id.toString(),
              propertyId: property._id.toString(),
              hostId: recipientId, // Can be host, local_partner, or admin
              guestId: guest._id.toString(),
              guestName: guest.fullname || 'Guest',
              propertyName: property.title || property.name || 'Property',
              checkIn: updatedBooking.check_in || updatedBooking.checkIn,
              checkOut: updatedBooking.check_out || updatedBooking.checkOut,
              totalAmount: updatedBooking.total_price || updatedBooking.totalAmount || payment.amount,
              guests: updatedBooking.guests || updatedBooking.number_of_guests || 1,
              recipientRole: recipientRole, // Add recipient role for proper socket routing
              managementPlan: property.management_plan
            };

            await sendBookingNotificationToHost(notificationData);
            console.log(`✅ Booking notification sent to ${recipientRole} for booking ${updatedBooking._id}`);
          } else {
            console.warn('⚠️ Property or guest not found for notification');
          }
        } catch (notificationError) {
          console.error(`❌ Failed to send booking notification:`, notificationError);
          // Don't throw - payment is already processed successfully
        }
      }, 1000); // Send notification after 1 second
    }

    // Calculate and store profit distribution after successful payment
    setTimeout(async () => {
      try {
        console.log(`🔄 Starting profit distribution for payment ${payment._id}`);
        await updatePaymentWithProfitDistribution(payment._id);
        console.log(`✅ Profit distribution stored for payment ${payment._id}`);
      } catch (error) {
        console.error(`❌ Failed to store profit distribution for payment ${payment._id}:`, error);
      }
    }, 2000);

  } catch (err) {
    console.error('❌ Failed to update payment/booking from webhook:', err);
  }
};







 const getHostEarningsDashboard = async (hostId) => {
  try {
    const currentDate = new Date();
    const currentMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const lastMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
    const nextMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);

    // Common match conditions for all queries
    const baseMatchConditions = {
      "profitDistribution.hostId": new mongoose.Types.ObjectId(hostId),
      status: "paid",
      payoutsProcessed: true
    };

    // Get all earnings data in parallel
    const [
      totalEarningsData,
      currentMonthData,
      lastMonthData,
      onlinePaymentsCurrentData,
      onlinePaymentsLastData,
      manualPaymentsCurrentData,
      manualPaymentsLastData
    ] = await Promise.all([
      // Total Earnings (All time)
      Payment.aggregate([
        {
          $match: baseMatchConditions
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$profitDistribution.hostShare" }
          }
        }
      ]),

      // This Month Earnings
      Payment.aggregate([
        {
          $match: {
            ...baseMatchConditions,
            createdAt: { $gte: currentMonth, $lt: nextMonth }
          }
        },
        {
          $group: {
            _id: null,
            earnings: { $sum: "$profitDistribution.hostShare" }
          }
        }
      ]),

      // Last Month Earnings
      Payment.aggregate([
        {
          $match: {
            ...baseMatchConditions,
            createdAt: { $gte: lastMonth, $lt: currentMonth }
          }
        },
        {
          $group: {
            _id: null,
            earnings: { $sum: "$profitDistribution.hostShare" }
          }
        }
      ]),

      // Online Payments This Month - Total Earnings (type: "online" from booking)
      Payment.aggregate([
        {
          $match: {
            ...baseMatchConditions,
            createdAt: { $gte: currentMonth, $lt: nextMonth }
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
        {
          $unwind: "$booking"
        },
        {
          $match: {
            "booking.type": "online"
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$profitDistribution.hostShare" }
          }
        }
      ]),

      // Online Payments Last Month - Total Earnings
      Payment.aggregate([
        {
          $match: {
            ...baseMatchConditions,
            createdAt: { $gte: lastMonth, $lt: currentMonth }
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
        {
          $unwind: "$booking"
        },
        {
          $match: {
            "booking.type": "online"
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$profitDistribution.hostShare" }
          }
        }
      ]),

      // Manual Payments This Month - Total Earnings (type: "manual" from booking)
      Payment.aggregate([
        {
          $match: {
            ...baseMatchConditions,
            createdAt: { $gte: currentMonth, $lt: nextMonth }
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
        {
          $unwind: "$booking"
        },
        {
          $match: {
            "booking.type": "manual"
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$profitDistribution.hostShare" }
          }
        }
      ]),

      // Manual Payments Last Month - Total Earnings
      Payment.aggregate([
        {
          $match: {
            ...baseMatchConditions,
            createdAt: { $gte: lastMonth, $lt: currentMonth }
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
        {
          $unwind: "$booking"
        },
        {
          $match: {
            "booking.type": "manual"
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$profitDistribution.hostShare" }
          }
        }
      ])
    ]);

    // Extract values with defaults
    const totalEarnings = totalEarningsData[0]?.totalEarnings || 0;
    const thisMonthEarnings = currentMonthData[0]?.earnings || 0;
    const lastMonthEarnings = lastMonthData[0]?.earnings || 0;
    
    const onlinePaymentsThisMonth = onlinePaymentsCurrentData[0]?.totalEarnings || 0;
    const onlinePaymentsLastMonth = onlinePaymentsLastData[0]?.totalEarnings || 0;
    
    const manualPaymentsThisMonth = manualPaymentsCurrentData[0]?.totalEarnings || 0;
    const manualPaymentsLastMonth = manualPaymentsLastData[0]?.totalEarnings || 0;

    // Calculate growth percentages
    const calculateGrowth = (current, previous) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return Math.round(((current - previous) / previous) * 100);
    };

    const thisMonthGrowth = calculateGrowth(thisMonthEarnings, lastMonthEarnings);
    const onlinePaymentsGrowth = calculateGrowth(onlinePaymentsThisMonth, onlinePaymentsLastMonth);
    const manualPaymentsGrowth = calculateGrowth(manualPaymentsThisMonth, manualPaymentsLastMonth);

    // Format response exactly like the dashboard
    return {
      totalEarnings: {
        amount: `$${totalEarnings.toFixed(2)}`,
        description: "All time earnings"
      },
      thisMonth: {
        amount: `$${thisMonthEarnings.toFixed(2)}`,
        growth: `${thisMonthGrowth >= 0 ? '+' : ''}${thisMonthGrowth}% from last month`
      },
      onlinePayments: {
        amount: `$${onlinePaymentsThisMonth.toFixed(2)}`,
        growth: `${onlinePaymentsGrowth >= 0 ? '+' : ''}${onlinePaymentsGrowth}% from last month`
      },
      manualPayments: {
        amount: `$${manualPaymentsThisMonth.toFixed(2)}`,
        growth: `${manualPaymentsGrowth >= 0 ? '+' : ''}${manualPaymentsGrowth}% from last month`
      }
    };

  } catch (error) {
    throw new Error(`Error fetching host earnings dashboard: ${error.message}`);
  }
};


export const getLocalPartnerEarningsDashboard = async (localPartnerId) => {
  try {
    const currentDate = new Date();
    const currentMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const lastMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
    const nextMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);

    // Get all earnings data in parallel
    const [
      totalEarningsData,
      currentMonthData,
      lastMonthData,
      onlinePaymentsCurrentData,
      onlinePaymentsLastData,
      manualPaymentsCurrentData,
      manualPaymentsLastData
    ] = await Promise.all([
      // Total Earnings (All time)
      Payment.aggregate([
        {
          $match: {
            "profitDistribution.localPartnerId": new mongoose.Types.ObjectId(localPartnerId),
            "profitDistribution.hasLocalPartner": true,
            payoutsProcessed: true,
            status: "paid",

          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$profitDistribution.localPartnerShare" }
          }
        }
      ]),

      // This Month Earnings
      Payment.aggregate([
        {
          $match: {
            "profitDistribution.localPartnerId": new mongoose.Types.ObjectId(localPartnerId),
            "profitDistribution.hasLocalPartner": true,
            status: "paid",
            createdAt: { $gte: currentMonth, $lt: nextMonth }
          }
        },
        {
          $group: {
            _id: null,
            earnings: { $sum: "$profitDistribution.localPartnerShare" }
          }
        }
      ]),

      // Last Month Earnings
      Payment.aggregate([
        {
          $match: {
            "profitDistribution.localPartnerId": new mongoose.Types.ObjectId(localPartnerId),
            "profitDistribution.hasLocalPartner": true,
            status: "paid",
            createdAt: { $gte: lastMonth, $lt: currentMonth }
          }
        },
        {
          $group: {
            _id: null,
            earnings: { $sum: "$profitDistribution.localPartnerShare" }
          }
        }
      ]),

      // Online Payments This Month - Total Earnings (type: "online" from booking)
      Payment.aggregate([
        {
          $match: {
            "profitDistribution.localPartnerId": new mongoose.Types.ObjectId(localPartnerId),
            "profitDistribution.hasLocalPartner": true,
            status: "paid",
            createdAt: { $gte: currentMonth, $lt: nextMonth }
          }
        },
        {
          $lookup: {
            from: "bookings", // Assuming your booking collection name
            localField: "bookingId",
            foreignField: "_id",
            as: "booking"
          }
        },
        {
          $unwind: "$booking"
        },
        {
          $match: {
            "booking.type": "online"
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$profitDistribution.localPartnerShare" }
          }
        }
      ]),

      // Online Payments Last Month - Total Earnings
      Payment.aggregate([
        {
          $match: {
            "profitDistribution.localPartnerId": new mongoose.Types.ObjectId(localPartnerId),
            "profitDistribution.hasLocalPartner": true,
            status: "paid",
            createdAt: { $gte: lastMonth, $lt: currentMonth }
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
        {
          $unwind: "$booking"
        },
        {
          $match: {
            "booking.type": "online"
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$profitDistribution.localPartnerShare" }
          }
        }
      ]),

      // Manual Payments This Month - Total Earnings (type: "manual" from booking)
      Payment.aggregate([
        {
          $match: {
            "profitDistribution.localPartnerId": new mongoose.Types.ObjectId(localPartnerId),
            "profitDistribution.hasLocalPartner": true,
            status: "paid",
            createdAt: { $gte: currentMonth, $lt: nextMonth }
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
        {
          $unwind: "$booking"
        },
        {
          $match: {
            "booking.type": "manual"
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$profitDistribution.localPartnerShare" }
          }
        }
      ]),

      // Manual Payments Last Month - Total Earnings
      Payment.aggregate([
        {
          $match: {
            "profitDistribution.localPartnerId": new mongoose.Types.ObjectId(localPartnerId),
            "profitDistribution.hasLocalPartner": true,
            status: "paid",
            createdAt: { $gte: lastMonth, $lt: currentMonth }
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
        {
          $unwind: "$booking"
        },
        {
          $match: {
            "booking.type": "manual"
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: "$profitDistribution.localPartnerShare" }
          }
        }
      ])
    ]);

    // Extract values with defaults
    const totalEarnings = totalEarningsData[0]?.totalEarnings || 0;
    const thisMonthEarnings = currentMonthData[0]?.earnings || 0;
    const lastMonthEarnings = lastMonthData[0]?.earnings || 0;
    
    const onlinePaymentsThisMonth = onlinePaymentsCurrentData[0]?.totalEarnings || 0;
    const onlinePaymentsLastMonth = onlinePaymentsLastData[0]?.totalEarnings || 0;
    
    const manualPaymentsThisMonth = manualPaymentsCurrentData[0]?.totalEarnings || 0;
    const manualPaymentsLastMonth = manualPaymentsLastData[0]?.totalEarnings || 0;

    // Calculate growth percentages
    const calculateGrowth = (current, previous) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return Math.round(((current - previous) / previous) * 100);
    };

    const thisMonthGrowth = calculateGrowth(thisMonthEarnings, lastMonthEarnings);
    const onlinePaymentsGrowth = calculateGrowth(onlinePaymentsThisMonth, onlinePaymentsLastMonth);
    const manualPaymentsGrowth = calculateGrowth(manualPaymentsThisMonth, manualPaymentsLastMonth);

    // Format response exactly like the dashboard
    return {
      totalEarnings: {
        amount: `$${totalEarnings.toFixed(0)}`,
        description: "All time earnings"
      },
      thisMonth: {
        amount: `$${thisMonthEarnings.toFixed(0)}`,
        growth: `${thisMonthGrowth >= 0 ? '+' : ''}${thisMonthGrowth}% from last month`
      },
      onlinePayments: {
        amount: `$${onlinePaymentsThisMonth.toFixed(0)}`,
        growth: `${onlinePaymentsGrowth >= 0 ? '+' : ''}${onlinePaymentsGrowth}% from last month`
      },
      manualPayments: {
        amount: `$${manualPaymentsThisMonth.toFixed(0)}`,
        growth: `${manualPaymentsGrowth >= 0 ? '+' : ''}${manualPaymentsGrowth}% from last month`
      }
    };

  } catch (error) {
    throw new Error(`Error fetching local partner earnings dashboard: ${error.message}`);
  }
};
const updatePaymentDistribution = async (id, data) => {
  try {
    const updatedProfit = await ProfitDistribution.findByIdAndUpdate(
      id, 
      data, 
      { 
        new: true,  // Return updated document
        runValidators: true  // Run schema validations
      }
    );
    
    if (!updatedProfit) {
      throw new Error("Profit distribution not found");
    }
    
    return updatedProfit;
  } catch (error) {
    throw new Error(`Error updating profit distribution: ${error.message}`);
  }
};

const getPaymentDistribution = async () => {
  try {
    // Since there's only one document, get the first (and only) one
    const profit = await ProfitDistribution.findOne();
    
    if (!profit) {
      throw new Error("Profit distribution not found");
    }
    
    return profit;
  } catch (error) {
    throw new Error(`Error fetching profit distribution: ${error.message}`);
  }
};











const getAdminDashboardOverview = async (adminUserId) => {
  try {
    // Get current date and last month date for comparison
    const now = new Date();
    const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    // Parallel queries for better performance
    const [
      totalEarningsResult,
      lastMonthEarningsResult,
      activeListingsCount,
      lastMonthListingsCount,
      activeBookingsCount,
      lastMonthBookingsCount,
      totalUsersCount,
      lastMonthUsersCount,
      paymentMethodStats,
      allPaidPayments,
      adminConversations,
      lastMonthAdminConversations
    ] = await Promise.all([
      // Total Earnings (Total amount from all paid payments)
      Payment.aggregate([
        {
          $match: {
            status: 'paid'
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: '$amount' }
          }
        }
      ]),

      // Last Month Earnings
      Payment.aggregate([
        {
          $match: {
            status: 'paid',
            createdAt: { $gte: lastMonth, $lt: currentMonth }
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: { $sum: '$amount' }
          }
        }
      ]),

      // Active Listings (properties that are available and not deleted)
      Property.countDocuments({
        admin_approved: true,
        is_deleted: { $ne: true }
      }),

      // Last Month Active Listings
      Property.countDocuments({
       admin_approved: true,
        is_deleted: { $ne: true },
        createdAt: { $gte: lastMonth, $lt: currentMonth }
      }),

      // Active Bookings (confirmed bookings)
      Booking.countDocuments({
        status: 'confirmed',
        
      }),

      // Last Month Active Bookings
      Booking.countDocuments({
        status: 'confirmed',
        createdAt: { $gte: lastMonth, $lt: currentMonth }
      }),

      // Total Users (all registered users)
      User.countDocuments({
        email_verified: true
      }),

      // Last Month New Users
      User.countDocuments({
        email_verified: true,       
        createdAt: { $gte: lastMonth, $lt: currentMonth }
      }),

      // Payment Method Statistics (for payoutsProcessed: true)
      Payment.aggregate([
        {
          $match: {
            status: 'paid',
            payoutsProcessed: true
          }
        },
        {
          $group: {
            _id: '$paymentMethod',
            count: { $sum: 1 },
            amount: { $sum: '$amount' }
          }
        },
        {
          $group: {
            _id: null,
            methods: {
              $push: {
                method: '$_id',
                count: '$count',
                amount: '$amount'
              }
            },
            totalCount: { $sum: '$count' },
            totalAmount: { $sum: '$amount' }
          }
        }
      ]),

      // All Paid Payments - Fixed field names
      Payment.find({ status: 'paid' })
        .populate('userId', 'userName email')
        .populate('bookingId', 'propertyId checkIn checkOut')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),

      // Get all conversations where admin is a participant
      Conversation.find({
        'participants.userId': adminUserId,
        isActive: true
      }).lean(),

      // Get admin conversations from last month
      Conversation.find({
        'participants.userId': adminUserId,
        isActive: true,
        createdAt: { $gte: lastMonth, $lt: currentMonth }
      }).lean()
    ]);

    // Get conversation IDs for admin
    const adminConversationIds = adminConversations.map(conv => conv._id);
    const lastMonthConversationIds = lastMonthAdminConversations.map(conv => conv._id);

    // Count unread messages in admin's conversations
    const [unreadMessagesResult, lastMonthUnreadMessagesResult] = await Promise.all([
      // Total unread messages for admin
      Message.countDocuments({
        conversationId: { $in: adminConversationIds },
        senderId: { $ne: adminUserId }, // Messages not sent by admin
        readBy: { $ne: adminUserId } // Messages not read by admin
      }),

      // Last month unread messages for admin
      Message.countDocuments({
        conversationId: { $in: lastMonthConversationIds },
        senderId: { $ne: adminUserId },
        readBy: { $ne: adminUserId },
        createdAt: { $gte: lastMonth, $lt: currentMonth }
      })
    ]);

    // Extract values and handle empty results
    const totalEarnings = totalEarningsResult[0]?.totalEarnings || 0;
    const lastMonthEarnings = lastMonthEarningsResult[0]?.totalEarnings || 0;

    // Calculate percentage changes
    const calculatePercentageChange = (current, previous) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return ((current - previous) / previous * 100).toFixed(1);
    };

    // Calculate percentage changes (current total vs last month only)
    const earningsChange = calculatePercentageChange(totalEarnings, lastMonthEarnings);
    const listingsChange = calculatePercentageChange(activeListingsCount, lastMonthListingsCount);
    const bookingsChange = calculatePercentageChange(activeBookingsCount, lastMonthBookingsCount);
    const usersChange = calculatePercentageChange(totalUsersCount, lastMonthUsersCount);
    const unreadMessagesChange = calculatePercentageChange(unreadMessagesResult, lastMonthUnreadMessagesResult);

    // Process payment method statistics
    const paymentStats = paymentMethodStats[0];
    const totalPayments = paymentStats?.totalCount || 0;
    const paymentMethods = paymentStats?.methods || [];

    // Initialize payment method percentages
    const paymentMethodPercentages = {
      stripe: 0,
      paypal: 0,
      manual: 0 // This will be 'card' from the schema
    };

    // Calculate percentages for each payment method
    paymentMethods.forEach(method => {
      const percentage = totalPayments > 0 ? ((method.count / totalPayments) * 100).toFixed(1) : 0;
      
      switch (method.method) {
        case 'stripe':
          paymentMethodPercentages.stripe = parseFloat(percentage);
          break;
        case 'paypal':
          paymentMethodPercentages.paypal = parseFloat(percentage);
          break;
        case 'card':
          paymentMethodPercentages.manual = parseFloat(percentage);
          break;
      }
    });

    // Format the response
    const dashboardData = {
      totalEarnings: {
        value: parseFloat(totalEarnings.toFixed(2)),
        formattedValue: `$${totalEarnings.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`,
        change: `${earningsChange >= 0 ? '+' : ''}${earningsChange}%`,
        changeType: earningsChange >= 0 ? 'positive' : 'negative'
      },
      activeListings: {
        value: activeListingsCount,
        formattedValue: activeListingsCount.toLocaleString(),
        change: `${listingsChange >= 0 ? '+' : ''}${listingsChange}%`,
        changeType: listingsChange >= 0 ? 'positive' : 'negative'
      },
      activeBookings: {
        value: activeBookingsCount,
        formattedValue: activeBookingsCount.toLocaleString(),
        change: `${bookingsChange >= 0 ? '+' : ''}${bookingsChange}%`,
        changeType: bookingsChange >= 0 ? 'positive' : 'negative'
      },
      totalUsers: {
        value: totalUsersCount,
        formattedValue: totalUsersCount.toLocaleString(),
        change: `${usersChange >= 0 ? '+' : ''}${usersChange}%`,
        changeType: usersChange >= 0 ? 'positive' : 'negative'
      },
      unreadMessages: {
        value: unreadMessagesResult,
        formattedValue: unreadMessagesResult.toLocaleString(),
        change: `${unreadMessagesChange >= 0 ? '+' : ''}${unreadMessagesChange}%`,
        changeType: unreadMessagesChange >= 0 ? 'positive' : 'negative'
      },
      paymentMethodStats: {
        stripe: {
          percentage: paymentMethodPercentages.stripe,
          formattedPercentage: `${paymentMethodPercentages.stripe}%`
        },
        paypal: {
          percentage: paymentMethodPercentages.paypal,
          formattedPercentage: `${paymentMethodPercentages.paypal}%`
        },
        manual: {
          percentage: paymentMethodPercentages.manual,
          formattedPercentage: `${paymentMethodPercentages.manual}%`
        },
        totalProcessedPayments: totalPayments
      },
      paidPayments: allPaidPayments
    };

    return dashboardData;

  } catch (error) {
    console.error('Dashboard Overview Error:', error);
    throw new Error(`Error retrieving dashboard overview: ${error.message}`);
  }
};

export default {
  getLocalPartnerEarningsDashboard,
  getHostEarningsDashboard,
  createStripePaymentIntent,
  createPayPalPaymentIntent,
  capturePayPalPayment,
  handleStripeWebhook,
  calculateProfitDistribution,
  updatePaymentWithProfitDistribution,
  updatePaymentDistribution,
  getPaymentDistribution,
  getAdminDashboardOverview
};