import Review from "../models/review_schema.js";
import mongoose from "mongoose";

// Create a new review
const createReview = async (reviewData) => {
  try {
    const review = new Review(reviewData);
    await review.save();
    return review;
  } catch (error) {
    throw new Error(`Error creating review: ${error.message}`);
  }
};

// Get review by ID
const getReviewById = async (reviewId) => {
  try {
    const review = await Review.findById(reviewId);
    if (!review) {
      throw new Error("Review not found");
    }
    return review;
  } catch (error) {
    throw new Error(`Error fetching review: ${error.message}`);
  }
};

// Get all reviews for a specific property
const getReviewsByProperty = async (propertyId, options = {}) => {
  try {
    const { page = 1, limit = 10, sort = "-createdAt" } = options;
    
    const reviews = await Review.find({ property_id: propertyId })
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();

    const totalReviews = await Review.countDocuments({ 
      property_id: propertyId 
    });

    return {
      reviews,
      totalReviews,
      totalPages: Math.ceil(totalReviews / limit),
      currentPage: parseInt(page),
      hasNext: page < Math.ceil(totalReviews / limit),
      hasPrev: page > 1
    };
  } catch (error) {
    throw new Error(`Error fetching property reviews: ${error.message}`);
  }
};

// Get all reviews by a specific user
const getReviewsByUser = async (userId, options = {}) => {
  try {
    const { page = 1, limit = 10, sort = "-createdAt" } = options;
    
    const reviews = await Review.find({ user: userId })
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();

    const totalReviews = await Review.countDocuments({ user: userId });

    return {
      reviews,
      totalReviews,
      totalPages: Math.ceil(totalReviews / limit),
      currentPage: parseInt(page),
      hasNext: page < Math.ceil(totalReviews / limit),
      hasPrev: page > 1
    };
  } catch (error) {
    throw new Error(`Error fetching user reviews: ${error.message}`);
  }
};

// Update a review
const updateReview = async (reviewId, updateData, userId) => {
  try {
    const review = await Review.findOne({ _id: reviewId, user: userId });
    if (!review) {
      throw new Error("Review not found or unauthorized");
    }

    const updatedReview = await Review.findByIdAndUpdate(
      reviewId,
      updateData,
      { new: true, runValidators: true }
    );

    return updatedReview;
  } catch (error) {
    throw new Error(`Error updating review: ${error.message}`);
  }
};

// Delete a review
const deleteReview = async (reviewId, userId) => {
  try {
    const review = await Review.findOne({ _id: reviewId, user: userId });
    if (!review) {
      throw new Error("Review not found or unauthorized");
    }

    await Review.findByIdAndDelete(reviewId);
    return { message: "Review deleted successfully" };
  } catch (error) {
    throw new Error(`Error deleting review: ${error.message}`);
  }
};

// Check if user already reviewed a property
const hasUserReviewedProperty = async (userId, propertyId) => {
  try {
    const existingReview = await Review.findOne({
      user: userId,
      property_id: propertyId
    });
    return !!existingReview;
  } catch (error) {
    throw new Error(`Error checking existing review: ${error.message}`);
  }
};

// Calculate average rating for a property
const calculatePropertyRating = async (propertyId) => {
  try {
    const result = await Review.aggregate([
      { $match: { property_id: mongoose.Types.ObjectId(propertyId) } },
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$rating" },
          totalReviews: { $sum: 1 }
        }
      }
    ]);

    return result.length > 0 
      ? {
          averageRating: Math.round(result[0].averageRating * 10) / 10,
          totalReviews: result[0].totalReviews
        }
      : { averageRating: 0, totalReviews: 0 };
  } catch (error) {
    throw new Error(`Error calculating property rating: ${error.message}`);
  }
};

// Get rating distribution for a property
const getRatingDistribution = async (propertyId) => {
  try {
    const distribution = await Review.aggregate([
      { $match: { property_id: mongoose.Types.ObjectId(propertyId) } },
      { $group: { _id: "$rating", count: { $sum: 1 } } },
      { $sort: { _id: -1 } }
    ]);

    // Create a complete distribution (1-5 stars)
    const completeDistribution = [];
    for (let i = 5; i >= 1; i--) {
      const found = distribution.find(item => item._id === i);
      completeDistribution.push({
        rating: i,
        count: found ? found.count : 0
      });
    }

    return completeDistribution;
  } catch (error) {
    throw new Error(`Error getting rating distribution: ${error.message}`);
  }
};

// Get all reviews with pagination
const getAllReviews = async (options = {}) => {
  try {
    const { page = 1, limit = 10, sort = "-createdAt" } = options;
    
    const reviews = await Review.find({})
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();

    const totalReviews = await Review.countDocuments({});

    return {
      reviews,
      totalReviews,
      totalPages: Math.ceil(totalReviews / limit),
      currentPage: parseInt(page),
      hasNext: page < Math.ceil(totalReviews / limit),
      hasPrev: page > 1
    };
  } catch (error) {
    throw new Error(`Error fetching all reviews: ${error.message}`);
  }
};


export default {
    createReview,getAllReviews, getReviewsByProperty,getReviewsByUser,
    hasUserReviewedProperty
}