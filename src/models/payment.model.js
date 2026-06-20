import mongoose from "mongoose";

const payment_schema = new mongoose.Schema({
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  amount: {
    type: Number,
    required: true
  },
  currency: {
    type: String,
    required: true,
    default: 'USD'
  },
  paymentMethod: {
    type: String,
    enum: ['card', 'paypal', 'stripe'],
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'paid', 'failed'],
    default: 'pending'
  },
  transactionId: {
    type: String,
    unique: true,
    sparse: true
  },
  paymentIntentId: {
    type: String,
    sparse: true
  },
  paypalOrderId: {
    type: String,
    sparse: true
  },
  paymentDetails: {
    type: mongoose.Schema.Types.Mixed
  },
  
  // Updated Profit Distribution Fields
  profitDistribution: {
    totalAmount: {
      type: Number,
      // Will be set when payment completes
    },
    platformShare: {
      type: Number,
      default: 0
    },
    hostShare: {
      type: Number,
      default: 0
    },
    localPartnerShare: {
      type: Number,
      default: 0
    },
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      // Will be set when payment completes
    },
    localPartnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    hasLocalPartner: {
      type: Boolean,
      default: false
    },
    managementPlan: {
      type: String,
      enum: ['Host', 'Local Partner', 'Raahtak']
    },
    // Reference to the ProfitDistribution configuration used
    distributionPercentages: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'profitDistribution',
      default: null
    },
    // Detailed calculation breakdown for transparency
    calculationBreakdown: {
      basePriceFromHost: {
        type: Number,
        default: 0,
        description: "Original base price set by host (before any fees)"
      },
      platformFeeFromGuest: {
        type: Number,
        default: 0,
        description: "5% platform fee already included in guest_price vs base_price"
      },
      platformFeeFromHost: {
        type: Number,
        default: 0,
        description: "3% platform fee deducted from host's base price"
      },
      localPartnerCommission: {
        type: Number,
        default: 0,
        description: "10% commission for local partner (if applicable)"
      },
      rahtakCommission: {
        type: Number,
        default: 0,
        description: "15% commission for Raahtak management (if applicable)"
      }
    }
  },

  // Payout Tracking Fields
  payoutsProcessed: {
    type: Boolean,
    default: false
  },
  is_admin_rejected: {
    type: Boolean,
    default: false
  },
  payoutIds: [String],

  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Add pre-save middleware to update the updatedAt field
payment_schema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});


const Payment = mongoose.model("Payment", payment_schema);
export default Payment;