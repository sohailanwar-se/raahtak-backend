import local_partner_service from "../../services/local_partner.service.js";
import { validationResult } from "express-validator";
import {
  send_local_partner_invitation_email,
  send_host_invitation_approved_email,
  send_host_invitation_rejected_email,
} from "../../utils/sendMail.js";
import Property from "../../models/property.model.js";
import mongoose from "mongoose";

export const invite_local_partner = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array(),
    });
  }

  try {
    const host_id = req.user._id;
    const property_id = req.query.property_id;
    const local_partner_id = req.query.local_partner_id;
    const { message, permissions } = req.body;

    // Fetch local partner and host details for email
    const local_partner = await local_partner_service.get_local_partner_by_id(
      local_partner_id
    );
    if (!local_partner) {
      return res.status(404).json({
        success: false,
        message: "Local partner not found",
      });
    }

    // Check if local partner's email is verified
    if (!local_partner.email_verified) {
      return res.status(400).json({
        success: false,
        message: "Local partner's email is not verified",
      });
    }

    const invitation = await local_partner_service.invite_local_partner(
      host_id,
      local_partner_id,
      message,
      property_id,
      permissions
    );

    const host = await local_partner_service.get_host_by_id(host_id);
    if (host) {
      await send_local_partner_invitation_email(
        local_partner.email,
        local_partner.fullname,
        host.fullname,
        message
      );
    }

    res.status(200).json({
      success: true,
      message: "Invitation sent successfully",
      data: {
        invitation,
      },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

export const get_invitations = async (req, res) => {
  try {
    const local_partner_id = req.user._id;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = parseInt(req.query.skip, 10) || 0;

    const { invitations, total } = await local_partner_service.get_invitations(
      local_partner_id,
      limit,
      skip
    );

    res.status(200).json({
      success: true,
      data: { invitations, total, limit, skip },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch invitations.",
      error: error.message,
    });
  }
};

export const respond_to_invitation = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            errors: errors.array()
        });
    }

    try { 
        const local_partner_id = req.user._id; // From auth middleware
        const invitation_id = req.params.id;
        const {
            response,
            reason
        } = req.body; // response: 'accepted' or 'declined', reason optional

        // Fetch the invitation and check ownership
        const invitation = await local_partner_service.getInvitationById(invitation_id);
        if (!invitation) {
            return res.status(404).json({
                success: false,
                message: "Invitation not found"
            });
        }
        if (invitation.local_partner_id.toString() !== local_partner_id.toString()) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to respond to this invitation"
            });
        }

        // Perform the response update
        const updated_invitation = await local_partner_service.respond_to_invitation(
            invitation_id,
            local_partner_id,
            response
        );

        // Fetch host and local partner details for notification
        const host = await local_partner_service.get_host_by_id(invitation.host_id);
        const local_partner = await local_partner_service.get_local_partner_by_id(local_partner_id);

        // Send notification to host
        if (host && local_partner) {
            if (response === 'accepted') {
                await Property.findByIdAndUpdate(
                    updated_invitation.property_id, {
                        assigned_partner: local_partner_id
                    }
                );
                // Get permissions from invitation
                const permissions = updated_invitation.permissions;
                console.log("permissions", permissions);

                // Assign property
                await local_partner_service.assign_property(
                    host._id,
                    local_partner_id,
                    updated_invitation.property_id,
                    updated_invitation._id,
                    permissions
                );

                await send_host_invitation_approved_email(
                    host.email,
                    host.fullname,
                    local_partner.fullname
                );
            } else if (response === 'declined') {
                await send_host_invitation_rejected_email(
                    host.email,
                    host.fullname,
                    local_partner.fullname,
                    reason
                );
            }
        }

        res.status(200).json({
            success: true,
            message: `Invitation ${response} successfully`,
            data: {
                invitation: updated_invitation
            }
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};


export const earningsByPropertiesLocalPartner = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;

    // Extract query parameters
    const limit = parseInt(req.query.limit) || 10;
    const skip = parseInt(req.query.skip) || 0;
    const page = parseInt(req.query.page) || 1;
    
    // Handle sorting - default to assigned_at descending
    let sort = {};
    if (req.query.sort_by && req.query.sort_order) {
      sort[req.query.sort_by] = req.query.sort_order === 'asc' ? 1 : -1;
    }

    // Calculate skip if page is provided instead of skip
    const calculatedSkip = req.query.page ? (page - 1) * limit : skip;

    // Call the service function
    const result = await local_partner_service.earningsByPropertiesForLocalPartner(
      userId, 
      limit, 
      calculatedSkip, 
      sort
    );

    // Calculate pagination metadata
    const totalPages = Math.ceil(result.total / limit);
    const currentPage = req.query.page ? page : Math.floor(calculatedSkip / limit) + 1;
    const hasNextPage = currentPage < totalPages;
    const hasPrevPage = currentPage > 1;

    return res.status(200).json({
      success: true,
      message: "Properties and earnings fetched successfully",
      data: {
        properties: result.properties,
        earnings: result.earnings,
        pagination: {
          total: result.total,
          totalPages,
          currentPage,
          hasNextPage,
          hasPrevPage,
          limit,
          skip: calculatedSkip
        }
      }
    });

  } catch (error) {
    console.error("Error in earningsByPropertiesLocalPartner controller:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch properties and earnings",
      error: error.message
    });
  }
};