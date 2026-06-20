// src/socket/socketManager.js - Role-Based Socket.IO Setup File with Real-time Read Status
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Conversation from '../models/conversation.model.js';
import Message from '../models/message.model.js';

const { ObjectId } = mongoose.Types;

// Store active connections with role information
const activeUsers = new Map();
let io;

// Socket Authentication Middleware
const socketAuthMiddleware = async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    const activeRole = socket.handshake.auth.activeRole; // Get active role from client
    
    if (!token) {
      return next(new Error('Authentication token required'));
    }

    if (!activeRole || !['guest', 'host', 'local_partner','admin'].includes(activeRole)) {
      return next(new Error('Valid activeRole required'));
    }

    const decoded = jwt.verify(token, process.env.SECRET_KEY);
    
    socket.userId = decoded._id;
    socket.userType = decoded.role; 
    socket.activeRole = activeRole; 
    socket.user = {
      _id: decoded._id,
      name: decoded.fullname,
      email: decoded.email,
      userType: decoded.role,
      activeRole: activeRole
    };
    
    next();
  } catch (error) {
    console.error('Socket authentication error:', error);
    return next(new Error('Authentication failed'));
  }
};

// Helper function to determine conversation type
const getConversationType = (role1, role2) => {
  const roles = [role1, role2].sort();
  return `${roles[0]}-${roles[1]}`;
};

// Initialize Socket.IO
export const initializeSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin:  ['https://raahtak.com'],
      methods: ['GET', 'POST'],
      credentials: true
    },
    transports: ['websocket', 'polling']
  });

  // Apply authentication middleware
  io.use(socketAuthMiddleware);

  // Handle connections
  io.on('connection', (socket) => {
    console.log(`🔌 User ${socket.user.name} (${socket.activeRole}) connected`);
    
    // Check if user was already online (reconnection/refresh case)
    const wasAlreadyOnline = activeUsers.has(socket.userId);
    
    // Store active user with role information
    activeUsers.set(socket.userId, {
      socketId: socket.id,
      userType: socket.userType,
      activeRole: socket.activeRole,
      userId: socket.userId,
      user: socket.user,
      socket: socket,
      connectedAt: new Date(),
      currentConversation: null
    });

    // Join user to their own room for private notifications
    socket.join(`user_${socket.userId}`);
    // Also join role-specific room
    socket.join(`role_${socket.activeRole}`);

    // Join all user's conversations for current active role
    joinUserConversations(socket);

    // Only notify others if user wasn't already online
    if (!wasAlreadyOnline) {
      socket.broadcast.emit('user_online', {
        userId: socket.userId,
        userType: socket.userType,
        activeRole: socket.activeRole,
        name: socket.user.name
      });
    }

    // Send confirmation to connected user with current online users list
    const onlineUsersList = Array.from(activeUsers.values()).map(user => ({
      userId: user.userId,
      userType: user.userType,
      activeRole: user.activeRole,
      name: user.user.name
    }));

    socket.emit('connected', {
      message: 'Connected successfully',
      userId: socket.userId,
      activeRole: socket.activeRole,
      activeUsers: activeUsers.size,
      onlineUsers: onlineUsersList
    });

    socket.emit('online_users_list', onlineUsersList);

    // Handle request for online users
    socket.on('get_online_users', () => {
      const currentOnlineUsers = Array.from(activeUsers.values()).map(user => ({
        userId: user.userId,
        userType: user.userType,
        activeRole: user.activeRole,
        name: user.user.name
      }));
      socket.emit('online_users_list', currentOnlineUsers);
    });

    // Handle joining specific conversation room
    socket.on('join_conversation', async (data) => {
      try {
        const { conversationId } = data;
        console.log('ye hai id====>>>',conversationId);
        
        if (!conversationId) {
          return socket.emit('error', { message: 'conversationId is required' });
        }

        // Find conversation and verify user participation with role
        const conversation = await Conversation.findOne({
          _id: new ObjectId(conversationId),
          isActive: true,
          'participants.userId': new ObjectId(socket.userId),
          // 'participants.activeRole': socket.activeRole
        });

        if (!conversation) {
          return socket.emit('error', { message: 'Conversation not found or access denied' });
        }
        
        
        // Update user's current conversation
        const userInfo = activeUsers.get(socket.userId);
        if (userInfo) {
          userInfo.currentConversation = conversationId;
        }
       

        // Join socket.io room
        socket.join(`conversation_${conversation._id}`);
        socket.emit('joined_conversation', { conversationId: conversation._id });

        console.log(`✅ User ${socket.user.name} (${socket.activeRole}) joined conversation ${conversation._id}`);
      } catch (error) {
        console.error('❌ Error joining conversation:', error);
        socket.emit('error', { message: 'Failed to join conversation' });
      }
    });

   socket.on('start_conversation', async (data) => {
  try {
    const { toUserId, toUserRole, contextType = 'general', propertyId } = data;
    console.log('🚀 Starting conversation with data:', { 
      toUserId, 
      toUserRole, 
      fromRole: socket.activeRole,
      fromUserId: socket.userId,
      contextType,
      propertyId
    });
    
    if (!toUserId || !toUserRole) {
      console.log('❌ Missing required fields:', { toUserId: !!toUserId, toUserRole: !!toUserRole });
      return socket.emit('error', { message: 'toUserId and toUserRole are required' });
    }

    if (!['guest', 'host', 'local_partner','admin'].includes(toUserRole)) {
      console.log('❌ Invalid toUserRole:', toUserRole);
      return socket.emit('error', { message: 'Invalid toUserRole' });
    }

    const conversationType = getConversationType(socket.activeRole, toUserRole);
    console.log('📋 Conversation type determined:', conversationType);

    // Check if conversation already exists
    let conversation = await Conversation.findOne({
      conversationType,
      isActive: true,
      $and: [
        {
          participants: {
            $elemMatch: {
              userId: new ObjectId(socket.userId),
              activeRole: socket.activeRole
            }
          }
        },
        {
          participants: {
            $elemMatch: {
              userId: new ObjectId(toUserId),
              activeRole: toUserRole
            }
          }
        },
        {
          participants: { $size: 2 }
        }
      ]
    });

    const isNewConversation = !conversation;

    // If not exists → create new conversation
    if (!conversation) {
      console.log('🆕 Creating new conversation...');
      
      const newConversationData = {
        participants: [
          {
            userId: new ObjectId(socket.userId),
            activeRole: socket.activeRole
          },
          {
            userId: new ObjectId(toUserId),
            activeRole: toUserRole
          }
        ],
        conversationType,
        context: {
          contextType,
          ...(propertyId && { propertyId: new ObjectId(propertyId) })
        },
        isActive: true
      };
      
      conversation = new Conversation(newConversationData);
      await conversation.save();
      console.log(`✅ New ${conversationType} conversation created: ${conversation._id}`);
    } else {
      console.log(`📝 Using existing conversation: ${conversation._id}`);
    }

    // Join the room and update current conversation
    socket.join(`conversation_${conversation._id}`);
    const userInfo = activeUsers.get(socket.userId);
    if (userInfo) {
      userInfo.currentConversation = conversation._id.toString();
    }

    // Populate conversation data for both users
    const conversationAgg = await Conversation.aggregate([
      { $match: { _id: new ObjectId(conversation._id) } },
      {
        $lookup: {
          from: "users",
          localField: "participants.userId",
          foreignField: "_id",
          as: "users"
        }
      },
      {
        $addFields: {
          participants: {
            $map: {
              input: "$participants",
              as: "p",
              in: {
                _id: "$$p._id",
                activeRole: "$$p.activeRole",
                user: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: "$users",
                        as: "u",
                        cond: { $eq: ["$$u._id", "$$p.userId"] }
                      }
                    },
                    0
                  ]
                }
              }
            }
          }
        }
      },
      { $project: { users: 0 } }
    ]);

    const populatedConversation = conversationAgg[0];
    
    // Get the other participant for each user's perspective
    const getOtherParticipant = (currentUserId) => {
      const otherP = populatedConversation.participants.find(
        p => p.user._id.toString() !== currentUserId
      );
      
      // IMPORTANT: Frontend expects these exact field names
      // Check Messages.jsx line 973: conv.participant?.fullname || conv.participant?.name
      return {
        _id: otherP.user._id,
        fullname: otherP.user.fullname,        // Primary name field (checked first)
        name: otherP.user.fullname,            // Fallback name field
        email: otherP.user.email,
        profile_image: otherP.user.profileImage || otherP.user.profile_image,  // Frontend uses profile_image
        profileImage: otherP.user.profileImage,  // Keep DB field too
        activeRole: otherP.activeRole
      };
    };

    // Emit to INITIATOR (person who started conversation)
    const initiatorData = {
      conversationId: conversation._id,
      participants: conversation.participants,
      conversation: {
        ...populatedConversation,
        participant: getOtherParticipant(socket.userId) // Their view
      },
      conversationType: conversation.conversationType,
      context: conversation.context,
      initiatedBy: socket.userId,
      isNew: isNewConversation
    };

    socket.emit('conversation_started', initiatorData);
    console.log(`✅ Sent conversation_started to initiator ${socket.userId}`);

    // 🔥 FIX: Emit SAME EVENT to recipient (not 'new_conversation_invite')
    const targetUserInfo = Array.from(activeUsers.values()).find(
      user => user.userId === toUserId && user.activeRole === toUserRole
    );

    if (targetUserInfo) {
      // Make recipient also join the conversation room
      targetUserInfo.socket.join(`conversation_${conversation._id}`);
      
      const recipientData = {
        conversationId: conversation._id,
        participants: conversation.participants,
        conversation: {
          ...populatedConversation,
          participant: getOtherParticipant(toUserId) // Their view
        },
        conversationType: conversation.conversationType,
        context: conversation.context,
        initiatedBy: socket.userId, // Track who started it
        isNew: isNewConversation
      };

      targetUserInfo.socket.emit('conversation_started', recipientData);
      console.log(`✅ Sent conversation_started to recipient ${toUserId} (${toUserRole})`);
    } else {
      console.log(`⚠️ Recipient ${toUserId} (${toUserRole}) is offline - conversation saved`);
    }

  } catch (error) {
    console.error('❌ Error starting conversation:', error);
    socket.emit('error', { message: 'Failed to start conversation', details: error.message });
  }
});

    // Handle leaving conversation room
    socket.on('leave_conversation', (data) => {
      const { conversationId } = data;
      socket.leave(`conversation_${conversationId}`);
      
      // Clear current conversation
      const userInfo = activeUsers.get(socket.userId);
      if (userInfo && userInfo.currentConversation === conversationId) {
        userInfo.currentConversation = null;
      }
      
      socket.emit('left_conversation', { conversationId });
    });

    // Enhanced message handling with role-based operations
    socket.on('send_message', async (data) => {
      try {
        console.log('Receiving message data:', data);
        
        const { conversationId, content, messageType = 'text', fileUrl, fileName, fileSize, tempId } = data;

        // Verify user is participant in this conversation with correct role
        const conversation = await Conversation.findOne({
          _id: new ObjectId(conversationId),
          isActive: true,
          'participants.userId': new ObjectId(socket.userId),
          
        });

        if (!conversation) {
          return socket.emit('error', { message: 'Access denied to conversation' });
        }

        // Create message in database with sender role
        const newMessage = new Message({
          sender: new ObjectId(socket.userId),
          senderRole: socket.activeRole,
          conversationId: new ObjectId(conversationId),
          content: content || '',
          messageType,
          fileUrl,
          fileName,
          fileSize,
          isRead: false // Initialize as unread
        });

        await newMessage.save();

        // Update conversation's last message and activity
        await Conversation.findByIdAndUpdate(conversationId, {
          lastMessage: newMessage._id,
          lastActivity: new Date()
        });

        // Get the message with sender info for broadcasting
        const populatedMessage = await Message.aggregate([
          { $match: { _id: newMessage._id } },
          {
            $lookup: {
              from: 'users',
              localField: 'sender',
              foreignField: '_id',
              as: 'senderData'
            }
          },
          {
            $project: {
              _id: 1,
              conversationId: 1,
              content: 1,
              messageType: 1,
              fileUrl: 1,
              fileName: 1,
              fileSize: 1,
              senderRole: 1,
              isRead: 1,
              createdAt: 1,
              updatedAt: 1,
              sender: {
                $arrayElemAt: [
                  {
                    $map: {
                      input: '$senderData',
                      in: {
                        _id: '$$this._id',
                        name: '$$this.fullname',
                        email: '$$this.email',
                        role: '$$this.role',
                        profileImage: '$$this.profileImage'
                      }
                    }
                  },
                  0
                ]
              }
            }
          }
        ]);

        const messageWithSender = populatedMessage[0];

        // Check if the recipient is actively viewing this conversation
        // and mark message as read immediately if so
        const otherParticipant = conversation.participants.find(
          p => p.userId.toString() !== socket.userId
        );

        if (otherParticipant) {
          const participantInfo = Array.from(activeUsers.values()).find(
            user => user.userId === otherParticipant.userId.toString() && 
                   user.activeRole === otherParticipant.activeRole &&
                   user.currentConversation === conversationId
          );
          
          if (participantInfo) {
            // Participant is actively viewing conversation - mark as read immediately
            await Message.findByIdAndUpdate(newMessage._id, {
              isRead: true
            });
            
            // Update local message object
            messageWithSender.isRead = true;
            
            // Notify sender that message was read immediately
            socket.emit('message_read', {
              messageId: newMessage._id,
              conversationId,
              readBy: otherParticipant.userId.toString(),
              readByRole: otherParticipant.activeRole,
              readAt: new Date().toISOString(),
              tempId
            });
            
            console.log(`📖 Message ${newMessage._id} marked as read immediately by ${otherParticipant.userId} (${otherParticipant.activeRole})`);
          }
        }

        // Broadcast to all participants in the conversation room
        socket.to(`conversation_${conversationId}`).emit('new_message', messageWithSender);

        // Send confirmation to sender
        socket.emit('message_sent', {
          messageId: newMessage._id,
          conversationId,
          timestamp: newMessage.createdAt,
          tempId
        });

        console.log(`Message sent in conversation ${conversationId} by ${socket.user.name} (${socket.activeRole})`);

      } catch (error) {
        console.error('Error sending message:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Handle message read status with role tracking
    socket.on('mark_message_read', async (data) => {
      try {
        const { messageId, conversationId, tempId } = data;

        // Update message read status with role information
        const message = await Message.findOneAndUpdate(
          {
            _id: new ObjectId(messageId),
            conversationId: new ObjectId(conversationId),
            sender: { $ne: new ObjectId(socket.userId) }, // Can't mark own messages as read
            isRead: false // Only update if not already read
          },
          {
            isRead: true
          },
          { new: true }
        );

        if (message) {
          // Notify ALL participants in the conversation about the read status
          socket.to(`conversation_${conversationId}`).emit('message_read', {
            messageId,
            conversationId,
            readBy: socket.userId,
            readByRole: socket.activeRole,
            readAt: new Date().toISOString()
          });

          // Also notify the sender specifically if they're online with correct role
          const senderInfo = Array.from(activeUsers.values()).find(
            user => user.userId === message.sender.toString() && 
                   user.activeRole === message.senderRole
          );
          
          if (senderInfo) {
            senderInfo.socket.emit('message_read', {
              messageId,
              conversationId,
              readBy: socket.userId,
              readByRole: socket.activeRole,
              readAt: new Date().toISOString()
            });
          }

          socket.emit('message_marked_read', { messageId, conversationId, tempId });
          console.log(`📖 Message ${messageId} marked as read by ${socket.userId} (${socket.activeRole})`);
        }

      } catch (error) {
        console.error('Error marking message as read:', error);
        socket.emit('error', { message: 'Failed to mark message as read' });
      }
    });

    // Enhanced bulk mark messages as read with role consideration
    socket.on('mark_conversation_read', async (data) => {
      try {
        const { conversationId } = data;
        console.log(`📖 Marking conversation ${conversationId} as read by ${socket.userId} (${socket.activeRole})`);

        // Find all unread messages from other participants in this conversation
        const unreadMessages = await Message.find({
          conversationId: new ObjectId(conversationId),
          sender: { $ne: new ObjectId(socket.userId) },
          isRead: false // Not already read
        }).select('_id sender senderRole');

        if (unreadMessages.length > 0) {
          const messageIds = unreadMessages.map(msg => msg._id);
          const readAt = new Date();

          // Mark all unread messages as read
          await Message.updateMany(
            {
              _id: { $in: messageIds }
            },
            {
              isRead: true
            }
          );

          // Group messages by sender for efficient notifications
          const messagesBySender = {};
          unreadMessages.forEach(msg => {
            const senderKey = `${msg.sender.toString()}_${msg.senderRole}`;
            if (!messagesBySender[senderKey]) {
              messagesBySender[senderKey] = {
                senderId: msg.sender.toString(),
                senderRole: msg.senderRole,
                messages: []
              };
            }
            messagesBySender[senderKey].messages.push(msg._id.toString());
          });

          // Notify each sender about their messages being read
          Object.values(messagesBySender).forEach(senderGroup => {
            const senderInfo = Array.from(activeUsers.values()).find(
              user => user.userId === senderGroup.senderId && 
                     user.activeRole === senderGroup.senderRole
            );
            
            if (senderInfo) {
              // Notify about each specific message
              senderGroup.messages.forEach(messageId => {
                senderInfo.socket.emit('message_read', {
                  messageId,
                  conversationId,
                  readBy: socket.userId,
                  readByRole: socket.activeRole,
                  readAt: readAt.toISOString()
                });
              });
            }
          });

          // Broadcast conversation read event to all participants
          socket.to(`conversation_${conversationId}`).emit('conversation_read', {
            conversationId,
            readBy: socket.userId,
            readByRole: socket.activeRole,
            messageIds: messageIds.map(id => id.toString()),
            readAt: readAt.toISOString()
          });

          console.log(`📖 Marked ${unreadMessages.length} messages as read in conversation ${conversationId}`);
        }

        socket.emit('conversation_marked_read', { 
          conversationId, 
          messagesMarked: unreadMessages.length 
        });

      } catch (error) {
        console.error('Error marking conversation as read:', error);
        socket.emit('error', { message: 'Failed to mark conversation as read' });
      }
    });

    // Handle typing indicators with role info
    socket.on('typing_start', (data) => {
      const { conversationId } = data;
      socket.to(`conversation_${conversationId}`).emit('user_typing', {
        userId: socket.userId,
        userName: socket.user.name,
        userRole: socket.activeRole,
        conversationId,
        typing: true
      });
    });

    socket.on('typing_stop', (data) => {
      const { conversationId } = data;
      socket.to(`conversation_${conversationId}`).emit('user_typing', {
        userId: socket.userId,
        userRole: socket.activeRole,
        conversationId,
        typing: false
      });
    });

    // Handle message editing with role validation
    socket.on('edit_message', async (data) => {
      try {
        const { messageId, newContent } = data;

        // Find and update the message (only sender with same role can edit)
        const message = await Message.findOneAndUpdate(
          {
            _id: new ObjectId(messageId),
            sender: new ObjectId(socket.userId),
            senderRole: socket.activeRole, // Must match current active role
            messageType: 'text' // Only text messages can be edited
          },
          {
            content: newContent,
            isEdited: true,
            editedAt: new Date(),
            ...(message?.originalContent ? {} : { originalContent: message?.content })
          },
          { new: true }
        );

        if (message) {
          // Broadcast the edited message to conversation participants
          io.to(`conversation_${message.conversationId}`).emit('message_edited', {
            messageId,
            conversationId: message.conversationId,
            newContent,
            editedAt: message.editedAt,
            editedBy: socket.userId,
            editedByRole: socket.activeRole
          });

          socket.emit('message_edit_success', { messageId, newContent });
        } else {
          socket.emit('error', { message: 'Cannot edit this message' });
        }

      } catch (error) {
        console.error('Error editing message:', error);
        socket.emit('error', { message: 'Failed to edit message' });
      }
    });

    // Handle disconnect
    socket.on('disconnect', (reason) => {
      console.log(`🔌 User ${socket.user.name} (${socket.activeRole}) disconnected: ${reason}`);
      
      // Remove from active users
      activeUsers.delete(socket.userId);
      
      // Notify others user is offline
      socket.broadcast.emit('user_offline', {
        userId: socket.userId,
        activeRole: socket.activeRole,
        reason: reason
      });
    });

    // Handle errors
    socket.on('error', (error) => {
      console.error(`Socket error for user ${socket.userId} (${socket.activeRole}):`, error);
      socket.emit('error', { message: 'Socket error occurred' });
    });
  });

  console.log('🔗 Role-based Socket.IO server initialized');
  return io;
};

// Helper function to join user to all their conversation rooms for current role
async function joinUserConversations(socket) {
  try {
    const conversations = await Conversation.find({
      'participants.userId': new ObjectId(socket.userId),
      'participants.activeRole': socket.activeRole,
      isActive: true
    }).select('_id');

    // Only join if there are conversations
    if (conversations && conversations.length > 0) {
      conversations.forEach(conversation => {
        socket.join(`conversation_${conversation._id}`);
      });
      console.log(`User ${socket.user.name} (${socket.activeRole}) joined ${conversations.length} conversation rooms`);
    } else {
      console.log(`User ${socket.user.name} (${socket.activeRole}) has no active conversations to join`);
    }
  } catch (error) {
    console.error('Error joining user conversations:', error);
  }
}

// Get Socket.IO instance
export const getIO = () => {
  if (!io) {
    throw new Error('Socket.IO not initialized');
  }
  return io;
};

// Get active users
export const getActiveUsers = () => activeUsers;

// Get online users list with role information
export const getOnlineUsersList = () => {
  return Array.from(activeUsers.values()).map(user => ({
    userId: user.userId,
    userType: user.userType,
    activeRole: user.activeRole,
    name: user.user.name,
    connectedAt: user.connectedAt
  }));
};

// Utility function to emit to specific user with specific role
export const emitToUserWithRole = (userId, activeRole, event, data) => {
  const userInfo = Array.from(activeUsers.values()).find(
    user => user.userId === userId && user.activeRole === activeRole
  );
  if (userInfo && userInfo.socket) {
    userInfo.socket.emit(event, data);
    return true;
  }
  return false;
};

// Updated utility function to emit to specific user (any role)
export const emitToUser = (userId, event, data) => {
  const userInfo = activeUsers.get(userId);
  if (userInfo && userInfo.socket) {
    userInfo.socket.emit(event, data);
    return true;
  }
  return false;
};

// Utility function to emit to conversation participants
export const emitToConversation = (conversationId, event, data) => {
  if (io) {
    io.to(`conversation_${conversationId}`).emit(event, data);
  }
};

// Utility function to broadcast to all users of specific role
export const broadcastToActiveRole = (activeRole, event, data) => {
  activeUsers.forEach((userInfo) => {
    if (userInfo.activeRole === activeRole) {
      userInfo.socket.emit(event, data);
    }
  });
};
export const sendBookingNotificationToHost = async (bookingData) => {
  try {
    const { 
      bookingId, 
      propertyId, 
      hostId, 
      guestId, 
      guestName,
      propertyName,
      checkIn, 
      checkOut,
      totalAmount,
      guests,
      recipientRole = 'host',
      managementPlan = 'Host'
    } = bookingData;

    console.log('📨 Sending booking notification to host:', { bookingId, hostId, guestId });

    const conversationType = 'guest-host';

    // FIXED: Find existing conversation between guest and host (ANY context)
    // Look for any active conversation between these two users first
    let conversation = await Conversation.findOne({
      conversationType,
      isActive: true,
      $and: [
        {
          participants: {
            $elemMatch: {
              userId: new ObjectId(guestId),
              activeRole: 'guest'
            }
          }
        },
        {
          participants: {
            $elemMatch: {
              userId: new ObjectId(hostId),
              activeRole: 'host'
            }
          }
        }
      ]
    }).sort({ lastActivity: -1 }); // Get the most recent conversation

    // If conversation exists, update its context to include the property
    if (conversation) {
      console.log('✅ Found existing conversation:', conversation._id);
      
      // Update context to include booking info if not already set
      if (!conversation.context.propertyId || conversation.context.contextType !== 'booking') {
        conversation.context = {
          contextType: 'booking',
          propertyId: new ObjectId(propertyId)
        };
        await conversation.save();
        console.log('📝 Updated conversation context with booking info');
      }
    } else {
      // If no conversation exists, create a new one
      console.log('🆕 Creating new conversation for booking notification');
      
      conversation = new Conversation({
        participants: [
          {
            userId: new ObjectId(guestId),
            activeRole: 'guest'
          },
          {
            userId: new ObjectId(hostId),
            activeRole: 'host'
          }
        ],
        conversationType,
        context: {
          contextType: 'booking',
          propertyId: new ObjectId(propertyId)
        },
        isActive: true
      });

      await conversation.save();
      console.log('✅ Conversation created:', conversation._id);
    }

    // Format booking notification message
    const messageContent = `🎉 New Booking Received!\n\n` +
      `Guest: ${guestName}\n` +
      `Property: ${propertyName}\n` +
      `Check-in: ${new Date(checkIn).toLocaleDateString()}\n` +
      `Check-out: ${new Date(checkOut).toLocaleDateString()}\n` +
      `Guests: ${guests}\n` +
      `Total Amount: $${totalAmount}\n` +
      `Booking ID: ${bookingId}`;

    // Create system message in database
    const notificationMessage = new Message({
      sender: new ObjectId(guestId),
      senderRole: 'guest',
      conversationId: conversation._id,
      content: messageContent,
      messageType: 'booking_notification',
      isRead: false,
      metadata: {
        bookingId: new ObjectId(bookingId),
        propertyId: new ObjectId(propertyId),
        isSystemMessage: true
      }
    });

    await notificationMessage.save();

    // Update conversation's last message and activity
    await Conversation.findByIdAndUpdate(conversation._id, {
      lastMessage: notificationMessage._id,
      lastActivity: new Date()
    });

    // Get populated message for real-time delivery
    const populatedMessage = await Message.aggregate([
      { $match: { _id: notificationMessage._id } },
      {
        $lookup: {
          from: 'users',
          localField: 'sender',
          foreignField: '_id',
          as: 'senderData'
        }
      },
      {
        $project: {
          _id: 1,
          conversationId: 1,
          content: 1,
          messageType: 1,
          senderRole: 1,
          isRead: 1,
          createdAt: 1,
          metadata: 1,
          sender: {
            $arrayElemAt: [
              {
                $map: {
                  input: '$senderData',
                  in: {
                    _id: '$$this._id',
                    name: '$$this.fullname',
                    email: '$$this.email',
                    role: '$$this.role',
                    profileImage: '$$this.profileImage'
                  }
                }
              },
              0
            ]
          }
        }
      }
    ]);

    const messageWithSender = populatedMessage[0];

    // Send real-time notification to host if online
    const hostInfo = Array.from(activeUsers.values()).find(
      user => user.userId === hostId && user.activeRole === 'host'
    );

    if (hostInfo) {
      // If host is in this conversation, mark as read immediately
      if (hostInfo.currentConversation === conversation._id.toString()) {
        await Message.findByIdAndUpdate(notificationMessage._id, {
          isRead: true
        });
        messageWithSender.isRead = true;
      }

      // Emit to host's socket
      hostInfo.socket.emit('new_message', messageWithSender);
      hostInfo.socket.emit('booking_notification', {
        bookingId,
        conversationId: conversation._id,
        message: messageWithSender,
        propertyId,
        guestId
      });

      console.log(`✅ Real-time booking notification sent to host ${hostId}`);
    } else {
      console.log(`📧 Host ${hostId} is offline - notification saved in conversation`);
    }

    // Emit to conversation room (in case both are in the room)
    if (io) {
      io.to(`conversation_${conversation._id}`).emit('new_message', messageWithSender);
    }

    // Send notification to guest as well (confirmation)
    const guestInfo = Array.from(activeUsers.values()).find(
      user => user.userId === guestId && user.activeRole === 'guest'
    );

    if (guestInfo) {
      guestInfo.socket.emit('booking_confirmation_sent', {
        bookingId,
        conversationId: conversation._id,
        hostId,
        message: 'Booking notification sent to host'
      });
    }

    return {
      success: true,
      conversationId: conversation._id,
      messageId: notificationMessage._id
    };

  } catch (error) {
    console.error('❌ Error sending booking notification:', error);
    throw error;
  }
};

// Utility function to broadcast to all users
export const broadcastToAll = (event, data) => {
  if (io) {
    io.emit(event, data);
  }
};

// Enhanced utility function to notify conversation participants about new messages
export const notifyNewMessage = async (conversationId, message) => {
  try {
    const conversation = await Conversation.findById(conversationId)
      .populate('participants.userId', 'fullname email role profileImage');
    
    if (conversation) {
      conversation.participants.forEach(participant => {
        if (participant.userId._id.toString() !== message.sender.toString()) {
          // Find online user with matching role
          const targetUser = Array.from(activeUsers.values()).find(
            user => user.userId === participant.userId._id.toString() && 
                   user.activeRole === participant.activeRole
          );
          
          if (targetUser) {
            targetUser.socket.emit('new_message_notification', {
              conversationId,
              message,
              conversationType: conversation.conversationType,
              from: conversation.participants.find(p => 
                p.userId._id.toString() === message.sender.toString()
              )
            });
          }
        }
      });
    }
  } catch (error) {
    console.error('Error notifying new message:', error);
  }
};