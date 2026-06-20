import payment_service, { getLocalPartnerEarningsDashboard } from '../../services/payment.service.js';
import Payment from '../../models/payment.model.js';
import Booking from '../../models/booking.model.js';

// Create Payment Intent for Stripe
const createStripePaymentIntent = async (req, res) => {
  try {
    const { bookingId,propertyName } = req.body;
    const userId = req.user.id;

    if (!bookingId) {
      return res.status(400).json({ success: false, message: 'Booking ID is required' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    if (booking.user_id.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Unauthorized access to this booking' });
    }

    if (booking.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Cannot process payment for cancelled booking' });
    }

    const result = await payment_service.createStripePaymentIntent({
      bookingId,
      userId,
      amount: booking.total_amount,
      currency: booking.currency || 'USD',
      successUrl: `${process.env.CLIENT_URL}/instant-pay?booking_id=${bookingId}`,
      cancelUrl: `${process.env.CLIENT_URL}/instant-pay?booking_id=${bookingId}`,
      propertyName:propertyName
    });

    return res.status(200).json({
      success: true,
      data: {
        checkoutUrl: result.url,
        checkoutSessionId: result.checkoutSessionId,
        paymentId: result.paymentId
      },
      message: 'Checkout session created successfully'
    });
  } catch (error) {
    console.error('Create Stripe checkout session error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create checkout session',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};





const stripeWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
 console.log('running mein');
 
  try {
    await payment_service.handleStripeWebhook(req.body, sig);
    res.status(200).json({ received: true });
  } catch (err) {
    console.error('❌ Stripe Webhook Error:', err);
    res.status(400).send(`Webhook Error: ${err.message}`);
  }
};

const createPayPalPaymentIntent = async (req, res) => {
  try {
    const { bookingId, propertyName } = req.body;
    const userId = req.user.id;

    if (!bookingId) {
      return res.status(400).json({ success: false, message: 'Booking ID is required' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    if (booking.user_id.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Unauthorized access to this booking' });
    }

    if (booking.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Cannot process payment for cancelled booking' });
    }

    const result = await payment_service.createPayPalPaymentIntent({
      bookingId,
      userId,
      amount: booking.total_amount,
      currency: booking.currency || 'USD',
      successUrl: `${process.env.CLIENT_URL}/payment-success?booking_id=${bookingId}`,
      cancelUrl: `${process.env.CLIENT_URL}/payment-cancel?booking_id=${bookingId}`,
      propertyName: propertyName
    });

    return res.status(200).json({
      success: true,
      data: {
        checkoutUrl: result.url,
        orderId: result.orderId,
        paymentId: result.paymentId,
        paymentMethod: 'paypal',
        status: result.status
      },
      message: 'PayPal order created successfully'
    });
  } catch (error) {
    console.error('Create PayPal payment error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create PayPal payment',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

// Capture PayPal Payment
const capturePayPalPayment = async (req, res) => {
  try {
    const { orderID:orderId } = req.body;
    const userId = req.user.id;

    if (!orderId) {
      return res.status(400).json({ success: false, message: 'PayPal Order ID is required' });
    }

    // Verify the payment belongs to the user
    const payment = await Payment.findOne({
      'paymentDetails.paypalOrderId': orderId,
      userId: userId
    });

    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment not found or unauthorized' });
    }

    const result = await payment_service.capturePayPalPayment(orderId);

    return res.status(200).json({
      success: true,
      data: {
        captureId: result.captureId,
        status: result.status,
        paymentId: result.paymentId
      },
      message: 'PayPal payment captured successfully'
    });
  } catch (error) {
    console.error('Capture PayPal payment error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to capture PayPal payment',
      error: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

const createStripeConnectAccountController = async (req, res) => {
  try {
    const  id  = req.user.id; // or req.user.id from auth middleware
    const { 
      country, 
      businessType, 
      businessName 
    } = req.body;




    const result = await payment_service.createConnectAccount(id, {
      country,
      businessType,
      businessName
    });

    res.status(201).json(result);

  } catch (error) {
    console.error('Create Stripe Connect Account Error:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};
const getPaymentMethods = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId).select('paymentMethods');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Update Stripe account statuses
    for (const method of user.paymentMethods) {
      if (method.type === 'stripe_connect' && method.stripeAccountId) {
        try {
          await updateAccountStatus(method.stripeAccountId);
        } catch (error) {
          console.error('Error updating account status:', error);
        }
      }
    }

    // Refetch updated user data
    const updatedUser = await User.findById(userId).select('paymentMethods');

    res.status(200).json({
      success: true,
      paymentMethods: updatedUser.paymentMethods
    });

  } catch (error) {
    console.error('Get Payment Methods Error:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

/**
 * Refresh Onboarding Link
 */
const refreshOnboardingLink = async (req, res) => {
  try {
    const { userId, accountId } = req.params;

    const result = await createOnboardingLink(userId, accountId);

    res.status(200).json(result);

  } catch (error) {
    console.error('Refresh Onboarding Link Error:', error);
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

export const getHostEarningsDashboard = async (req, res) => {
  try {
    const hostId = req.user?.id || req.user?._id;

    if (!hostId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const dashboardData = await payment_service.getHostEarningsDashboard(hostId);

    return res.status(200).json({
      success: true,
      message: "Your earnings dashboard retrieved successfully",
      data: dashboardData
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Internal server error",
      data: null
    });
  }
};
export const getlocalEarningsDashboard = async (req, res) => {
  try {
    const local_partner_id = req.user?.id || req.user?._id;
  console.log(local_partner_id);
  
    if (!local_partner_id) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const dashboardData = await payment_service.getLocalPartnerEarningsDashboard(local_partner_id);

    return res.status(200).json({
      success: true,
      message: "Your earnings dashboard retrieved successfully",
      data: dashboardData
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Internal server error",
      data: null
    });
  }
};

const updateProfitDistributionController = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Validate ID
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Profit distribution ID is required"
      });
    }
    
    // Extract the new schema fields
    const { 
      platformFeeFromGuest, 
      platformFeeFromHost, 
      localPartnerCommission, 
      rahtakCommission,
      configName,
      isActive
    } = req.body;
    
    // Validate percentage ranges (0-100)
    const percentageFields = {
      platformFeeFromGuest,
      platformFeeFromHost,
      localPartnerCommission,
      rahtakCommission
    };
    
    for (const [fieldName, value] of Object.entries(percentageFields)) {
      if (value !== undefined && value !== null && value !== '') {
        const numValue = parseFloat(value);
        if (isNaN(numValue) || numValue < 0 || numValue > 100) {
          return res.status(400).json({
            success: false,
            message: `${fieldName} must be between 0 and 100. Received: ${value}%`
          });
        }
      }
    }
    
    // Optional: Validate business logic (platform fees + commissions shouldn't exceed reasonable limits)
    if (platformFeeFromGuest !== undefined && platformFeeFromHost !== undefined) {
      const totalPlatformFee = (parseFloat(platformFeeFromGuest) || 0) + (parseFloat(platformFeeFromHost) || 0);
      if (totalPlatformFee > 50) { // Example: platform shouldn't take more than 50%
        return res.status(400).json({
          success: false,
          message: `Combined platform fees (${totalPlatformFee}%) seem too high. Please review.`
        });
      }
    }
    
    // Add updatedBy if you have user context
    const updateData = { ...req.body };
    if (req.user && req.user.id) {
      updateData.updatedBy = req.user.id;
    }
    
    const result = await payment_service.updatePaymentDistribution(id, updateData);
    
    return res.status(200).json({
      success: true,
      message: "Profit distribution settings updated successfully",
      data: result
    });
  } catch (error) {
    console.error("Controller Error:", error);
    
    // Handle different error types
    if (error.message.includes("not found")) {
      return res.status(404).json({
        success: false,
        message: error.message
      });
    }
    
    if (error.message.includes("validation")) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    
    return res.status(500).json({
      success: false,
      message: error.message || "Error updating profit distribution settings"
    });
  }
};


const getProfitDistributionController = async (req, res) => {
  try {
    const result = await payment_service.getPaymentDistribution();
    
    return res.status(200).json({
      success: true,
      message: "Profit distribution retrieved successfully",
      data: result
    });
  } catch (error) {
    console.error("Controller Error:", error);
    
    // Handle different error types
    if (error.message.includes("not found")) {
      return res.status(404).json({
        success: false,
        message: "Profit distribution not found. Please create one first."
      });
    }
    
    return res.status(500).json({
      success: false,
      message: error.message || "Error fetching profit distribution"
    });
  }
};


const getAdminStats = async (req, res) => { 
  try {
    const result = await payment_service.getAdminDashboardOverview();
    
    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('getAdminStats Error:', error); 
    
    return res.status(500).json({
      success: false,
      message: error.message || "Something went wrong please try again later!"
    });
  }
};
export default {
  getHostEarningsDashboard,
  getlocalEarningsDashboard,
  createStripeConnectAccountController,
  createStripePaymentIntent,
  stripeWebhook,
  createPayPalPaymentIntent,
  capturePayPalPayment,
  updateProfitDistributionController,
  getProfitDistributionController,
  getAdminStats
}