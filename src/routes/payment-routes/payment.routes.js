import express from "express";
import payment_controller from "../../controllers/paymentController/payment.controller.js";
import auth_middleware from "../../Middlewares/authMiddleware.js";

const payment_router = express.Router();

// Basic routes to test first
payment_router.get(
  "/host-dashboard",
  auth_middleware.auth_user,
  payment_controller.getHostEarningsDashboard
);
payment_router.get(
  "/local-partner-dashboard",
  auth_middleware.auth_user,
  payment_controller.getlocalEarningsDashboard
);
payment_router.post(
  "/create-stripe-intent",
  auth_middleware.auth_user,
  payment_controller.createStripePaymentIntent
);
payment_router.post('/stripe-connect',auth_middleware.auth_user, payment_controller.createStripeConnectAccountController);

payment_router.post(
  "/paypal/capture-payment",
   auth_middleware.auth_user,
  payment_controller.capturePayPalPayment
);
payment_router.post('/create-paypal-intent',   auth_middleware.auth_user,
 payment_controller.createPayPalPaymentIntent);

 payment_router.patch('/profit/:id',  
 payment_controller.updateProfitDistributionController);
 
  payment_router.get('/profit',  
 payment_controller.getProfitDistributionController);
  payment_router.get('/admin-stats',  
 payment_controller.getAdminStats);
export default payment_router;
