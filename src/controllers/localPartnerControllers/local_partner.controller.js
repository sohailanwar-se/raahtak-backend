import local_partner_service from "../../services/local_partner.service.js";
import {
    validationResult
} from "express-validator";

export const get_all_local_partners = async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const skip = parseInt(req.query.skip) || 0;
        const {
            local_partners,
            total
        } = await local_partner_service.get_all_local_partners(limit, skip);

        res.status(200).json({
            success: true,
            data: {
                local_partners,
                total,
                limit,
                skip,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch local partners.",
            error: error.message,
        });
    }
};

export const get_email_verified_local_partners = async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const skip = parseInt(req.query.skip) || 0;
        const {
            local_partners,
            total
        } = await local_partner_service.getEmailVerifiedLocalPartners(limit, skip);
        res.status(200).json({
            success: true,
            data: {
                local_partners,
                total,
                limit,
                skip
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch email verified local partners.",
            error: error.message
        });
    }
};

export const get_unverified_local_partners = async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const skip = parseInt(req.query.skip) || 0;
        const {
            local_partners,
            total
        } = await local_partner_service.getUnverifiedLocalPartners(limit, skip);
        res.status(200).json({
            success: true,
            data: {
                local_partners,
                total,
                limit,
                skip
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch unverified local partners.",
            error: error.message
        });
    }
};

export const get_local_partner_by_id = async (req, res) => {
    try {
        const {
            id
        } = req.params;
        const local_partner = await local_partner_service.get_local_partner_by_id(id);

        if (!local_partner) {
            return res.status(404).json({
                success: false,
                message: "Local partner not found"
            });
        }

        res.status(200).json({
            success: true,
            data: {
                local_partner
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch local partner.",
            error: error.message,
        });
    }
};

export const update_local_partner = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            errors: errors.array()
        });
    }

    try {
        const {
            id
        } = req.params;
        const updated_local_partner = await local_partner_service.update_local_partner(id, req.body);

        res.status(200).json({
            success: true,
            message: "Local partner updated successfully",
            data: {
                local_partner: updated_local_partner
            }
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

export const delete_local_partner = async (req, res) => {
    try {
        const {
            id
        } = req.params;
        await local_partner_service.delete_local_partner(id);

        res.status(200).json({
            success: true,
            message: "Local partner deleted successfully"
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

export const getConnectedHosts = async (req, res) => {
  try {
    // Get logged-in user ID from req.user.id
    const localPartnerId = req.user.id;

    if (!localPartnerId) {
      return res.status(401).json({
        success: false,
        message: 'User not authenticated'
      });
    }

    // Call the service to get connected hosts
    const result = await local_partner_service.get_connected_hosts(localPartnerId);

    if (!result.success) {
      return res.status(500).json({
        success: false,
        message: result.message,
        error: result.error
      });
    }

    // Return successful response
    return res.status(200).json({
      success: true,
      message: 'Connected hosts fetched successfully',
      data: result.data,
      count: result.count
    });

  } catch (error) {
    console.error('Controller error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};