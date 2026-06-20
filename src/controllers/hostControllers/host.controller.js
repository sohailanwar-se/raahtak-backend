import Property from "../../models/property.model.js";
import host_service from "../../services/host.service.js";
import { validationResult } from "express-validator";


const get_all_hosts =  async (req, res) =>{
    try {
      const limit = parseInt(req.query.limit) || 10;
      const skip = parseInt(req.query.skip) || 0;
      const { hosts, total } = await host_service.get_all_hosts(limit, skip);
      res.status(200).json({
        success: true,
        data: {
          hosts,
          total,
          limit,
          skip,
        },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to fetch hosts.",
        error: error.message,
      });
    }
  }

const get_pending_hosts =async (req, res) => {
    try {
      const limit = parseInt(req.query.limit) || 10;
      const skip = parseInt(req.query.skip) || 0;
      const { hosts, total } = await host_service.get_pending_hosts(limit, skip);

      return res.status(200).json({
        success: true,
        data: {
          hosts,
          total,
          limit,
          skip,
        },
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: "Failed to fetch pending hosts",
        error: error.message,
      });
    }
  }

 const update_host = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const host = await host_service.update_host(req.params.id, req.body);
      if (!host) {
        return res
          .status(404)
          .json({ success: false, message: "Host not found." });
      }
      res.status(200).json({
        success: true,
        message: "Host updated successfully.",
        data: host,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to update host.",
        error: error.message,
      });
    }
  }

const delete_host =   async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const host = await host_service.delete_host(req.params.id);
      if (!host) {
        return res
          .status(404)
          .json({ success: false, message: "Host not found." });
      }
      res
        .status(200)
        .json({ success: true, message: "Host deleted successfully." });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: "Failed to delete host.",
        error: error.message,
      });
    }
  }


 const hostUpdateGloveManagement = async (req, res) => {
    try {
      const propertyId = req.params.id;
  
      const { cleaning_status, key_exchange_status } = req.body;
      const adminId = req.user?.id; // assuming middleware attaches admin object
      const adminRole = req.user?.role; // e.g., "admin", "host", "local-partner"
  
      // 1. Validate propertyId
      if (!propertyId || !propertyId.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({ success: false, message: "Invalid property ID" });
      }
  
      // 2. Find property
      const property = await Property.findById(propertyId);
      if (!property) {
        return res.status(404).json({ success: false, message: "Property not found" });
      }
  
      // 3. Check management_plan + permissions
      if (!(property.management_plan === "Host" && adminRole?.includes("host"))) {
        return res.status(403).json({
          success: false,
          message: "admin can edit the that",
        });
      }
  
      // 4. Build update object (only include provided fields)
      const updateFields = {};
      if (cleaning_status) {
        if (!["pending", "scheduled", "in_progress", "done"].includes(cleaning_status)) {
          return res.status(400).json({ success: false, message: "Invalid cleaning_status" });
        }
        updateFields["glove_management.cleaning_status"] = cleaning_status;
      }
      console.log(updateFields);
  
      if (key_exchange_status) {
        if (!["not_ready", "awaiting", "ready", "handed_over"].includes(key_exchange_status)) {
          return res.status(400).json({ success: false, message: "Invalid key_exchange_status" });
        }
        updateFields["glove_management.key_exchange_status"] = key_exchange_status;
      }
  
      if (Object.keys(updateFields).length === 0) {
        return res.status(400).json({
          success: false,
          message: "No valid glove management fields provided",
        });
      }
  
      // 5. Update tracking info
      updateFields["glove_management.updated_by"] = adminId;
      updateFields["glove_management.updated_at"] = new Date();
  
      // 6. Perform update
      const updatedProperty = await Property.findByIdAndUpdate(
        propertyId,
        { $set: updateFields },
        { new: true }
      );
  
      return res.status(200).json({
        success: true,
        message: "Glove management fields updated successfully",
        data: updatedProperty,
      });
    } catch (error) {
      console.error("Update glove management error:", error);
      return res.status(500).json({ success: false, message: "Server error" });
    }
  };

 export default { get_all_hosts, get_pending_hosts,update_host, delete_host , hostUpdateGloveManagement};

