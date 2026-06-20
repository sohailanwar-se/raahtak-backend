import mongoose from 'mongoose';

const message_schema = new mongoose.Schema({
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Track which role the sender was using when sending this message
  senderRole: {
    type: String,
    enum: ["guest", "host", "local_partner"],
    required: true
  },
  
  conversationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true
  },
  
  content: {
    type: String,
    required: function() {
      return this.messageType === 'text';
    },
    // maxLength: 1000
  },
  
  messageType: {
    type: String,
    enum: ['text', 'image', 'file','booking_notification'],
    default: 'text'
  },
  
  // For file/image messages
  fileUrl: {
    type: String
  },
  fileName: {
    type: String
  },
  fileSize: {
    type: Number
  },
  
  // Read status tracking for each participant with their role
 isRead:{
    type: Boolean,
    default: false
  },
  readBy: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
 },
    role: {
      type: String,
      enum: ["guest", "host", "local_partner"]
    },
    readAt: {
      type: Date,
      default: Date.now
    }
  }],
  
  // For message editing
  isEdited: {
    type: Boolean,
    default: false
  },
  editedAt: {
    type: Date
  },
  originalContent: {
    type: String
  }
}, {
  timestamps: true
});

export default mongoose.model('messages',message_schema)