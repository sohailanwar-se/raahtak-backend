import review_service from "../../services/review.service.js";

// Create a new review
const createReview = async (req, res) => {
  try {
    const { property_id, rating, comment } = req.body;
    const userId = req.user?.id; 

    // Validate required fields
    if (!property_id || !rating || !userId) {
      return res.status(400).json({
        success: false,
        message: "Property ID, rating, and user authentication are required"
      });
    }

    // Check if user already reviewed this property
    const hasReviewed = await review_service.hasUserReviewedProperty(userId, property_id);
    if (hasReviewed) {
      return res.status(400).json({
        success: false,
        message: "You have already reviewed this property"
      });
    }

    const reviewData = {
      property_id,
      user: userId,
      rating,
      comment: comment || ""
    };

    const review = await review_service.createReview(reviewData);

    res.status(201).json({
      success: true,
      message: "Review created successfully",
      data: review
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get review by ID
const getReview = async (req, res) => {
  try {
    const { reviewId } = req.params;

    const review = await review_service.getReviewById(reviewId);

    res.json({
      success: true,
      data: review
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      message: error.message
    });
  }
};

// Get all reviews for a property
const getPropertyReviews = async (req, res) => {
  try {
    const { propertyId } = req.params;
    const { page, limit, sort } = req.query;

    const options = { page, limit, sort };
    const result = await review_service.getReviewsByProperty(propertyId, options);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get all reviews by a user
const getUserReviews = async (req, res) => {
  try {
    const { userId } = req.params;
    const { page, limit, sort } = req.query;

    const options = { page, limit, sort };
    const result = await review_service.getReviewsByUser(userId, options);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get current user's reviews
const getMyReviews = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { page, limit, sort } = req.query;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const options = { page, limit, sort };
    const result = await review_service.getReviewsByUser(userId, options);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Update a review
const updateReview = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const userId = req.user?.id;
    const { rating, comment } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const updateData = {};
    if (rating !== undefined) updateData.rating = rating;
    if (comment !== undefined) updateData.comment = comment;

    const updatedReview = await review_service.updateReview(reviewId, updateData, userId);

    res.json({
      success: true,
      message: "Review updated successfully",
      data: updatedReview
    });
  } catch (error) {
    res.status(error.message.includes("not found") || error.message.includes("unauthorized") ? 404 : 500).json({
      success: false,
      message: error.message
    });
  }
};

// Delete a review
const deleteReview = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const result = await review_service.deleteReview(reviewId, userId);

    res.json({
      success: true,
      message: result.message
    });
  } catch (error) {
    res.status(error.message.includes("not found") || error.message.includes("unauthorized") ? 404 : 500).json({
      success: false,
      message: error.message
    });
  }
};

// Get property rating and statistics
const getPropertyRating = async (req, res) => {
  try {
    const { propertyId } = req.params;

    const rating = await review_service.calculatePropertyRating(propertyId);
    const distribution = await review_service.getRatingDistribution(propertyId);

    res.json({
      success: true,
      data: {
        ...rating,
        ratingDistribution: distribution
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Get all reviews (admin/pagination)
const getAllReviews = async (req, res) => {
  try {
    const { page, limit, sort } = req.query;
    const options = { page, limit, sort };

    const result = await review_service.getAllReviews(options);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


export default {
    createReview,getAllReviews,getMyReviews,getPropertyReviews
}