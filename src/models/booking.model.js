import mongoose from "mongoose";

const booking_schema = new mongoose.Schema({
  property_id: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  user_id: {
     type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  type:{
type:String,
enum:['manual','online']
  },
  check_in: {
    type: Date,
    required: true
  },
  check_out: {
    type: Date,
    required: true
  },
  total_amount: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['pending_payment', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'expired'],
    default: 'pending_payment'
  },
  expires_at: {
    type: Date,
    default: function() {
      return new Date(Date.now() + 30 * 60 * 1000); // 30 minutes from now
    }
  },
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
});

// Add pre-save middleware to update the updated_at field
booking_schema.pre('save', function(next) {
  this.updated_at = Date.now();
  next();
});

const Booking = mongoose.model("Booking", booking_schema);
export default Booking;