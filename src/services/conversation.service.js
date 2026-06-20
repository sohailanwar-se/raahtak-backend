// services/conversation.service.js
import Conversation from '../models/conversation.model.js';
import Message from '../models/message.model.js';
import mongoose from 'mongoose';
const { ObjectId } = mongoose.Types;
import LocalPartnerInvitation from '../models/local_partner_invitation.model.js';

const getMyConversations = async (userId) => {
  try {
    // -----------------------
    // 1. Fetch existing conversations
    // -----------------------
    const conversations = await Conversation.aggregate([
      {
        $match: {
          'participants.userId': new ObjectId(userId),
          isActive: true
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "participants.userId",
          foreignField: "_id",
          as: "participantsData"
        }
      },
      {
        $lookup: {
          from: "messages",
          localField: "lastMessage",
          foreignField: "_id",
          as: "lastMessageData"
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "lastMessageData.sender",
          foreignField: "_id",
          as: "lastMessageSender"
        }
      },
      {
        $lookup: {
          from: "messages",
          let: { conversationId: "$_id", currentUserId: new ObjectId(userId) },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$conversationId", "$$conversationId"] },
                    { $ne: ["$sender", "$$currentUserId"] },
                    { $eq: ["$isRead", false] }
                  ]
                }
              }
            },
            { $count: "unreadCount" }
          ],
          as: "unreadData"
        }
      },
      {
        $project: {
          _id: 1,
          lastActivity: 1,
          createdAt: 1,
          updatedAt: 1,

          unreadCount: {
            $ifNull: [{ $arrayElemAt: ["$unreadData.unreadCount", 0] }, 0]
          },

          participant: {
            $arrayElemAt: [
              {
                $map: {
                  input: {
                    $filter: {
                      input: "$participantsData",
                      cond: { $ne: ["$$this._id", new ObjectId(userId)] }
                    }
                  },
                  in: {
                    _id: "$$this._id",
                    name: "$$this.fullname",
                    email: "$$this.email",
                    role: "$$this.role",
                    profileImage: "$$this.profileImage"
                  }
                }
              },
              0
            ]
          },

          lastMessage: {
            $cond: {
              if: { $gt: [{ $size: "$lastMessageData" }, 0] },
              then: {
                _id: { $arrayElemAt: ["$lastMessageData._id", 0] },
                content: { $arrayElemAt: ["$lastMessageData.content", 0] },
                messageType: { $arrayElemAt: ["$lastMessageData.messageType", 0] },
                createdAt: { $arrayElemAt: ["$lastMessageData.createdAt", 0] },
                isRead: { $arrayElemAt: ["$lastMessageData.isRead", 0] },
                fileUrl: { $arrayElemAt: ["$lastMessageData.fileUrl", 0] },
                fileName: { $arrayElemAt: ["$lastMessageData.fileName", 0] },
                sender: {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: "$lastMessageSender",
                        in: {
                          _id: "$$this._id",
                          name: "$$this.fullname",
                          email: "$$this.email"
                        }
                      }
                    },
                    0
                  ]
                }
              },
              else: null
            }
          }
        }
      },
      { $match: { participant: { $ne: null } } }
    ]);

    // -----------------------
    // 2. Fetch accepted invitations
    // -----------------------
    const invitations = await LocalPartnerInvitation.aggregate([
      {
        $match: {
          status: "accepted",
          $or: [
            { host_id: new ObjectId(userId) },
            { local_partner_id: new ObjectId(userId) }
          ]
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "host_id",
          foreignField: "_id",
          as: "host"
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "local_partner_id",
          foreignField: "_id",
          as: "localPartner"
        }
      },
      {
        $project: {
          _id: 1,
          lastActivity: "$updatedAt",
          createdAt: 1,
          updatedAt: 1,
          lastMessage: { $literal: null },
          unreadCount: { $literal: 0 },
          participant: {
            $cond: {
              if: { $eq: ["$host_id", new ObjectId(userId)] },
              then: {
                _id: { $arrayElemAt: ["$localPartner._id", 0] },
                name: { $arrayElemAt: ["$localPartner.fullname", 0] },
                email: { $arrayElemAt: ["$localPartner.email", 0] },
                role: { $arrayElemAt: ["$localPartner.role", 0] },
                profileImage: { $arrayElemAt: ["$localPartner.profileImage", 0] }
              },
              else: {
                _id: { $arrayElemAt: ["$host._id", 0] },
                name: { $arrayElemAt: ["$host.fullname", 0] },
                email: { $arrayElemAt: ["$host.email", 0] },
                role: { $arrayElemAt: ["$host.role", 0] },
                profileImage: { $arrayElemAt: ["$host.profileImage", 0] }
              }
            }
          }
        }
      }
    ]);

    // -----------------------
    // 3. Merge conversations + invitations
    // -----------------------
    const convMap = new Map();

    // Insert conversations
    conversations.forEach(conv => {
      convMap.set(conv.participant._id.toString(), conv);
    });

    // Insert invitations only if no conversation exists
    invitations.forEach(inv => {
      const participantId = inv.participant._id.toString();
      if (!convMap.has(participantId)) {
        convMap.set(participantId, inv);
      }
    });

    // Final merged list
    const merged = Array.from(convMap.values());

    // -----------------------
    // 4. Sort by lastActivity
    // -----------------------
    merged.sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));

    return merged;
  } catch (error) {
    throw new Error(error.message);
  }
};

const searchConversations = async (userId, searchQuery) => {
  try {
    if (!searchQuery || searchQuery.trim() === "") {
      throw new Error("Search query is required");
    }

    const searchRegex = new RegExp(searchQuery.trim(), 'i');

    // -----------------------
    // 1. Search in conversations
    // -----------------------
    const conversations = await Conversation.aggregate([
      {
        $match: {
          'participants.userId': new ObjectId(userId),
          isActive: true
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "participants.userId",
          foreignField: "_id",
          as: "participantsData"
        }
      },
      {
        $lookup: {
          from: "messages",
          localField: "lastMessage",
          foreignField: "_id",
          as: "lastMessageData"
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "lastMessageData.sender",
          foreignField: "_id",
          as: "lastMessageSender"
        }
      },
      {
        $lookup: {
          from: "messages",
          let: { conversationId: "$_id", currentUserId: new ObjectId(userId) },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$conversationId", "$$conversationId"] },
                    { $ne: ["$sender", "$$currentUserId"] },
                    { $eq: ["$isRead", false] }
                  ]
                }
              }
            },
            { $count: "unreadCount" }
          ],
          as: "unreadData"
        }
      },
      {
        $project: {
          _id: 1,
          lastActivity: 1,
          createdAt: 1,
          updatedAt: 1,

          unreadCount: {
            $ifNull: [{ $arrayElemAt: ["$unreadData.unreadCount", 0] }, 0]
          },

          participant: {
            $arrayElemAt: [
              {
                $map: {
                  input: {
                    $filter: {
                      input: "$participantsData",
                      cond: { $ne: ["$$this._id", new ObjectId(userId)] }
                    }
                  },
                  in: {
                    _id: "$$this._id",
                    name: "$$this.fullname",
                    email: "$$this.email",
                    role: "$$this.role",
                    profileImage: "$$this.profileImage"
                  }
                }
              },
              0
            ]
          },

          lastMessage: {
            $cond: {
              if: { $gt: [{ $size: "$lastMessageData" }, 0] },
              then: {
                _id: { $arrayElemAt: ["$lastMessageData._id", 0] },
                content: { $arrayElemAt: ["$lastMessageData.content", 0] },
                messageType: { $arrayElemAt: ["$lastMessageData.messageType", 0] },
                createdAt: { $arrayElemAt: ["$lastMessageData.createdAt", 0] },
                isRead: { $arrayElemAt: ["$lastMessageData.isRead", 0] },
                fileUrl: { $arrayElemAt: ["$lastMessageData.fileUrl", 0] },
                fileName: { $arrayElemAt: ["$lastMessageData.fileName", 0] },
                sender: {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: "$lastMessageSender",
                        in: {
                          _id: "$$this._id",
                          name: "$$this.fullname",
                          email: "$$this.email"
                        }
                      }
                    },
                    0
                  ]
                }
              },
              else: null
            }
          }
        }
      },
      {
        $match: {
          participant: { $ne: null },
          $or: [
            { "participant.name": searchRegex },
            { "participant.email": searchRegex },
            { "lastMessage.content": searchRegex }
          ]
        }
      }
    ]);

    // -----------------------
    // 2. Search in invitations
    // -----------------------
    const invitations = await LocalPartnerInvitation.aggregate([
      {
        $match: {
          status: "accepted",
          $or: [
            { host_id: new ObjectId(userId) },
            { local_partner_id: new ObjectId(userId) }
          ]
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "host_id",
          foreignField: "_id",
          as: "host"
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "local_partner_id",
          foreignField: "_id",
          as: "localPartner"
        }
      },
      {
        $project: {
          _id: 1,
          lastActivity: "$updatedAt",
          createdAt: 1,
          updatedAt: 1,
          lastMessage: { $literal: null },
          unreadCount: { $literal: 0 },
          participant: {
            $cond: {
              if: { $eq: ["$host_id", new ObjectId(userId)] },
              then: {
                _id: { $arrayElemAt: ["$localPartner._id", 0] },
                name: { $arrayElemAt: ["$localPartner.fullname", 0] },
                email: { $arrayElemAt: ["$localPartner.email", 0] },
                role: { $arrayElemAt: ["$localPartner.role", 0] },
                profileImage: { $arrayElemAt: ["$localPartner.profileImage", 0] }
              },
              else: {
                _id: { $arrayElemAt: ["$host._id", 0] },
                name: { $arrayElemAt: ["$host.fullname", 0] },
                email: { $arrayElemAt: ["$host.email", 0] },
                role: { $arrayElemAt: ["$host.role", 0] },
                profileImage: { $arrayElemAt: ["$host.profileImage", 0] }
              }
            }
          }
        }
      },
      {
        $match: {
          $or: [
            { "participant.name": searchRegex },
            { "participant.email": searchRegex }
          ]
        }
      }
    ]);

    // -----------------------
    // 3. Merge conversations + invitations
    // -----------------------
    const convMap = new Map();

    // Insert conversations
    conversations.forEach(conv => {
      convMap.set(conv.participant._id.toString(), conv);
    });

    // Insert invitations only if no conversation exists
    invitations.forEach(inv => {
      const participantId = inv.participant._id.toString();
      if (!convMap.has(participantId)) {
        convMap.set(participantId, inv);
      }
    });

    // Final merged list
    const results = Array.from(convMap.values());

    // -----------------------
    // 4. Sort by lastActivity
    // -----------------------
    results.sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));

    return results;
  } catch (error) {
    throw new Error(error.message);
  }
};

const getGuestConversations = async (userId) => {
  
  try {
    // -----------------------
    // 1. Fetch existing conversations with complete data
    // -----------------------
   const conversations = await Conversation.aggregate([
  {
    $match: {
      'participants.userId': new ObjectId(userId),
      isActive: true,
      // Only get conversations where this user is participating as guest
      'participants': {
        $elemMatch: {
          userId: new ObjectId(userId),
          activeRole: 'guest'
        }
      }
    }
  },
  {
    $lookup: {
      from: "users",
      localField: "participants.userId",
      foreignField: "_id",
      as: "participantsData"
    }
  },
  {
    $lookup: {
      from: "messages",
      localField: "lastMessage",
      foreignField: "_id",
      as: "lastMessageData"
    }
  },
  {
    $lookup: {
      from: "users",
      localField: "lastMessageData.sender",
      foreignField: "_id",
      as: "lastMessageSender"
    }
  },
  {
    $lookup: {
      from: "messages",
      let: { conversationId: "$_id", currentUserId: new ObjectId(userId) },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [
                { $eq: ["$conversationId", "$$conversationId"] },
                { $ne: ["$sender", "$$currentUserId"] },
                { $eq: ["$isRead", false] }
              ]
            }
          }
        },
        { $count: "unreadCount" }
      ],
      as: "unreadData"
    }
  },
  {
    $addFields: {
      // Find the other participant (different user OR same user with different role)
      participant: {
        $let: {
          vars: {
            currentUserParticipant: {
              $arrayElemAt: [
                {
                  $filter: {
                    input: "$participants",
                    cond: { $eq: ["$$this.userId", new ObjectId(userId)] }
                  }
                },
                0
              ]
            }
          },
          in: {
            $let: {
              vars: {
                otherParticipant: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: "$participants",
                        cond: {
                          $or: [
                            // Different user
                            { $ne: ["$$this.userId", new ObjectId(userId)] },
                            // Same user but different role
                            {
                              $and: [
                                { $eq: ["$$this.userId", new ObjectId(userId)] },
                                { $ne: ["$$this.activeRole", "$$currentUserParticipant.activeRole"] }
                              ]
                            }
                          ]
                        }
                      }
                    },
                    0
                  ]
                }
              },
              in: {
                $let: {
                  vars: {
                    userData: {
                      $arrayElemAt: [
                        {
                          $filter: {
                            input: "$participantsData",
                            cond: { $eq: ["$$this._id", "$$otherParticipant.userId"] }
                          }
                        },
                        0
                      ]
                    }
                  },
                  in: {
                    _id: "$$userData._id",
                    name: "$$userData.fullname",
                    fullname: "$$userData.fullname",
                    email: "$$userData.email",
                    role: "$$userData.role",
                    profileImage: "$$userData.profileImage",
                    profile_image: "$$userData.profileImage",
                    activeRole: "$$otherParticipant.activeRole"
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  {
    $project: {
      _id: 1,
      conversationType: 1,
      lastActivity: 1,
      createdAt: 1,
      updatedAt: 1,
      participant: 1,
      unreadCount: {
        $ifNull: [{ $arrayElemAt: ["$unreadData.unreadCount", 0] }, 0]
      },
      lastMessage: {
        $cond: {
          if: { $gt: [{ $size: "$lastMessageData" }, 0] },
          then: {
            _id: { $arrayElemAt: ["$lastMessageData._id", 0] },
            content: { $arrayElemAt: ["$lastMessageData.content", 0] },
            messageType: { $arrayElemAt: ["$lastMessageData.messageType", 0] },
            createdAt: { $arrayElemAt: ["$lastMessageData.createdAt", 0] },
            isRead: { $arrayElemAt: ["$lastMessageData.isRead", 0] },
            fileUrl: { $arrayElemAt: ["$lastMessageData.fileUrl", 0] },
            fileName: { $arrayElemAt: ["$lastMessageData.fileName", 0] },
            sender: {
              $arrayElemAt: [
                {
                  $map: {
                    input: "$lastMessageSender",
                    in: {
                      _id: "$$this._id",
                      name: "$$this.fullname",
                      email: "$$this.email"
                    }
                  }
                },
                0
              ]
            }
          },
          else: null
        }
      }
    }
  },
  { $match: { participant: { $ne: null } } },
  { $sort: { lastActivity: -1 } }
]);

    // -----------------------
    // 2. Sort by lastActivity and return
    // -----------------------
    conversations.sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));

    return conversations;
  } catch (error) {
    throw new Error(error.message);
  }
};
const searchGuestConversations = async (userId, searchQuery) => {
  try {
    if (!searchQuery || searchQuery.trim() === '') {
      // If no search query, return all conversations
      return await getGuestConversations(userId);
    }

    const searchRegex = new RegExp(searchQuery.trim(), 'i'); // Case-insensitive search

    const conversations = await Conversation.aggregate([
      {
        $match: {
          'participants.userId': new ObjectId(userId),
          isActive: true,
          // Only get conversations where this user is participating as guest
          'participants': {
            $elemMatch: {
              userId: new ObjectId(userId),
              activeRole: 'guest'
            }
          }
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "participants.userId",
          foreignField: "_id",
          as: "participantsData"
        }
      },
      {
        $lookup: {
          from: "messages",
          localField: "lastMessage",
          foreignField: "_id",
          as: "lastMessageData"
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "lastMessageData.sender",
          foreignField: "_id",
          as: "lastMessageSender"
        }
      },
      {
        $lookup: {
          from: "messages",
          let: { conversationId: "$_id", currentUserId: new ObjectId(userId) },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$conversationId", "$$conversationId"] },
                    { $ne: ["$sender", "$$currentUserId"] },
                    { $eq: ["$isRead", false] }
                  ]
                }
              }
            },
            { $count: "unreadCount" }
          ],
          as: "unreadData"
        }
      },
      {
        $addFields: {
          // Find the other participant
          participant: {
            $let: {
              vars: {
                currentUserParticipant: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: "$participants",
                        cond: { $eq: ["$$this.userId", new ObjectId(userId)] }
                      }
                    },
                    0
                  ]
                }
              },
              in: {
                $let: {
                  vars: {
                    otherParticipant: {
                      $arrayElemAt: [
                        {
                          $filter: {
                            input: "$participants",
                            cond: {
                              $or: [
                                { $ne: ["$$this.userId", new ObjectId(userId)] },
                                {
                                  $and: [
                                    { $eq: ["$$this.userId", new ObjectId(userId)] },
                                    { $ne: ["$$this.activeRole", "$$currentUserParticipant.activeRole"] }
                                  ]
                                }
                              ]
                            }
                          }
                        },
                        0
                      ]
                    }
                  },
                  in: {
                    $let: {
                      vars: {
                        userData: {
                          $arrayElemAt: [
                            {
                              $filter: {
                                input: "$participantsData",
                                cond: { $eq: ["$$this._id", "$$otherParticipant.userId"] }
                              }
                            },
                            0
                          ]
                        }
                      },
                      in: {
                        _id: "$$userData._id",
                        name: "$$userData.fullname",
                        fullname: "$$userData.fullname",
                        email: "$$userData.email",
                        role: "$$userData.role",
                        profileImage: "$$userData.profileImage",
                        profile_image: "$$userData.profileImage",
                        activeRole: "$$otherParticipant.activeRole"
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        $project: {
          _id: 1,
          conversationType: 1,
          lastActivity: 1,
          createdAt: 1,
          updatedAt: 1,
          participant: 1,
          unreadCount: {
            $ifNull: [{ $arrayElemAt: ["$unreadData.unreadCount", 0] }, 0]
          },
          lastMessage: {
            $cond: {
              if: { $gt: [{ $size: "$lastMessageData" }, 0] },
              then: {
                _id: { $arrayElemAt: ["$lastMessageData._id", 0] },
                content: { $arrayElemAt: ["$lastMessageData.content", 0] },
                messageType: { $arrayElemAt: ["$lastMessageData.messageType", 0] },
                createdAt: { $arrayElemAt: ["$lastMessageData.createdAt", 0] },
                isRead: { $arrayElemAt: ["$lastMessageData.isRead", 0] },
                fileUrl: { $arrayElemAt: ["$lastMessageData.fileUrl", 0] },
                fileName: { $arrayElemAt: ["$lastMessageData.fileName", 0] },
                sender: {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: "$lastMessageSender",
                        in: {
                          _id: "$$this._id",
                          name: "$$this.fullname",
                          email: "$$this.email"
                        }
                      }
                    },
                    0
                  ]
                }
              },
              else: null
            }
          }
        }
      },
      {
        $match: {
          participant: { $ne: null },
          // Search filter: match participant name, email, or last message content
          $or: [
            { "participant.fullname": { $regex: searchRegex } },
            { "participant.name": { $regex: searchRegex } },
            { "participant.email": { $regex: searchRegex } },
            { "lastMessage.content": { $regex: searchRegex } }
          ]
        }
      },
      { $sort: { lastActivity: -1 } }
    ]);

    // Sort by lastActivity
    conversations.sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));

    return conversations;
  } catch (error) {
    throw new Error(error.message);
  }
};
const getAdminConversations = async (adminId) => {
  try {
    // -----------------------
    // 1. Fetch existing conversations with complete data
    // -----------------------
    const conversations = await Conversation.aggregate([
      {
        $match: {
          'participants.userId': new ObjectId(adminId),
          isActive: true
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "participants.userId",
          foreignField: "_id",
          as: "participantsData"
        }
      },
      {
        $lookup: {
          from: "messages",
          localField: "lastMessage",
          foreignField: "_id",
          as: "lastMessageData"
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "lastMessageData.sender",
          foreignField: "_id",
          as: "lastMessageSender"
        }
      },
      {
        $lookup: {
          from: "messages",
          let: { conversationId: "$_id", currentAdminId: new ObjectId(adminId) },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$conversationId", "$$conversationId"] },
                    { $ne: ["$sender", "$$currentAdminId"] },
                    { $eq: ["$isRead", false] }
                  ]
                }
              }
            },
            { $count: "unreadCount" }
          ],
          as: "unreadData"
        }
      },
      {
        $addFields: {
          // Find the other participant (different user OR same user with different role)
          participant: {
            $let: {
              vars: {
                currentAdminParticipant: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: "$participants",
                        cond: { $eq: ["$$this.userId", new ObjectId(adminId)] }
                      }
                    },
                    0
                  ]
                }
              },
              in: {
                $let: {
                  vars: {
                    otherParticipant: {
                      $arrayElemAt: [
                        {
                          $filter: {
                            input: "$participants",
                            cond: {
                              $or: [
                                // Different user
                                { $ne: ["$$this.userId", new ObjectId(adminId)] },
                                // Same user but different role
                                {
                                  $and: [
                                    { $eq: ["$$this.userId", new ObjectId(adminId)] },
                                    { $ne: ["$$this.activeRole", "$$currentAdminParticipant.activeRole"] }
                                  ]
                                }
                              ]
                            }
                          }
                        },
                        0
                      ]
                    }
                  },
                  in: {
                    $let: {
                      vars: {
                        userData: {
                          $arrayElemAt: [
                            {
                              $filter: {
                                input: "$participantsData",
                                cond: { $eq: ["$$this._id", "$$otherParticipant.userId"] }
                              }
                            },
                            0
                          ]
                        }
                      },
                      in: {
                        _id: "$$userData._id",
                        name: "$$userData.fullname",
                        fullname: "$$userData.fullname",
                        email: "$$userData.email",
                        role: "$$userData.role",
                        profileImage: "$$userData.profileImage",
                        profile_image: "$$userData.profileImage",
                        activeRole: "$$otherParticipant.activeRole"
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        $project: {
          _id: 1,
          conversationType: 1,
          lastActivity: 1,
          createdAt: 1,
          updatedAt: 1,
          participant: 1,
          unreadCount: {
            $ifNull: [{ $arrayElemAt: ["$unreadData.unreadCount", 0] }, 0]
          },
          lastMessage: {
            $cond: {
              if: { $gt: [{ $size: "$lastMessageData" }, 0] },
              then: {
                _id: { $arrayElemAt: ["$lastMessageData._id", 0] },
                content: { $arrayElemAt: ["$lastMessageData.content", 0] },
                messageType: { $arrayElemAt: ["$lastMessageData.messageType", 0] },
                createdAt: { $arrayElemAt: ["$lastMessageData.createdAt", 0] },
                isRead: { $arrayElemAt: ["$lastMessageData.isRead", 0] },
                fileUrl: { $arrayElemAt: ["$lastMessageData.fileUrl", 0] },
                fileName: { $arrayElemAt: ["$lastMessageData.fileName", 0] },
                sender: {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: "$lastMessageSender",
                        in: {
                          _id: "$$this._id",
                          name: "$$this.fullname",
                          email: "$$this.email"
                        }
                      }
                    },
                    0
                  ]
                }
              },
              else: null
            }
          }
        }
      },
      { $match: { participant: { $ne: null } } },
      { $sort: { lastActivity: -1 } }
    ]);

    // -----------------------
    // 2. Sort by lastActivity and return
    // -----------------------
    conversations.sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));

    return conversations;
  } catch (error) {
    throw new Error(error.message);
  }
};
const searchAdminConversations = async (adminId, searchQuery) => {
  try {
    if (!searchQuery || searchQuery.trim() === '') {
      // If no search query, return all conversations
      return await getAdminConversations(adminId);
    }

    const searchRegex = new RegExp(searchQuery.trim(), 'i'); // Case-insensitive search

    const conversations = await Conversation.aggregate([
      {
        $match: {
          'participants.userId': new ObjectId(adminId),
          isActive: true
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "participants.userId",
          foreignField: "_id",
          as: "participantsData"
        }
      },
      {
        $lookup: {
          from: "messages",
          localField: "lastMessage",
          foreignField: "_id",
          as: "lastMessageData"
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "lastMessageData.sender",
          foreignField: "_id",
          as: "lastMessageSender"
        }
      },
      {
        $lookup: {
          from: "messages",
          let: { conversationId: "$_id", currentAdminId: new ObjectId(adminId) },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$conversationId", "$$conversationId"] },
                    { $ne: ["$sender", "$$currentAdminId"] },
                    { $eq: ["$isRead", false] }
                  ]
                }
              }
            },
            { $count: "unreadCount" }
          ],
          as: "unreadData"
        }
      },
      {
        $addFields: {
          // Find the other participant
          participant: {
            $let: {
              vars: {
                currentAdminParticipant: {
                  $arrayElemAt: [
                    {
                      $filter: {
                        input: "$participants",
                        cond: { $eq: ["$$this.userId", new ObjectId(adminId)] }
                      }
                    },
                    0
                  ]
                }
              },
              in: {
                $let: {
                  vars: {
                    otherParticipant: {
                      $arrayElemAt: [
                        {
                          $filter: {
                            input: "$participants",
                            cond: {
                              $or: [
                                { $ne: ["$$this.userId", new ObjectId(adminId)] },
                                {
                                  $and: [
                                    { $eq: ["$$this.userId", new ObjectId(adminId)] },
                                    { $ne: ["$$this.activeRole", "$$currentAdminParticipant.activeRole"] }
                                  ]
                                }
                              ]
                            }
                          }
                        },
                        0
                      ]
                    }
                  },
                  in: {
                    $let: {
                      vars: {
                        userData: {
                          $arrayElemAt: [
                            {
                              $filter: {
                                input: "$participantsData",
                                cond: { $eq: ["$$this._id", "$$otherParticipant.userId"] }
                              }
                            },
                            0
                          ]
                        }
                      },
                      in: {
                        _id: "$$userData._id",
                        name: "$$userData.fullname",
                        fullname: "$$userData.fullname",
                        email: "$$userData.email",
                        role: "$$userData.role",
                        profileImage: "$$userData.profileImage",
                        profile_image: "$$userData.profileImage",
                        activeRole: "$$otherParticipant.activeRole"
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        $project: {
          _id: 1,
          conversationType: 1,
          lastActivity: 1,
          createdAt: 1,
          updatedAt: 1,
          participant: 1,
          unreadCount: {
            $ifNull: [{ $arrayElemAt: ["$unreadData.unreadCount", 0] }, 0]
          },
          lastMessage: {
            $cond: {
              if: { $gt: [{ $size: "$lastMessageData" }, 0] },
              then: {
                _id: { $arrayElemAt: ["$lastMessageData._id", 0] },
                content: { $arrayElemAt: ["$lastMessageData.content", 0] },
                messageType: { $arrayElemAt: ["$lastMessageData.messageType", 0] },
                createdAt: { $arrayElemAt: ["$lastMessageData.createdAt", 0] },
                isRead: { $arrayElemAt: ["$lastMessageData.isRead", 0] },
                fileUrl: { $arrayElemAt: ["$lastMessageData.fileUrl", 0] },
                fileName: { $arrayElemAt: ["$lastMessageData.fileName", 0] },
                sender: {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: "$lastMessageSender",
                        in: {
                          _id: "$$this._id",
                          name: "$$this.fullname",
                          email: "$$this.email"
                        }
                      }
                    },
                    0
                  ]
                }
              },
              else: null
            }
          }
        }
      },
      {
        $match: {
          participant: { $ne: null },
          // Search filter: match participant name, email, or last message content
          $or: [
            { "participant.fullname": { $regex: searchRegex } },
            { "participant.name": { $regex: searchRegex } },
            { "participant.email": { $regex: searchRegex } },
            { "lastMessage.content": { $regex: searchRegex } }
          ]
        }
      },
      { $sort: { lastActivity: -1 } }
    ]);

    // Sort by lastActivity
    conversations.sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));

    return conversations;
  } catch (error) {
    throw new Error(error.message);
  }
};
const getConversationMessages = async (conversationId, userId, page = 1, limit = 50) => {
  try {
    // Verify user is participant using aggregation
    const conversationCheck = await Conversation.aggregate([
      {
        $match: {
          _id: new ObjectId(conversationId),
         'participants.userId': new ObjectId(userId),
        }
      },
      { $limit: 1 }
    ]);

    

    if (conversationCheck.length === 0) {
      throw new Error('Access denied to conversation or conversation not found');
    }

    const skip = (page - 1) * limit;

    // Get messages with sender info using aggregation
    const messages = await Message.aggregate([
      {
        $match: {
          conversationId: new ObjectId(conversationId)
        }
      },
      
      // Lookup sender information
      {
        $lookup: {
          from: 'users',
          localField: 'sender',
          foreignField: '_id',
          as: 'senderData'
        }
      },
      
      // Project the final structure
      {
        $project: {
          _id: 1,
          conversationId: 1,
          content: 1,
          messageType: 1,
          fileUrl: 1,
          fileName: 1,
          fileSize: 1,
          isRead: 1,
          readAt: 1,
          isEdited: 1,
          editedAt: 1,
          originalContent: 1,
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
      },
      
      // Sort by creation date (newest first for pagination)
      { $sort: { createdAt: -1 } },
      
      // Pagination
      { $skip: skip },
      { $limit: parseInt(limit) }
    ]);

    // Get total count
    const totalCount = await Message.countDocuments({ 
      conversationId: new ObjectId(conversationId) 
    });

    return {
      messages: messages.reverse(), // Reverse to show oldest first in chat
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalCount / limit),
        totalMessages: totalCount,
        hasMore: skip + messages.length < totalCount
      }
    };

  } catch (error) {
    throw new Error(error.message);
  }
};

const createConversation = async (data, userId) => {
  try {
    const { participantId } = data;

    if (userId === participantId) {
      throw new Error('Cannot create conversation with yourself');
    }

    // Check if conversation already exists using aggregation
    const existingConversation = await Conversation.aggregate([
      {
        $match: {
          participants: { 
            $all: [new ObjectId(userId), new ObjectId(participantId)] 
          },
          isActive: true
        }
      },
      
      // Lookup participants
      {
        $lookup: {
          from: 'users',
          localField: 'participants',
          foreignField: '_id',
          as: 'participantsData'
        }
      },
      
      // Project participants info
      {
        $project: {
          _id: 1,
          participants: {
            $map: {
              input: '$participantsData',
              in: {
                _id: '$$this._id',
                name: '$$this.fullname',
                email: '$$this.email',
                role: '$$this.role',
                profileImage: '$$this.profileImage'
              }
            }
          },
          lastMessage: 1,
          lastActivity: 1,
          isActive: 1,
          createdAt: 1,
          updatedAt: 1
        }
      },
      
      { $limit: 1 }
    ]);

    if (existingConversation.length > 0) {
      return {
        conversation: existingConversation[0],
        isNew: false
      };
    }

    // Create new conversation
    const newConversation = new Conversation({
      participants: [userId, participantId],
      lastActivity: new Date(),
      updatedAt: Date.now()
    });

    await newConversation.save();

    // Get the created conversation with participant details using aggregation
    const createdConversation = await Conversation.aggregate([
      {
        $match: { _id: newConversation._id }
      },
      
      // Lookup participants
      {
        $lookup: {
          from: 'users',
          localField: 'participants',
          foreignField: '_id',
          as: 'participantsData'
        }
      },
      
      // Project participants info
      {
        $project: {
          _id: 1,
          participants: {
            $map: {
              input: '$participantsData',
              in: {
                _id: '$$this._id',
                name: '$$this.fullname',
                email: '$$this.email',
                role: '$$this.role',
                profileImage: '$$this.profileImage'
              }
            }
          },
          lastMessage: 1,
          lastActivity: 1,
          isActive: 1,
          createdAt: 1,
          updatedAt: 1
        }
      }
    ]);

    return {
      conversation: createdConversation[0],
      isNew: true
    };

  } catch (error) {
    throw error;
  }
};

const getConversationById = async (conversationId, userId) => {
  try {
    const conversation = await Conversation.aggregate([
      {
        $match: {
          _id: new ObjectId(conversationId),
          participants: new ObjectId(userId),
          isActive: true
        }
      },
      
      // Lookup participants
      {
        $lookup: {
          from: 'users',
          localField: 'participants',
          foreignField: '_id',
          as: 'participantsData'
        }
      },
      
      // Project participants info
      {
        $project: {
          _id: 1,
          participants: {
            $map: {
              input: '$participantsData',
              in: {
                _id: '$$this._id',
                name: '$$this.fullname',
                email: '$$this.email',
                role: '$$this.role',
                profileImage: '$$this.profileImage'
              }
            }
          },
          lastMessage: 1,
          lastActivity: 1,
          isActive: 1,
          createdAt: 1,
          updatedAt: 1
        }
      },
      
      { $limit: 1 }
    ]);

    if (conversation.length === 0) {
      throw new Error('Conversation not found');
    }

    return conversation[0];

  } catch (error) {
    throw error;
  }
};

const deleteConversation = async (conversationId, userId) => {
  try {
    // Check if user is participant
    const conversationCheck = await Conversation.aggregate([
      {
        $match: {
          _id: new ObjectId(conversationId),
          participants: new ObjectId(userId)
        }
      },
      { $limit: 1 }
    ]);

    if (conversationCheck.length === 0) {
      throw new Error('Conversation not found');
    }

    const deletedConversation = await Conversation.findByIdAndUpdate(
      conversationId,
      { isActive: false, updatedAt: Date.now() },
      { new: true }
    );

    return deletedConversation;

  } catch (error) {
    throw error;
  }
};

const getParticipantsStatus = async (conversationId, userId, activeUsers) => {
  try {
    const conversation = await Conversation.aggregate([
      {
        $match: {
          _id: new ObjectId(conversationId),
          participants: new ObjectId(userId),
          isActive: true
        }
      },
      
      // Lookup participants
      {
        $lookup: {
          from: 'users',
          localField: 'participants',
          foreignField: '_id',
          as: 'participantsData'
        }
      },
      
      // Project participants info
      {
        $project: {
          participants: {
            $map: {
              input: '$participantsData',
              in: {
                _id: '$$this._id',
                name: '$$this.fullname',
                email: '$$this.email',
                role: '$$this.role',
                profileImage: '$$this.profileImage'
              }
            }
          }
        }
      },
      
      { $limit: 1 }
    ]);

    if (conversation.length === 0) {
      throw new Error('Conversation not found');
    }

    const participantsStatus = conversation[0].participants.map(participant => ({
      userId: participant._id,
      name: participant.fullname,
      email: participant.email,
      role: participant.role,
      profileImage: participant.profileImage,
      isOnline: activeUsers.has(participant._id.toString())
    }));

    return participantsStatus;

  } catch (error) {
    throw error;
  }
};

export default {
  getMyConversations,
  getConversationMessages,
  createConversation,
  getConversationById,
  deleteConversation,
  getParticipantsStatus,
  searchGuestConversations,
  getGuestConversations,
  getAdminConversations,
  searchConversations,
  searchAdminConversations
};