import express from "express";
import payment_method_controller from "../../controllers/paymentMethod/payment_method.controller.js";
import auth_middleware from "../../Middlewares/authMiddleware.js";

const payment_method_router = express.Router();

// Basic routes to test first
payment_method_router.post(
  "/create-payment-method",
  auth_middleware.auth_user,
  payment_method_controller.createPaymentMethod
);
payment_method_router.delete(
  "/delete/:id",
  auth_middleware.auth_user,
  payment_method_controller.deletePaymentMethod
);
payment_method_router.patch(
  "/set-default/:id",
  auth_middleware.auth_user,
  payment_method_controller.setDefaultPaymentMethod
);
payment_method_router.post(
  "/user",
  auth_middleware.auth_user,
  payment_method_controller.getAllPaymentMethodsByUser
);

payment_method_router.patch(
  "/:id",
  auth_middleware.auth_user,
  payment_method_controller.updatePaymentMethod
);

export default payment_method_router;
