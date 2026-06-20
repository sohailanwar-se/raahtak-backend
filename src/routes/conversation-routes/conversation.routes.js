// routes/conversation.routes.js
import express from 'express';
import conversationController from '../../controllers/conversationControllers/conversation.controller.js';
import auth_middleware from "../../Middlewares/authMiddleware.js";

const conversation_router = express.Router();

// Apply authentication middleware to all routes


// Get all conversations for authenticated user
conversation_router.get('/my-conversations',auth_middleware.auth_user, conversationController.getMyConversations);
conversation_router.get('/guest-conversations',auth_middleware.auth_user, conversationController.getGuesConversations);
conversation_router.get('/admin-conversations',auth_middleware.auth_user,auth_middleware.auth_admin, conversationController.getAdminConversations);
conversation_router.get('/search',auth_middleware.auth_user, conversationController.searchConversationsController);
conversation_router.get('/guest/search',auth_middleware.auth_user, conversationController.searchGuestConversationsController);
conversation_router.get('/admin/search',auth_middleware.auth_user,auth_middleware.auth_admin, conversationController.searchAdminConversationsController);

// Get conversation by ID
conversation_router.get('/:id', conversationController.getConversationById);

// Get messages for a specific conversation with pagination
conversation_router.get('/:conversationId/messages',auth_middleware.auth_user, conversationController.getConversationMessages);

// Create new conversation
conversation_router.post('/create',auth_middleware.auth_user, conversationController.createConversation);

// Get participants status for a conversation
conversation_router.get('/:id/participants-status', conversationController.getParticipantsStatus);

// Delete conversation (soft delete)
conversation_router.delete('/:id', conversationController.deleteConversation);

export default conversation_router;