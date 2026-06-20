import jwt from "jsonwebtoken";
import User from "../models/user.model.js";
import Admin from "../models/admin.model.js";
import blacklist_token_model from "../models/blacklist_token.model.js";
import dotenv from "dotenv";

dotenv.config();

// Middleware: Authenticate user
const auth_user = async (req, res, next) => {
    let token = req.cookies.token || req.header("Authorization")?.split(" ")[1];

    if (!token) {
        // if token is not there, return 401 response
        return res.status(401).json({
            message: "Unauthorized"
        });
    }

    let black_listed = await blacklist_token_model.findOne({
        token: token
    });
    if (black_listed) {
        return res.status(401).json({
            message: "Unauthorized [Blacklisted]"
        });
    }
    try {
        // let jwt_token = token.replace("Bearer", "").trim();
        let decoded_info = jwt.verify(token, process.env.SECRET_KEY);
        let user = await User.findById(decoded_info._id);

        req.user = user;
        req.token = token;
        next();
    } catch (error) {
        if (error instanceof jwt.TokenExpiredError) {
            return res
                .status(401)
                .json({
                    message: "Token expired, please login again"
                });
        } else if (error instanceof jwt.JsonWebTokenError) {
            return res
                .status(401)
                .json({
                    message: "Invalid Token, please login again"
                });
        } else {
            return res.status(500).json({
                message: "Internal Server Error"
            });
        }
    }
};

// Middleware: Only guest can access
const is_guest = (req, res, next) => {
    const roles = req.user?.role;
    if (!req.user?.email_verified) {
        return res.status(403).json({
            message: "Email not verified."
        });
    }
    if (roles && roles.includes("guest") && !roles.includes("host") && !roles.includes("local_partner")) {
        return next();
    }
    return res
        .status(403)
        .json({
            message: "Forbidden: This route is for guests who are not also hosts."
        });
};

// Middleware: Only host can access
const is_host = (req, res, next) => {
    const roles = req.user?.role;
    if (!req.user?.email_verified) {
        return res.status(403).json({
            message: "Email not verified."
        });
    }
    if (roles && roles.includes("host") && !roles.includes("local_partner")) {
        return next();
    }
    return res.status(403).json({
        message: "Forbidden: This route is for hosts who are not also local partners.",
    });
};

// Middleware: Only local partner can access
const is_local_partner = (req, res, next) => {
    const roles = req.user?.role;
    if (!req.user?.email_verified) {
        return res.status(403).json({
            message: "Email not verified."
        });
    }
    if (roles && roles.includes("local_partner")) {
        return next();
    }
    return res.status(403).json({
        message: "Forbidden: This route is for local partners only.",
    });
};

// Middleware: Only admin can access
const auth_admin = async (req, res, next) => {
    try {
        const token =
            req.cookies.token || req.header("Authorization")?.split(" ")[1];

        if (!token) {
            return res
                .status(401)
                .json({
                    message: "Unauthorized: No token provided"
                });
        }

        const is_blacklisted = await blacklist_token_model.findOne({
            token
        });
        if (is_blacklisted) {
            return res
                .status(401)
                .json({
                    message: "Unauthorized: Token blacklisted"
                });
        }

        const decoded = jwt.verify(token, process.env.SECRET_KEY);

        const admin = await Admin.findById(decoded._id).select("-password");

        // Check if the user is an admin or superadmin.
        if (!admin || (admin.role !== 'admin' && admin.role !== 'superadmin')) {
            return res.status(403).json({
                message: "Forbidden: Not an admin"
            });
        }

        req.admin = admin; // Attach admin to request
        req.token = token;
        next();
    } catch (error) {
        if (error.name === "TokenExpiredError") {
            return res.status(401).json({
                message: "Token expired"
            });
        } else if (error.name === "JsonWebTokenError") {
            return res.status(401).json({
                message: "Invalid token"
            });
        } else {
            return res
                .status(500)
                .json({
                    message: "Server error",
                    error: error.message
                });
        }
    }
};

// Middleware: Only superadmin can access
const auth_super_admin = (req, res, next) => {
    // This middleware should run after auth_admin.
    // It checks if the authenticated admin has the 'superadmin' role.
    if (req.admin?.role !== "superadmin") {
        return res
            .status(403)
            .json({
                message: "Access Denied! Only superAdmin can access this."
            });
    }
    next();
};

// Middleware: Authenticate user or admin
const authenticate = async (req, res, next) => {
    try {

        const token =
            req.cookies.token || req.header("Authorization")?.split(" ")[1];

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Access denied. No token provided.",
            });
        }

        // Check if the token has been blacklisted
        const is_blacklisted = await blacklist_token_model.findOne({
            token
        });
        if (is_blacklisted) {
            return res.status(401).json({
                success: false,
                message: "Access denied. Token is blacklisted.",
            });
        }

        // Verify token
        const decoded = jwt.verify(token, process.env.SECRET_KEY);
        if (!decoded || !decoded._id) {
            return res.status(401).json({
                success: false,
                message: "Invalid token structure.",
            });
        }

        // Try finding user
        const user = await User.findById(decoded._id);
        if (user) {
            req.user = user;
            return next();
        }

        // Try finding admin
        const admin = await Admin.findById(decoded._id);
        if (admin) {
            req.admin = admin;
            return next();
        }

        // Neither found
        return res.status(401).json({
            success: false,
            message: "Invalid token: user or admin not found.",
        });

    } catch (err) {
        console.error("Authentication error:", err.message);
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token.",
        });
    }
};

// Middleware: Only admin or host can access
const auth_admin_host = (req, res, next) => {
    const isAdmin = req.admin;
    const isHost = req.user && Array.isArray(req.user.role) && req.user.role.includes("host");
    if (!isAdmin && !isHost) {
        return res.status(403).json({
            message: "Forbidden: Admin or Host only"
        });
    }
    // Blocked user check for host
    if (isHost && req.user.status === "block") {
        return res.status(403).json({
            message: "Access denied: User is blocked"
        });
    }
    next();
};

// Middleware: Only admin or local partner can access
const auth_admin_local_partner = (req, res, next) => {
    const isAdmin = req.admin;
    const isLocalPartner = req.user && Array.isArray(req.user.role) && req.user.role.includes("local_partner");
    if (!isAdmin && !isLocalPartner) {
        return res.status(403).json({
            message: "Forbidden: Admin or Local Partner only"
        });
    }
    // Blocked user check for local partner
    if (isLocalPartner && req.user.status === "block") {
        return res.status(403).json({
            message: "Access denied: User is blocked"
        });
    }
    next();
};


export default {
    auth_user,
    is_guest,
    is_host,
    is_local_partner,
    auth_admin,
    auth_super_admin,
    authenticate,
    auth_admin_host,
    auth_admin_local_partner
};