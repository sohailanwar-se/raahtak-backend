import mongoose from 'mongoose';

const conversation_schema = new mongoose.Schema({
  participants: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Track which role this user is using in this conversation
    activeRole: {
      type: String,
      enum: ["guest", "host", "local_partner"],
      required: true,
    }
  }],
  
  // Conversation type to easily identify the nature of chat
  conversationType: {
    type: String,
    enum: [
      "guest-host", 
      "guest-local_partner", 
      "host-local_partner",
      "guest-guest", // if guests can chat with each other
      "host-host",   // if hosts can chat with each other
      "local_partner-local_partner" // if local partners can chat with each other
    ],
    required: true
  },
  
  lastMessage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  lastActivity: {
    type: Date,
    default: Date.now
  },
  isActive: {
    type: Boolean,
    default: true
  },
  
  // Optional: Track the context of conversation (property related, general inquiry, etc.)
  context: {
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property' // assuming you have a Property model
    },
    contextType: {
      type: String,
      enum: ["property_inquiry", "booking", "general", "support"],
      default: "general"
    }
  }
}, {
  timestamps: true
});

export default mongoose.model('conversations',conversation_schema)