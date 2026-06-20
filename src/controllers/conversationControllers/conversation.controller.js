// controllers/conversation.controller.js
import conversationService from '../../services/conversation.service.js';
import { getActiveUsers } from '../../socket/socketManager.js'; 

const getMyConversations = async (req, res) => {
  try {
    const user_id = req.user._id;
    
    const conversations = await conversationService.getMyConversations(user_id);
    
    res.status(200).json({
      success: true,
      message: 'Conversations retrieved successfully',
      count: conversations.length,
      data: conversations
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
const getGuesConversations = async (req,res)=>{
 try {
    const user_id = req.user._id;
    
    const conversations = await conversationService.getGuestConversations(user_id);
    
    res.status(200).json({
      success: true,
      message: 'Conversations retrieved successfully',
      count: conversations.length,
      data: conversations
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
}

const searchGuestConversationsController = async (req, res) => {
  try {
    const userId = req.user._id; // Assuming user ID comes from auth middleware
    const { query } = req.query; // Get search query from query params

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const conversations = await conversationService.searchGuestConversations(userId, query);

    return res.status(200).json({
      success: true,
      data: conversations,
      count: conversations.length
    });
  } catch (error) {
    console.error('Error searching guest conversations:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to search conversations'
    });
  }
};

const getAdminConversations = async (req, res) => {
  try {
    const admin_id = req.admin._id;
    
    const conversations = await conversationService.getAdminConversations(admin_id);
    
    res.status(200).json({
      success: true,
      message: 'Conversations retrieved successfully',
      count: conversations.length,
      data: conversations
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
const searchAdminConversationsController = async (req, res) => {
  try {
    const adminId = req.user._id; // Assuming admin ID comes from auth middleware
    const { query } = req.query; // Get search query from query params

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    // Optional: Check if user has admin role
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Admin access required'
      });
    }

    const conversations = await conversationService.searchAdminConversations(adminId, query);

    return res.status(200).json({
      success: true,
      data: conversations,
      count: conversations.length
    });
  } catch (error) {
    console.error('Error searching admin conversations:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to search conversations'
    });
  }
};
const getConversationMessages = async (req, res) => {
  try {
      console.log(req.params.conversationId);
    const { conversationId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const user_id = req.user._id;
  
    

    const result = await conversationService.getConversationMessages(
      conversationId, 
      user_id, 
      page, 
      limit
    );

    res.status(200).json({
      success: true,
      message: 'Messages retrieved successfully',
      data: result
    });

  } catch (error) {
    const statusCode = error.message === 'Access denied to conversation or conversation not found' ? 403 : 500;
    res.status(statusCode).json({
      success: false,
      message: error.message
    });
  }
};

const createConversation = async (req, res) => {
  try {
    const user_id = req.user._id;

    const result = await conversationService.createConversation(req.body, user_id);

    const statusCode = result.isNew ? 201 : 200;
    const message = result.isNew ? 
      'Conversation created successfully' : 
      'Conversation already exists';

    res.status(statusCode).json({
      success: true,
      message,
      data: result
    });

  } catch (error) {
    const statusCode = error.message === 'Cannot create conversation with yourself' ? 400 : 500;
    res.status(statusCode).json({
      success: false,
      message: error.message,
      error: error.name === 'ValidationError' ? error.errors : null
    });
  }
};

const getConversationById = async (req, res) => {
  try {
    const user_id = req.user._id;
    
    const conversation = await conversationService.getConversationById(req.params.id, user_id);

    res.status(200).json({
      success: true,
      message: 'Conversation retrieved successfully',
      data: conversation
    });

  } catch (error) {
    res.status(error.message === 'Conversation not found' ? 404 : 500).json({
      success: false,
      message: error.message
    });
  }
};

const deleteConversation = async (req, res) => {
  try {
    const user_id = req.user._id;
    
    const conversation = await conversationService.deleteConversation(req.params.id, user_id);

    res.status(200).json({
      success: true,
      message: 'Conversation deleted successfully',
      data: conversation
    });

  } catch (error) {
    res.status(error.message === 'Conversation not found' ? 404 : 500).json({
      success: false,
      message: error.message
    });
  }
};

const getParticipantsStatus = async (req, res) => {
  try {
    const user_id = req.user._id;
    const activeUsers = getActiveUsers();

    const participantsStatus = await conversationService.getParticipantsStatus(
      req.params.id, 
      user_id, 
      activeUsers
    );

    res.status(200).json({
      success: true,
      message: 'Participants status retrieved successfully',
      data: {
        conversationId: req.params.id,
        participants: participantsStatus
      }
    });

  } catch (error) {
    res.status(error.message === 'Conversation not found' ? 404 : 500).json({
      success: false,
      message: error.message
    });
  }
};

const searchConversationsController = async (req, res) => {
  try {
    // Get userId from either user or admin
    const userId = req.user?._id || req.admin?._id;
    
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: User not authenticated"
      });
    }

    // Get search query from query params
    const { query } = req.query;

    if (!query || query.trim() === "") {
      return res.status(400).json({
        success: false,
        message: "Search query is required"
      });
    }

    // Call service to search conversations
    const results = await conversationService.searchConversations(userId, query);

    return res.status(200).json({
      success: true,
      message: "Search completed successfully",
      count: results.length,
      data: results
    });

  } catch (error) {
    console.error("Search conversations error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to search conversations",
      error: error.message
    });
  }
};
export default {
  getMyConversations,
  getConversationMessages,
  createConversation,
  getConversationById,
  deleteConversation,
  getParticipantsStatus,
  getGuesConversations,
  getAdminConversations,
  searchConversationsController,
  searchGuestConversationsController,
  searchAdminConversationsController
};