import mongoose from 'mongoose';

const payment_method = new mongoose.Schema({
  type: {
    type: String,
    enum: [ 'paypal', 'bank_transfer'],
    required: true
  },
  user_id:{
   type:mongoose.Schema.Types.ObjectId
  },
  is_default: {
    type: Boolean,
    default: false
  },
  // is_verified: {
  //   type: Boolean,
  //   default: false
  // },

  // PayPal fields
  paypal_email: {
    type: String,
    validate: {
      validator: function(email) {
        return this.type !== 'paypal' || (email && /\S+@\S+\.\S+/.test(email));
      },
      message: 'PayPal email is required and must be valid for PayPal payment method'
    }
  },
  // Bank transfer fields
  bank_details: {
    accountHolderName: String,
    bankName: String,
    accountNumber: String,
    routingNumber: String,
    iban: String, // For international
    swiftCode: String, // For international
    currency: {
      type: String,
      default: 'USD'
    }
  },
  // Metadata
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('paymentMethod',payment_method)