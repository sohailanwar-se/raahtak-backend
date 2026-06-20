import express from "express";
const review_router = express.Router();

import auth_middleware from "../../Middlewares/authMiddleware.js";
import review_controller from '../../controllers/reviewControllers/review.controller.js'


review_router.post(
  "/create",
  auth_middleware.auth_user,
  review_controller.createReview
);
review_router.post(
  "/my-reviews",
  auth_middleware.auth_user,
  review_controller.getMyReviews
);
export default review_router;