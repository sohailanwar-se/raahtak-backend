import User from "../models/user.model.js";

/**
 * Middleware to check if the authenticated host is approved (status: "active")
 * This middleware should be used after auth_user and is_host middlewares
 */
const host_approval_check = async (req, res, next) => {
    try {
      // Check if user exists and has host role
      if (!req.user || !req.user.role.includes("host")) {
        return res.status(403).json({
          message: "Forbidden: Host role required",
        });
      }
  
      // Check if host is approved using the 'approved' field
      if (!req.user.approved) {
        return res.status(403).json({
          message: "Host account is not approved yet.",
          approved: false,
        });
      }
  
      // Host is approved, proceed to next middleware
      next();
    } catch (error) {
      console.error("Error in host approval check:", error);
      return res.status(500).json({
        message: "Internal server error during host approval check",
      });
    }
  };
  
  export default host_approval_check;
