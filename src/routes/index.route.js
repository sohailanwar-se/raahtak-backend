import express from "express";
const router = express.Router();

import user_route from "./user-routes/user.route.js";
import admin_route from "./admin-routes/admin.route.js";
import host_verification_routes from "./host-routes/host_verification.routes.js";
import host_routes from "./host-routes/host.route.js";
import guest_routes from "./guest-routes/guest.route.js";
import local_partner_routes from "./local-partner-routes/local_partner.route.js";
import activity_log_controller from "../controllers/activity_log.controller.js";
import auth_middleware from "../Middlewares/authMiddleware.js";
import booking_routes from "./booking-routes/booking.routes.js";
import property_routes from '../routes/property-routes/property.routes.js'
import payment_routes from "../routes/payment-routes/payment.routes.js";
import serviceplan_router from "./serviceplan-routes/serviceplan.route.js";
import payment_method_routes from "./payment-method-routes/payment_method.route.js";
import conversation_router from "./conversation-routes/conversation.routes.js";
import review_router from "./review-routes/review.route.js";
// Routes Home

router.get("/", (req, res) => {
  res.send("Welcome to the (Raahtak Backend) API");
});

// User route
router.use("/api/user", user_route);

// admin route
router.use("/api/admin", admin_route);

//host route
router.use("/api/host", host_routes);
router.use("/api/host/verification", host_verification_routes);

// Guest route
router.use("/api/guest", guest_routes);

// Local Partner route
router.use("/api/local-partner", local_partner_routes);

// Booking routes
router.use("/api/booking", booking_routes);

// Payment routes
router.use("/api/payment", payment_routes);

// property routes  
router.use("/api/property", property_routes);

// payment method routes
router.use("/api/payment-method", payment_method_routes);
// conversation routes 
router.use("/api/conversation", conversation_router);
// review routes
router.use("/api/review", review_router);

// Activity log route (admin only)
router.get(
  "/api/activity",
  auth_middleware.auth_admin,
  activity_log_controller.get_activity_logs
);

// Service plan route (admin only)
router.use("/api/serviceplan", serviceplan_router);


export default router;
