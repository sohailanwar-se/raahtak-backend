import mongoose from "mongoose";
import Property from "../models/property.model.js";
import User from "../models/user.model.js";
import {
  uploadPropertyPhotos,
  deletePropertyPhotos,
} from "../utils/cloudinary.js";
import localPartner from '../services/local_partner.service.js'
import Booking from "../models/booking.model.js";
/**
 * Create or Update Property Service
 */
const create_or_update_property = async ({
  property_id,
  step,
  step_data,
  is_draft,
  host_id,
  files = null,
  replacement_files = null,
}) => {
  try {
    let property;
    let isNewProperty = false;

    if (property_id) {
      property = await Property.findOne({
        _id: property_id,
        status: { $in: ["draft", "published"] },
      });

      if (!property) {
        return {
          success: false,
          statusCode: 404,
          message: "Property not found or access denied",
        };
      }

      // Check for active bookings that would prevent property editing
      const activeBookings = await Booking.find({
        property_id: property_id,
        $or: [
          // Confirmed bookings
          {
            status: {
              $in: ['confirmed']
            }
          },
          // Non-expired pending payments
          {
            status: 'pending_payment',
            expires_at: { $gt: new Date() }
          }
        ]
      });

      if (activeBookings.length > 0) {
        // Categorize the blocking bookings for better error messaging
        const confirmedBookings = activeBookings.filter(booking =>
          ['confirmed', 'checked_in', 'checked_out'].includes(booking.status)
        );
        const pendingBookings = activeBookings.filter(booking =>
          booking.status === 'pending_payment'
        );

        let message = "Cannot edit property due to active bookings. ";

        if (confirmedBookings.length > 0) {
          message += `${confirmedBookings.length} confirmed booking(s) exist. `;
        }

        if (pendingBookings.length > 0) {
          message += `${pendingBookings.length} pending payment(s) not yet expired. `;
        }

        message += "Please wait until bookings are completed or expired.";

        return {
          success: false,
          statusCode: 409, // Conflict status code
          message: message,
          data: {
            active_bookings_count: activeBookings.length,
            confirmed_bookings_count: confirmedBookings.length,
            pending_bookings_count: pendingBookings.length,
            blocking_bookings: activeBookings.map(booking => ({
              booking_id: booking._id,
              status: booking.status,
              check_in: booking.check_in,
              check_out: booking.check_out,
              expires_at: booking.expires_at
            }))
          }
        };
      }

    } else {
      isNewProperty = true;
      property = new Property({
        host_id,
        status: "draft",
        last_completed_step: 0,
        completion_percentage: 0,
      });
    }

    // Update property with step data (including enhanced photo operations for step 4 & 5)
    await update_property_by_step(
      property,
      step,
      step_data,
      files,
      replacement_files
    );

    // Track completion progress
    property.last_completed_step = Math.max(
      property.last_completed_step || 0,
      step
    );
    // Updated completion percentage calculation for 13 steps
    property.completion_percentage = Math.round((step / 13) * 100);

    await property.save();

    const responseData = {
      property_id: property._id,
      status: property.status,
      last_completed_step: property.last_completed_step,
      completion_percentage: property.completion_percentage,
      is_new_property: isNewProperty,
      // Include photo count for frontend reference
      photo_count: property.photos?.length || 0,
    };

    if (property.status === "published") {
      return {
        success: true,
        statusCode: 201,
        message: "Property published successfully!",
        data: responseData,
      };
    }

    return {
      success: true,
      statusCode: isNewProperty ? 201 : 200,
      message: isNewProperty
        ? "Property draft created successfully"
        : "Property draft updated successfully",
      data: responseData,
    };
  } catch (error) {
    console.error("Error in create_or_update_property service:", error);

    return {
      success: false,
      statusCode: 500,
      message: "Internal server error while processing property",
      error: error.message,
    };
  }
};
/**
 * Get Property Draft Service
 */
const get_property_draft = async (property_id, host_id) => {
  const property = await Property.findOne({
    _id: property_id,
    host_id,
    status: { $in: ["draft", "pending_approval"] },
  });

  if (!property) {
    return {
      success: false,
      statusCode: 404,
      message: "Property draft not found",
    };
  }

  return {
    success: true,
    statusCode: 200,
    message: "Property draft retrieved successfully",
    data: property,
  };
};

/**
 * Get User Drafts with pagination
 */
const get_user_drafts = async (host_id, limit, skip) => {
  const filter = { host_id, status: "draft" };

  const drafts = await Property.find(filter)
    .select(
      "title description status last_completed_step completion_percentage createdAt updatedAt"
    )
    .sort({ updatedAt: -1 })
    .skip(skip)
    .limit(limit);

  const total = await Property.countDocuments(filter);

  return { drafts, total };
};

/**
 * Delete Draft Service
 */
const delete_draft = async (property_id, host_id) => {
  const property = await Property.findOneAndDelete({
    _id: property_id,
    host_id,
    status: "draft",
  });

  if (!property) {
    return {
      success: false,
      statusCode: 404,
      message: "Draft not found",
    };
  }

  return {
    success: true,
    statusCode: 200,
    message: "Draft deleted successfully",
  };
};

/**
 * Submit Property for Approval Service
 */
const submit_property_for_approval = async (property_id, host_id) => {
  const property = await Property.findOne({
    _id: property_id,
    host_id,
    status: "draft",
  });

  if (!property) {
    return {
      success: false,
      statusCode: 404,
      message: "Draft property not found",
    };
  }

  // Validate required fields
  const validation = validate_complete_property(property);
  if (!validation.isValid) {
    return {
      success: false,
      statusCode: 400,
      message: "Please complete all required fields",
      missing_fields: validation.missingFields,
    };
  }

  property.status = "pending_approval";
  property.submitted_at = new Date();
  await property.save();

  return {
    success: true,
    statusCode: 200,
    message: "Property submitted for approval successfully",
    data: {
      property_id: property._id,
      status: property.status,
    },
  };
};

/**
 * Get all properties with pagination and optional status filter
 */
const get_all_properties = async (limit, skip, status = null) => {
  const filter = status ? { status } : {};

  const properties = await Property.find(filter)
    .populate("host_id", "fullname email")
    .select("-__v")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const total = await Property.countDocuments(filter);

  return { properties, total };
};

/**
 * Get pending properties for admin approval
 */
const get_pending_properties = async (limit, skip) => {
  const filter = { status: "pending_approval" };

  const properties = await Property.find(filter)
    .populate("host_id", "fullname email")
    .select("title description address pricing status submitted_at host_id")
    .sort({ submitted_at: -1 })
    .skip(skip)
    .limit(limit);

  const total = await Property.countDocuments(filter);

  return { properties, total };
};

/**
 * Approve or Reject Property (Admin function)
 * Note: Since you only want draft/pending_approval, this function will:
 * - "Approve": Move back to draft (so host can republish later)
 * - "Reject": Move back to draft with rejection reason
 */
const approve_reject_property = async (
  property_id,
  action,
  rejection_reason,
  admin_id
) => {
  const property = await Property.findOne({
    _id: property_id,
    status: "pending_approval",
  });

  if (!property) {
    return {
      success: false,
      statusCode: 404,
      message: "Property not found or not pending approval",
    };
  }

  if (action === "approve") {
    property.status = "raahrak_verified"; // Set to raahrak_verified instead of approved
    property.rejection_reason = undefined; // Clear any previous rejection reason
  } else if (action === "reject") {
    property.status = "rejected";
    property.rejection_reason = rejection_reason || "No reason provided";
  } else {
    return {
      success: false,
      statusCode: 400,
      message: "Invalid action. Must be approve or reject.",
    };
  }

  property.reviewed_at = new Date();
  property.reviewed_by = admin_id;

  await property.save();

  return {
    success: true,
    statusCode: 200,
    message: `Property ${action === "approve" ? "approved (raahrak_verified)" : "rejected"
      } successfully.`,
    data: {
      property_id: property._id,
      status: property.status,
    },
  };
};

/**
 * Updated function to handle step-based property updates with photo upload in step 4
 */
const update_property_by_step = async (
  property,
  step,
  step_data,
  files = null,
  replacement_files = null
) => {
  switch (step) {
    case 1: // Basic Info
      if (step_data.title !== undefined) {
        property.title = step_data.title;
      }
      if (step_data.description !== undefined) {
        property.description = step_data.description;
      }

      if (step_data.selected_host !== undefined) {
        property.selected_host = step_data.selected_host;
      }
      if (step_data.approved_by_host !== undefined) {
        property.approved_by_host = step_data.approved_by_host;
      }
      if (step_data.post_on_behalf !== undefined) {
        property.post_on_behalf = step_data.post_on_behalf;
      }
      break;

    case 2: // Location
      // Location-specific fields
      if (step_data.i_want_to_rent !== undefined)
        property.i_want_to_rent = step_data.i_want_to_rent;
      if (step_data.address !== undefined)
        property.address = step_data.address;
      if (step_data.coordinates !== undefined)
        property.coordinates = step_data.coordinates;
      if (step_data.arrival_instructions !== undefined)
        property.arrival_instructions = step_data.arrival_instructions;

      // Conditionally allow title & description too
      if (step_data.title !== undefined)
        property.title = step_data.title;
      if (step_data.description !== undefined)
        property.description = step_data.description;

      break;



    case 3: // Property Details
      // Handle nested property details
      if (step_data.basic_properties) {
        property.basic_properties = {
          ...property.basic_properties,
          ...step_data.basic_properties,
        };
      }

      // Handle location-like fields (same as case 2)
      if (step_data.i_want_to_rent !== undefined)
        property.i_want_to_rent = step_data.i_want_to_rent;
      if (step_data.address !== undefined)
        property.address = step_data.address;
      if (step_data.arrival_instructions !== undefined)
        property.arrival_instructions = step_data.arrival_instructions;

      // Coordinates can come in two ways
      if (step_data.coordinates !== undefined)
        property.coordinates = step_data.coordinates;
      if (step_data.latitude !== undefined && step_data.longitude !== undefined) {
        property.coordinates = {
          latitude: step_data.latitude,
          longitude: step_data.longitude,
        };
      }

      break;


    case 4: // Photos - Initial upload only (no management operations)
      try {
        let updatedPhotos = property.photos || [];

        // Handle ONLY new photo uploads in case 4
        if (files && files.length > 0) {
          console.log(`Uploading ${files.length} new photos...`);

          try {
            const uploadedPhotos = await uploadPropertyPhotos(
              files,
              property._id
            );

            if (uploadedPhotos && uploadedPhotos.length > 0) {
              // Add new photos to existing ones
              updatedPhotos = [...updatedPhotos, ...uploadedPhotos];
              console.log(
                `Successfully uploaded ${uploadedPhotos.length} new photos`
              );
            }
          } catch (uploadError) {
            console.error("Error uploading new photos:", uploadError);
            throw new Error(`New photo upload failed: ${uploadError.message}`);
          }
        }

        // Handle basic photo reordering if metadata is provided
        if (
          step_data.photos_metadata &&
          Array.isArray(step_data.photos_metadata)
        ) {
          console.log("Reordering photos based on metadata...");

          const reorderedPhotos = [];

          // Sort metadata by index to maintain order
          const sortedMetadata = step_data.photos_metadata.sort(
            (a, b) => a.index - b.index
          );

          sortedMetadata.forEach((metadata) => {
            // Find photo by various possible identifiers
            const photo = updatedPhotos.find(
              (p) =>
                p.public_id === metadata.id ||
                p._id?.toString() === metadata.id ||
                p.url === metadata.originalUrl
            );

            if (photo) {
              // Update photo properties from metadata
              const updatedPhoto = {
                ...photo,
                isCover: metadata.isCover || false,
              };
              reorderedPhotos.push(updatedPhoto);
            }
          });

          // Add any photos that weren't in metadata
          const unmatchedPhotos = updatedPhotos.filter(
            (photo) =>
              !reorderedPhotos.some((rp) => rp.public_id === photo.public_id)
          );

          updatedPhotos = [...reorderedPhotos, ...unmatchedPhotos];
          console.log(
            `Reordered ${reorderedPhotos.length} photos, ${unmatchedPhotos.length} unmatched`
          );
        }
        if (step_data.basic_properties) {
          property.basic_properties = {
            ...property.basic_properties,
            ...step_data.basic_properties,
          };
          console.log("Updated basic_properties in step 4");
        }

        // Final validation and assignment
        property.photos = updatedPhotos;

        // Mark the photos field as modified for Mongoose
        if (property.markModified) {
          property.markModified("photos");
        }

        console.log(
          `Case 4 completed. Property now has ${updatedPhotos.length} total photos`
        );
      } catch (error) {
        console.error("Error handling photos in step 4:", error);
        throw new Error(`Photo operations failed: ${error.message}`);
      }
      break;

    case 5: // Photo Management - Delete, Replace, Reorder
      try {
        let updatedPhotos = [...(property.photos || [])];
        const deletedPhotoIds = [];

        // 1. Handle photo deletions
        if (step_data.deleted_photos?.length > 0) {
          for (const deletedPhoto of step_data.deleted_photos) {
            const photoIndex = updatedPhotos.findIndex(
              (photo) =>
                photo.public_id === deletedPhoto.id ||
                photo._id?.toString() === deletedPhoto.id
            );

            if (photoIndex !== -1) {
              try {
                await deletePropertyPhotos([updatedPhotos[photoIndex].public_id]);
                deletedPhotoIds.push(updatedPhotos[photoIndex].public_id);
                updatedPhotos.splice(photoIndex, 1);
              } catch (deleteError) {
                console.error(`Failed to delete photo:`, deleteError);
              }
            }
          }
        }

        // 2. Handle photo replacements
        if (step_data.replaced_photos?.length > 0 && replacement_files?.length > 0) {
          for (
            let i = 0;
            i < Math.min(step_data.replaced_photos.length, replacement_files.length);
            i++
          ) {
            const replacement = step_data.replaced_photos[i];
            const photoIndex = updatedPhotos.findIndex(
              (photo) =>
                photo.public_id === replacement.originalId ||
                photo._id?.toString() === replacement.originalId
            );

            if (photoIndex !== -1) {
              try {
                await deletePropertyPhotos([updatedPhotos[photoIndex].public_id]);
                deletedPhotoIds.push(updatedPhotos[photoIndex].public_id);

                const [newPhoto] = await uploadPropertyPhotos(
                  [replacement_files[i]],
                  property._id
                );

                updatedPhotos[photoIndex] = {
                  ...newPhoto,
                  isCover:
                    replacement.isCover || updatedPhotos[photoIndex].isCover,
                };
              } catch (replaceError) {
                console.error(`Error replacing photo:`, replaceError);
              }
            }
          }
        }

        // 3. Handle NEW photo uploads
        if (files?.length > 0) {
          const uploadedPhotos = await uploadPropertyPhotos(files, property._id);
          updatedPhotos = [...updatedPhotos, ...uploadedPhotos];
        }

        // 4. Handle photo reordering (from metadata)
        if (step_data.photos_metadata?.length > 0) {
          const photoMap = new Map();
          updatedPhotos.forEach((photo) => {
            photoMap.set(photo.public_id, photo);
          });

          const reorderedPhotos = [];
          const unmatchedPhotos = [];

          step_data.photos_metadata.forEach((metadata) => {
            const photo =
              photoMap.get(metadata.id) ||
              updatedPhotos.find((p) => p._id?.toString() === metadata.id);

            if (photo) {
              reorderedPhotos.push({
                ...photo,
                isCover: metadata.isCover || false,
              });
              photoMap.delete(photo.public_id);
            }
          });

          photoMap.forEach((photo) => {
            unmatchedPhotos.push(photo);
          });

          updatedPhotos = [...reorderedPhotos, ...unmatchedPhotos];
        }

        // 5. Handle photo_count (extra case like step_data from case 4)
        if (step_data.photo_count !== undefined) {
          property.photo_count = step_data.photo_count;
        }

        // Final assignment
        property.photos = updatedPhotos;
        if (property.markModified) {
          property.markModified("photos");
          if (step_data.photo_count !== undefined) {
            property.markModified("photo_count");
          }
        }

        console.log(`Final photos count: ${updatedPhotos.length}`);
      } catch (error) {
        console.error("Error in photo management:", error);
        throw error;
      }
      break;

    case 6: // Amenities (and optionally photo updates)
      try {
        // 1. Handle amenities update
        if (step_data.property_on) {
          property.property_on = {
            ...property.property_on,
            ...step_data.property_on,
          };
          if (property.markModified) property.markModified("property_on");
        }

        // 2. Handle photo count
        if (step_data.photo_count !== undefined) {
          property.photo_count = step_data.photo_count;
          if (property.markModified) property.markModified("photo_count");
        }

        // 3. Handle photo deletions
        if (step_data.deleted_photos?.length > 0 && property.photos) {
          let updatedPhotos = [...property.photos];
          for (const deletedPhoto of step_data.deleted_photos) {
            const photoIndex = updatedPhotos.findIndex(
              (photo) =>
                photo.public_id === deletedPhoto.id ||
                photo._id?.toString() === deletedPhoto.id
            );

            if (photoIndex !== -1) {
              try {
                await deletePropertyPhotos([updatedPhotos[photoIndex].public_id]);
                updatedPhotos.splice(photoIndex, 1);
              } catch (deleteError) {
                console.error(`Failed to delete photo:`, deleteError);
              }
            }
          }
          property.photos = updatedPhotos;
          if (property.markModified) property.markModified("photos");
        }

        // 4. Handle photo replacements
        if (step_data.replaced_photos?.length > 0 && replacement_files?.length > 0) {
          let updatedPhotos = [...(property.photos || [])];
          for (
            let i = 0;
            i < Math.min(step_data.replaced_photos.length, replacement_files.length);
            i++
          ) {
            const replacement = step_data.replaced_photos[i];
            const photoIndex = updatedPhotos.findIndex(
              (photo) =>
                photo.public_id === replacement.originalId ||
                photo._id?.toString() === replacement.originalId
            );

            if (photoIndex !== -1) {
              try {
                await deletePropertyPhotos([updatedPhotos[photoIndex].public_id]);
                const [newPhoto] = await uploadPropertyPhotos(
                  [replacement_files[i]],
                  property._id
                );
                updatedPhotos[photoIndex] = {
                  ...newPhoto,
                  isCover:
                    replacement.isCover || updatedPhotos[photoIndex].isCover,
                };
              } catch (replaceError) {
                console.error(`Error replacing photo:`, replaceError);
              }
            }
          }
          property.photos = updatedPhotos;
          if (property.markModified) property.markModified("photos");
        }

        // 5. Handle photo metadata reorder
        if (step_data.photos_metadata?.length > 0 && property.photos) {
          const updatedPhotos = [...property.photos];
          const photoMap = new Map(updatedPhotos.map((p) => [p.public_id, p]));

          const reorderedPhotos = [];
          const unmatchedPhotos = [];

          step_data.photos_metadata.forEach((metadata) => {
            const photo =
              photoMap.get(metadata.id) ||
              updatedPhotos.find((p) => p._id?.toString() === metadata.id);

            if (photo) {
              reorderedPhotos.push({
                ...photo,
                isCover: metadata.isCover || false,
              });
              photoMap.delete(photo.public_id);
            }
          });

          photoMap.forEach((photo) => unmatchedPhotos.push(photo));
          property.photos = [...reorderedPhotos, ...unmatchedPhotos];
          if (property.markModified) property.markModified("photos");
        }
      } catch (error) {
        console.error("Error handling case 6:", error);
        throw new Error(`Case 6 operations failed: ${error.message}`);
      }
      break;



    case 7: // Amenities or Property_on
      try {
        // 1. Handle amenities updates
        if (
          step_data.indoor !== undefined ||
          step_data.outdoor !== undefined ||
          step_data.nearby !== undefined
        ) {
          if (!property.amenities) {
            property.amenities = {};
          }

          if (step_data.indoor !== undefined) {
            property.amenities.indoor = step_data.indoor;
          }
          if (step_data.outdoor !== undefined) {
            property.amenities.outdoor = step_data.outdoor;
          }
          if (step_data.nearby !== undefined) {
            property.amenities.nearby = step_data.nearby;
          }

          if (property.markModified) {
            property.markModified("amenities");
          }
        }

        // 2. Handle property_on updates
        if (step_data.property_on) {
          property.property_on = {
            ...property.property_on,
            ...step_data.property_on,
          };

          if (property.markModified) {
            property.markModified("property_on");
          }
        }
      } catch (error) {
        console.error("Error handling case 7:", error);
        throw new Error(`Case 7 operations failed: ${error.message}`);
      }
      break;


    case 8: // Availability or Amenities
      try {
        // 1. Handle availability updates
        if (step_data.availability) {
          property.availability = {
            ...property.availability,
            ...step_data.availability,
          };
          if (property.markModified) {
            property.markModified("availability");
          }
        }

        // 2. Handle amenities updates (indoor, outdoor, nearby)
        if (
          step_data.indoor !== undefined ||
          step_data.outdoor !== undefined ||
          step_data.nearby !== undefined
        ) {
          if (!property.amenities) {
            property.amenities = {};
          }

          if (step_data.indoor !== undefined) {
            property.amenities.indoor = step_data.indoor;
          }
          if (step_data.outdoor !== undefined) {
            property.amenities.outdoor = step_data.outdoor;
          }
          if (step_data.nearby !== undefined) {
            property.amenities.nearby = step_data.nearby;
          }

          if (property.markModified) {
            property.markModified("amenities");
          }
        }
      } catch (error) {
        console.error("Error handling case 8:", error);
        throw new Error(`Case 8 operations failed: ${error.message}`);
      }
      break;


    case 9: // Contact Info or Availability
      try {
        // 1. Handle contact info updates
        if (step_data.contact_info) {
          property.contact_info = {
            ...property.contact_info,
            ...step_data.contact_info,
          };
          if (property.markModified) {
            property.markModified("contact_info");
          }
        }

        // 2. Handle availability updates
        if (step_data.availability) {
          property.availability = {
            ...property.availability,
            ...step_data.availability,
          };
          if (property.markModified) {
            property.markModified("availability");
          }
        }
      } catch (error) {
        console.error("Error handling case 9:", error);
        throw new Error(`Case 9 operations failed: ${error.message}`);
      }
      break;


    case 10: // Pricing & Management or Contact Info
      try {
        // 1. Handle pricing updates
        if (step_data.management_plan !== undefined) {
          property.management_plan = step_data.management_plan;
        }
        if (step_data.pricing) {
          property.pricing = {
            ...property.pricing,
            ...step_data.pricing,
          };
          if (property.markModified) property.markModified("pricing");
        }

        // 2. Handle contact info updates
        if (step_data.contact_info) {
          property.contact_info = {
            ...property.contact_info,
            ...step_data.contact_info,
          };
          if (property.markModified) property.markModified("contact_info");
        }
      } catch (error) {
        console.error("Error handling case 10:", error);
        throw new Error(`Case 10 operations failed: ${error.message}`);
      }
      break;

    case 11: // Management, Host Selection, or Pricing
      try {
        // Management-related updates
        if (step_data.management_plan !== undefined) {
          property.management_plan = step_data.management_plan;
        }
        if (step_data.selected_host !== undefined) {
          property.selected_host = step_data.selected_host;
        }
        if (step_data.post_on_behalf !== undefined) {
          property.post_on_behalf = step_data.post_on_behalf;
        }
        if (step_data.approved_by_host !== undefined) {
          property.approved_by_host = step_data.approved_by_host;
        }

        // Pricing updates (alternate structure)
        if (step_data.pricing) {
          property.pricing = {
            ...property.pricing,
            ...step_data.pricing,
          };
          if (property.markModified) property.markModified("pricing");
        }
      } catch (error) {
        console.error("Error handling case 11:", error);
        throw new Error(`Case 11 operations failed: ${error.message}`);
      }
      break;

    case 12: // Local Partner Invitation
      // Handle local partner invitation

      if (step_data.invite_local_partner && step_data.local_partner_data) {
        try {
          const {
            local_partner_id,
            message,
            permissions
          } = step_data.local_partner_data;

          // Validate required fields
          if (!local_partner_id) {
            throw new Error("Local partner ID is required for invitation");
          }


          // Use the existing invite_local_partner service
          const invitation = await localPartner.invite_local_partner(
            property.host_id, // host_id from the property
            local_partner_id,
            message || "You have been invited to manage this property",
            property._id, // property_id
            permissions || []
          );


          // Store the local partner ID in assigned_partner field
          property.assigned_partner = local_partner_id;

        } catch (invitationError) {
          console.error("Error sending local partner invitation:", invitationError);
          throw new Error(`${invitationError.message}`);
        }
      }
      break;
    case 13:
      if (step_data.publish !== undefined) property.status = step_data.publish ? "published" : "draft";
      break;
  }

  // Save the property to database after updates
  try {
    const savedProperty = await property.save();
    console.log(`Property updated successfully for step ${step}`);
    return savedProperty;
  } catch (saveError) {
    console.error("Error saving property to database:", saveError);
    throw new Error(`Failed to save property: ${saveError.message}`);
  }
};

const validate_complete_property = (property) => {
  const requiredFields = [
    { field: "title", value: property.title },
    { field: "description", value: property.description },
    { field: "i_want_to_rent", value: property.i_want_to_rent },
    { field: "address", value: property.address },
    { field: "photos", value: property.photos, isArray: true },
    {
      field: "contact_info.phone_number",
      value: property.contact_info?.phone_number,
    },
    {
      field: "pricing.base_price",
      value: property.pricing?.base_price,
      checkZero: false,
    },
    {
      field: "pricing.guest_price",
      value: property.pricing?.guest_price,
      checkZero: false,
    },
  ];

  const missingFields = [];

  requiredFields.forEach(({ field, value, isArray, checkZero = true }) => {
    if (isArray) {
      if (!Array.isArray(value) || value.length === 0) {
        missingFields.push(field);
      }
    } else if (checkZero) {
      if (
        value === undefined ||
        value === null ||
        value === "" ||
        value === 0
      ) {
        missingFields.push(field);
      }
    } else {
      if (value === undefined || value === null || value === "") {
        missingFields.push(field);
      }
    }
  });

  // Validate phone number format
  if (
    property.contact_info?.phone_number &&
    !/^\+92-\d{10}$/.test(property.contact_info.phone_number)
  ) {
    missingFields.push("contact_info.phone_number (invalid format)");
  }

  return {
    isValid: missingFields.length === 0,
    missingFields,
  };
};

// Service to get properties by host
const get_properties_by_host = async (host_id) => {
  try {
    const properties = await Property.find({ host_id });
    return {
      success: true,
      statusCode: 200,
      data: properties,
    };
  } catch (error) {
    return {
      success: false,
      statusCode: 500,
      message: "Failed to fetch properties for host",
      error: error.message,
    };
  }
};

// Service to get properties assigned to a local partner
const get_properties_by_local_partner = async (partner_id) => {
  try {
    const properties = await Property.find({ assigned_partner: partner_id });
    return {
      success: true,
      statusCode: 200,
      data: properties,
    };
  } catch (error) {
    return {
      success: false,
      statusCode: 500,
      message: "Failed to fetch properties for local partner",
      error: error.message,
    };
  }
};


const fetchApprovedProperties = async ({ limit = 10, skip = 0, sort = "-createdAt" } = {}) => {
  try {
    // Query for approved properties
    const query = {
      admin_approved: true,
      status: "published",
      is_deleted: false,
      $or: [
        { post_on_behalf: { $ne: true } }, // Not posted on behalf
        { post_on_behalf: true, approved_by_host: true } // Posted on behalf AND approved by host
      ]
    };

    // Get total count for pagination
    const total = await Property.countDocuments(query);

    // Fetch properties with review stats
    const properties = await Property.aggregate([
      { $match: query },

      // Lookup reviews for each property
      {
        $lookup: {
          from: "reviews", // collection name in MongoDB
          localField: "_id",
          foreignField: "property_id",
          as: "reviews",
        },
      },

      // Calculate stats
      {
        $addFields: {
          reviewCount: { $size: "$reviews" },
          averageRating: {
            $cond: [
              { $gt: [{ $size: "$reviews" }, 0] },
              { $avg: "$reviews.rating" },
              0,
            ],
          },
        },
      },

      // Remove raw reviews array if you don't need it
      {
        $project: {
          reviews: 0,
        },
      },

      // Sorting, skipping, limiting
      { $sort: { createdAt: sort === "-createdAt" ? -1 : 1 } },
      { $skip: parseInt(skip) },
      { $limit: parseInt(limit) },
    ]);

    return {
      success: true,
      data: {
        properties,
        total,
        limit: parseInt(limit),
        skip: parseInt(skip),
      },
    };
  } catch (error) {
    console.error("Error fetching approved properties:", error);
    return {
      success: false,
      statusCode: 500,
      message: "No featured properties at the moment. Check back soon!",
      error: error.message,
    };
  }
};


export const getPropertyDetails = async (propertyId) => {
  try {
    const pipeline = [
      {
        $match: {
          _id: new mongoose.Types.ObjectId(propertyId),
          status: "published",
        },
      },
      // Host details
      {
        $lookup: {
          from: "users",
          localField: "host_id",
          foreignField: "_id",
          as: "host",
          pipeline: [
            {
              $project: {
                fullname: 1,
                email: 1,
                profile_picture: 1,
                verified: 1,
              },
            },
          ],
        },
      },
      {
        $unwind: {
          path: "$host",
          preserveNullAndEmptyArrays: true,
        },
      },
      
      // Get all properties owned by this host
      {
        $lookup: {
          from: 'properties',
          let: { hostId: '$host_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$host_id', '$$hostId'] },
                status: 'published'
              }
            },
            {
              $project: { _id: 1 }
            }
          ],
          as: 'hostProperties'
        }
      },
      
      // Get all reviews for all of the host's properties
      {
        $lookup: {
          from: 'reviews',
          let: { propertyIds: '$hostProperties._id' },
          pipeline: [
            {
              $match: {
                $expr: { $in: ['$property_id', '$$propertyIds'] }
              }
            },
            {
              $project: {
                rating: 1,
                comment: 1,
                createdAt: 1,
                property_id: 1
              }
            }
          ],
          as: 'allHostReviews'
        }
      },
      
      // Get bookings for current property
      {
        $lookup: {
          from: 'bookings',
          localField: '_id',
          foreignField: 'property_id',
          as: 'bookings',
          pipeline: [
            {
              $match: {
                $or: [
                  { expires_at: { $gt: new Date() } },
                  { status: "confirmed" }
                ]
              }
            },
            {
              $project: {
                user_id: 1,
                type: 1,
                check_in: 1,
                check_out: 1,
                total_amount: 1,
                status: 1,
                expires_at: 1,
                created_at: 1,
                updated_at: 1
              }
            },
            {
              $sort: {
                created_at: -1
              }
            }
          ]
        }
      },
      
      // Get reviews for current property (with reviewer details)
      {
        $lookup: {
          from: 'reviews',
          localField: '_id',
          foreignField: 'property_id',
          as: 'reviews',
          pipeline: [
            {
              $lookup: {
                from: 'users',
                localField: 'user',
                foreignField: '_id',
                as: 'reviewer',
                pipeline: [
                  {
                    $project: {
                      fullname: 1,
                      profile_image: 1,
                      city: 1,
                      location: 1
                    }
                  }
                ]
              }
            },
            {
              $unwind: {
                path: '$reviewer',
                preserveNullAndEmptyArrays: true
              }
            },
            {
              $project: {
                rating: 1,
                comment: 1,
                createdAt: 1,
                updatedAt: 1,
                reviewer: 1
              }
            },
            {
              $sort: {
                createdAt: -1
              }
            }
          ]
        }
      },
      
      // Calculate property and host ratings
      {
        $addFields: {
          // Property average rating and review count
          averageRating: {
            $cond: {
              if: { $gt: [{ $size: '$reviews' }, 0] },
              then: { $avg: '$reviews.rating' },
              else: 0
            }
          },
          totalReviews: { $size: '$reviews' },
          
          // Host average rating and total reviews (across ALL host's properties)
          hostAverageRating: {
            $cond: {
              if: { $gt: [{ $size: '$allHostReviews' }, 0] },
              then: { $avg: '$allHostReviews.rating' },
              else: 0
            }
          },
          hostTotalReviews: { $size: '$allHostReviews' },
          
          // Rating distribution for current property only
          ratingDistribution: {
            $let: {
              vars: {
                ratings: '$reviews.rating'
              },
              in: {
                5: {
                  $size: {
                    $filter: {
                      input: '$$ratings',
                      cond: { $eq: ['$$this', 5] }
                    }
                  }
                },
                4: {
                  $size: {
                    $filter: {
                      input: '$$ratings',
                      cond: { $eq: ['$$this', 4] }
                    }
                  }
                },
                3: {
                  $size: {
                    $filter: {
                      input: '$$ratings',
                      cond: { $eq: ['$$this', 3] }
                    }
                  }
                },
                2: {
                  $size: {
                    $filter: {
                      input: '$$ratings',
                      cond: { $eq: ['$$this', 2] }
                    }
                  }
                },
                1: {
                  $size: {
                    $filter: {
                      input: '$$ratings',
                      cond: { $eq: ['$$this', 1] }
                    }
                  }
                }
              }
            }
          },
          
          // Host rating distribution (across ALL host's properties)
          hostRatingDistribution: {
            $let: {
              vars: {
                ratings: '$allHostReviews.rating'
              },
              in: {
                5: {
                  $size: {
                    $filter: {
                      input: '$$ratings',
                      cond: { $eq: ['$$this', 5] }
                    }
                  }
                },
                4: {
                  $size: {
                    $filter: {
                      input: '$$ratings',
                      cond: { $eq: ['$$this', 4] }
                    }
                  }
                },
                3: {
                  $size: {
                    $filter: {
                      input: '$$ratings',
                      cond: { $eq: ['$$this', 3] }
                    }
                  }
                },
                2: {
                  $size: {
                    $filter: {
                      input: '$$ratings',
                      cond: { $eq: ['$$this', 2] }
                    }
                  }
                },
                1: {
                  $size: {
                    $filter: {
                      input: '$$ratings',
                      cond: { $eq: ['$$this', 1] }
                    }
                  }
                }
              }
            }
          }
        }
      },

      // (Optional) who last updated glove management
      {
        $lookup: {
          from: "users",
          localField: "glove_management.updated_by",
          foreignField: "_id",
          as: "glove_updated_by",
          pipeline: [
            {
              $project: {
                _id: 1,
                fullname: 1,
                email: 1,
              },
            },
          ],
        },
      },
      {
        $unwind: {
          path: "$glove_updated_by",
          preserveNullAndEmptyArrays: true,
        },
      },

      // Final shape
      {
        $project: {
          title: 1,
          description: 1,
          coordinates: 1,
          arrival_instructions: 1,
          photos: {
            $map: {
              input: "$photos",
              as: "photo",
              in: {
                url: "$$photo.url",
                thumbnail: "$$photo.thumbnail",
                isCover: "$$photo.isCover",
              },
            },
          },
          basic_properties: 1,
          pricing: 1,
          availability: 1,
          management_plan: 1,
          contact_info: 1,
          property_on: 1,
          i_want_to_rent: 1,
          address: 1,
          host: {
            _id: '$host._id',
            fullname: '$host.fullname',
            email: '$host.email',
            profile_picture: '$host.profile_picture',
            verified: '$host.verified',
            // Host's overall rating across ALL their properties
            averageRating: { $round: ['$hostAverageRating', 1] },
            totalReviews: '$hostTotalReviews',
            ratingDistribution: '$hostRatingDistribution'
          },
          host_id: 1,
          amenities: 1,
          status: 1,
          bookings: 1,
          reviews: 1, // Reviews for THIS property (with reviewer details)
          averageRating: { $round: ['$averageRating', 1] }, // THIS property's rating
          totalReviews: 1, // THIS property's review count
          ratingDistribution: 1, // THIS property's rating distribution
          created_at: 1,
          updated_at: 1,
          cleaning_status: "$glove_management.cleaning_status",
          key_exchange: "$glove_management.key_exchange_status",
          cleaning_notes: "$glove_management.cleaning_notes",
          keys_notes: "$glove_management.keys_notes",
        }
      }
    ];

    const result = await Property.aggregate(pipeline);
    if (result.length === 0) {
      throw new NotFoundError('Property not found or access denied');
    }
    return result[0];
  } catch (error) {
    console.error("Error in getPropertyDetails service:", error);
    throw error;
  }
};


// Add this function to your property.service.js file

const searchProperties = async ({
  title = '',
  minPrice = 0,
  maxPrice = Number.MAX_SAFE_INTEGER,
  limit = 20,
  skip = 0,
  sort = '-createdAt',
  locationFilter = null,
  checkIn = null,
  checkOut = null,
  availability = false
} = {}) => {

  try {
    // Helper function to normalize dates (set to start of day)
    const normalizeDate = (dateString) => {
      if (!dateString) return null;
      const date = new Date(dateString);
      date.setHours(0, 0, 0, 0);
      return date;
    };

    // Helper function to normalize date to end of day
    const normalizeDateEndOfDay = (dateString) => {
      if (!dateString) return null;
      const date = new Date(dateString);
      date.setHours(23, 59, 59, 999);
      return date;
    };

    // Normalize checkIn and checkOut dates
    const normalizedCheckIn = checkIn ? normalizeDate(checkIn) : null;
    const normalizedCheckOut = checkOut ? normalizeDateEndOfDay(checkOut) : null;
    const currentDate = normalizeDate(new Date()); // Current date at start of day

    // Build match stage for filtering
    const matchStage = {
      status: 'published',
      admin_approved: true
    };

    // Add address search only (case-insensitive partial match)
    if (title && title.trim()) {
      matchStage.address = { $regex: title.trim(), $options: 'i' };
    }

    // Add price range filter
    if (minPrice > 0 || maxPrice < Number.MAX_SAFE_INTEGER) {
      matchStage['pricing.base_price'] = {};

      if (minPrice > 0) {
        matchStage['pricing.base_price'].$gte = Number(minPrice);
      }

      if (maxPrice < Number.MAX_SAFE_INTEGER) {
        matchStage['pricing.base_price'].$lte = Number(maxPrice);
      }
    }

    // Add availability filtering based on check-in and check-out dates
    if (availability || checkIn || checkOut) {
      const availabilityConditions = [];

      // If availability filter is enabled, show only available properties
      if (availability) {
        availabilityConditions.push({
          $or: [
            // Properties available immediately
            { 'availability.available_immediately': true },
            // Properties with specific availability date range
            {
              $and: [
                { 'availability.available_from': { $exists: true, $ne: null } },
                { 'availability.available_to': { $exists: true, $ne: null } },
                // Current date should be within the availability window
                { 'availability.available_from': { $lte: currentDate } },
                { 'availability.available_to': { $gte: currentDate } }
              ]
            }
          ]
        });
      }

      // Add check-in and check-out date validation
      if (normalizedCheckIn && normalizedCheckOut) {
        availabilityConditions.push({
          $or: [
            // Properties available immediately (no date restrictions)
            { 'availability.available_immediately': true },
            // Properties where the requested dates fall within the available period
            {
              $and: [
                { 'availability.available_from': { $exists: true, $ne: null } },
                { 'availability.available_to': { $exists: true, $ne: null } },
                // Property becomes available before or on check-in date
                { 'availability.available_from': { $lte: normalizedCheckIn } },
                // Property remains available until or after check-out date
                { 'availability.available_to': { $gte: normalizedCheckOut } }
              ]
            }
          ]
        });
      }
      // Handle individual date filters if only one is provided
      else if (normalizedCheckIn) {
        availabilityConditions.push({
          $or: [
            // Properties available immediately
            { 'availability.available_immediately': true },
            // Properties available on the check-in date
            {
              $and: [
                { 'availability.available_from': { $exists: true, $ne: null } },
                { 'availability.available_to': { $exists: true, $ne: null } },
                { 'availability.available_from': { $lte: normalizedCheckIn } },
                { 'availability.available_to': { $gte: normalizedCheckIn } }
              ]
            }
          ]
        });
      }
      else if (normalizedCheckOut) {
        availabilityConditions.push({
          $or: [
            // Properties available immediately
            { 'availability.available_immediately': true },
            // Properties available on the check-out date
            {
              $and: [
                { 'availability.available_from': { $exists: true, $ne: null } },
                { 'availability.available_to': { $exists: true, $ne: null } },
                { 'availability.available_from': { $lte: normalizedCheckOut } },
                { 'availability.available_to': { $gte: normalizedCheckOut } }
              ]
            }
          ]
        });
      }

      // Apply availability conditions
      if (availabilityConditions.length > 0) {
        if (matchStage.$and) {
          matchStage.$and = matchStage.$and.concat(availabilityConditions);
        } else {
          matchStage.$and = availabilityConditions;
        }
      }
    }

    // Add location-based filtering (unchanged)
    if (locationFilter) {
      if (locationFilter.type === 'point') {
        matchStage['coordinates'] = {
          $geoWithin: {
            $centerSphere: [
              [locationFilter.longitude, locationFilter.latitude],
              locationFilter.radius / 6378.1
            ]
          }
        };
      }
      else if (locationFilter.type === 'bounds') {
        matchStage['coordinates.latitude'] = {
          $gte: locationFilter.southwest.lat,
          $lte: locationFilter.northeast.lat
        };
        matchStage['coordinates.longitude'] = {
          $gte: locationFilter.southwest.lng,
          $lte: locationFilter.northeast.lng
        };
      }
      else if (locationFilter.type === 'address') {
        const addressRegex = { $regex: locationFilter.address, $options: 'i' };
        const addressConditions = [
          { 'address': addressRegex },
          { 'address.street': addressRegex },
          { 'address.city': addressRegex },
          { 'address.area': addressRegex },
          { 'address.state': addressRegex },
          { 'address.country': addressRegex }
        ];

        if (matchStage.$or) {
          matchStage.$or = matchStage.$or.concat(addressConditions);
        } else {
          matchStage.$or = addressConditions;
        }
      }
    }

    // Parse sort parameter
    let sortStage = {};
    if (sort.startsWith('-')) {
      sortStage[sort.substring(1)] = -1;
    } else {
      sortStage[sort] = 1;
    }

    // Build aggregation pipeline
    const pipeline = [
      {
        $match: matchStage
      }
    ];

    // Add distance calculation for point-based searches (unchanged)
    if (locationFilter && locationFilter.type === 'point') {
      pipeline.push({
        $addFields: {
          distance: {
            $multiply: [
              {
                $acos: {
                  $add: [
                    {
                      $multiply: [
                        { $sin: { $degreesToRadians: locationFilter.latitude } },
                        { $sin: { $degreesToRadians: '$coordinates.latitude' } }
                      ]
                    },
                    {
                      $multiply: [
                        { $cos: { $degreesToRadians: locationFilter.latitude } },
                        { $cos: { $degreesToRadians: '$coordinates.latitude' } },
                        {
                          $cos: {
                            $degreesToRadians: {
                              $subtract: ['$coordinates.longitude', locationFilter.longitude]
                            }
                          }
                        }
                      ]
                    }
                  ]
                }
              },
              6378.1
            ]
          }
        }
      });

      sortStage = { distance: 1, ...sortStage };
    }

    // Add availability status calculation with proper date handling
    pipeline.push({
      $addFields: {
        availabilityStatus: {
          $cond: {
            if: { $eq: ['$availability.available_immediately', true] },
            then: 'available_immediately',
            else: {
              $cond: {
                if: {
                  $and: [
                    { $ne: ['$availability.available_from', null] },
                    { $ne: ['$availability.available_to', null] },
                    { $lte: ['$availability.available_from', currentDate] },
                    { $gte: ['$availability.available_to', currentDate] }
                  ]
                },
                then: 'available_in_date_range',
                else: {
                  $cond: {
                    if: {
                      $and: [
                        { $ne: ['$availability.available_from', null] },
                        { $ne: ['$availability.available_to', null] }
                      ]
                    },
                    then: 'date_range_set_but_not_current',
                    else: 'availability_not_set'
                  }
                }
              }
            }
          }
        },
        // Calculate if property is available for the requested dates
        isAvailableForRequestedDates: normalizedCheckIn && normalizedCheckOut ? {
          $or: [
            // Available immediately
            { $eq: ['$availability.available_immediately', true] },
            // Available for the specific date range requested
            {
              $and: [
                { $ne: ['$availability.available_from', null] },
                { $ne: ['$availability.available_to', null] },
                // Property is available from before/on check-in date
                { $lte: ['$availability.available_from', normalizedCheckIn] },
                // Property is available until after/on check-out date  
                { $gte: ['$availability.available_to', normalizedCheckOut] }
              ]
            }
          ]
        } : normalizedCheckIn ? {
          $or: [
            { $eq: ['$availability.available_immediately', true] },
            {
              $and: [
                { $ne: ['$availability.available_from', null] },
                { $ne: ['$availability.available_to', null] },
                { $lte: ['$availability.available_from', normalizedCheckIn] },
                { $gte: ['$availability.available_to', normalizedCheckIn] }
              ]
            }
          ]
        } : null
      }
    });

    // Rest of the pipeline remains unchanged
    pipeline.push(
      {
        $lookup: {
          from: 'users',
          localField: 'host_id',
          foreignField: '_id',
          as: 'host',
          pipeline: [
            {
              $project: {
                fullname: 1,
                email: 1,
                profile_picture: 1,
                verified: 1
              }
            }
          ]
        }
      },
      {
        $unwind: {
          path: '$host',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $project: {
          title: 1,
          description: 1,
          photos: 1,
          basic_properties: 1,
          management_plan: 1,
          pricing: 1,
          address: 1,
          coordinates: 1,
          host: 1,
          host_id: 1,
          amenities: 1,
          availability: 1,
          availabilityStatus: 1,
          isAvailableForRequestedDates: 1,
          property_on: 1,
          i_want_to_rent: 1,
          createdAt: 1,
          updatedAt: 1,
          distance: 1
        }
      },
      {
        $sort: sortStage
      },
      {
        $facet: {
          data: [
            { $skip: parseInt(skip) },
            { $limit: parseInt(limit) }
          ],
          totalCount: [
            { $count: 'count' }
          ],
          availabilityStats: [
            {
              $group: {
                _id: '$availabilityStatus',
                count: { $sum: 1 }
              }
            }
          ]
        }
      }
    );

    // Execute aggregation
    const [result] = await Property.aggregate(pipeline);

    const properties = result.data || [];
    const total = result.totalCount[0]?.count || 0;
    const stats = result.availabilityStats || [];

    return {
      success: true,
      statusCode: 200,
      data: {
        properties,
        total,
        limit: parseInt(limit),
        skip: parseInt(skip),
        availabilityStats: stats,
        searchCriteria: {
          title: title || null,
          minPrice: minPrice > 0 ? minPrice : null,
          maxPrice: maxPrice < Number.MAX_SAFE_INTEGER ? maxPrice : null,
          checkIn: checkIn || null,
          checkOut: checkOut || null,
          availability: availability,
          location: locationFilter || null
        }
      }
    };

  } catch (error) {
    console.error('Error in searchProperties service:', error);
    return {
      success: false,
      statusCode: 500,
      message: 'Failed to search properties',
      error: error.message
    };
  }
};
const getLocalPartners = async () => {
  try {
    const localPartners = await User.find({
      role: { $in: ['local_partner'] },
      is_local_partner_verified: true,
      email_verified: true
    }).select('-password -__v');

    return localPartners;
  } catch (error) {
    throw new Error(`Error fetching local partners: ${error.message}`);
  }
};


const searchLocalPartners = async (searchQuery) => {
  try {
    const searchRegex = new RegExp(searchQuery, 'i'); // Case-insensitive search

    const localPartners = await User.find({
      role: { $in: ['local_partner'] },
      is_local_partner_verified: true,
      $or: [
        { name: { $regex: searchRegex } },
        { email: { $regex: searchRegex } },
        { company: { $regex: searchRegex } },
        { city: { $regex: searchRegex } },
        { address: { $regex: searchRegex } }
      ]
    }).select('-password -__v');

    return localPartners;
  } catch (error) {
    throw new Error(`Error searching local partners: ${error.message}`);
  }
};
const getHostProperties = async (hostId) => {
  try {
    const hostObjectId = new mongoose.Types.ObjectId(hostId);

    // Calculate date 7 days ago
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const hostProperties = await Property.aggregate([
      {
        $match: {
          host_id: hostObjectId,
          is_deleted: false,
          $or: [
            {
              // For draft properties from last 7 days (created OR updated)
              status: "draft",
              $or: [
                { createdAt: { $gte: sevenDaysAgo } }, // Changed from created_at
                { updatedAt: { $gte: sevenDaysAgo } }  // Changed from updated_at
              ]
            },
            {
              // For all non-draft properties
              status: { $ne: "draft" }
            }
          ]
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "assigned_partner",
          foreignField: "_id",
          as: "assignedPartnerDetails",
          pipeline: [
            {
              $project: {
                _id: 1,
                fullname: 1,
                email: 1,
                phone_number: 1,
              }
            }
          ]
        }
      },
      {
        $lookup: {
          from: "reviews", // Make sure this matches your actual reviews collection name
          localField: "_id",
          foreignField: "property_id",
          as: "reviews"
        }
      },
      {
        $unwind: {
          path: "$assignedPartnerDetails",
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $addFields: {
          reviewsCount: { $size: "$reviews" },
          averageRating: {
            $cond: {
              if: { $gt: [{ $size: "$reviews" }, 0] },
              then: { $avg: "$reviews.rating" },
              else: 0
            }
          }
        }
      },
      {
        $project: {
          reviews: 0 // Remove the reviews array from final output to keep response clean
        }
      },
      {
        // Sort by most recent first
        $sort: {
          updatedAt: -1,  // Changed from updated_at
          createdAt: -1   // Changed from created_at
        }
      }
    ]);

    return hostProperties;
  } catch (error) {
    throw new Error(`Error fetching host properties: ${error.message}`);
  }
};

const deleteHostProperty = async (propertyId, hostId) => {
  try {
    // Validate inputs
    if (!propertyId || !hostId) {
      throw new Error("Property ID and Host ID are required");
    }

    // Soft delete: Set is_deleted to true with ownership check
    const deletedProperty = await Property.findOneAndUpdate(
      {
        _id: propertyId,
        host_id: hostId,
        is_deleted: false
      },
      {
        $set: { is_deleted: true }, // Update the field
      },
      {
        new: true // Return updated document
      }
    );

    if (!deletedProperty) {
      throw new Error(
        "Property not found, already deleted, or you do not have permission to delete this property"
      );
    }

    return deletedProperty;
  } catch (error) {
    throw new Error(`Error deleting host property: ${error.message}`);
  }
};

const view_property_details = async (propertyId) => {
  try {
    // Validate property ID
    if (!mongoose.Types.ObjectId.isValid(propertyId)) {
      throw new Error('Invalid property ID format');
    }

    const pipeline = [
      {
        $match: {
          _id: new mongoose.Types.ObjectId(propertyId)
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'host_id',
          foreignField: '_id',
          as: 'host',
          pipeline: [
            {
              $project: {
                fullname: 1,
                email: 1,
                _id: 1,
                profile_image: 1,
                is_host_verified: 1,
                rating: 1
              }
            }
          ]
        }
      },
      {
        $unwind: {
          path: '$host',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $project: {
          title: 1,
          description: 1,
          photos: {
            $map: {
              input: '$photos',
              as: 'photo',
              in: {
                url: '$$photo.url',
                thumbnail: '$$photo.thumbnail',
                isCover: '$$photo.isCover'
              }
            }
          },
          basic_properties: 1,
          pricing: 1,
          availability: 1,
          contact_info: 1,
          property_on: 1,
          i_want_to_rent: 1,
          address: 1,
          coordinates: 1,
          amenities: 1,
          status: 1,
          admin_approved: 1,
          created_at: 1,
          updated_at: 1,
          host: {
            fullname: '$host.fullname',
            email: '$host.email',
            _id: '$host._id',
            profile_image: '$host.profile_image',
            is_host_verified: '$host.is_host_verified',
            rating: '$host.rating'
          }
        }
      }
    ];

    const [property] = await Property.aggregate(pipeline);

    if (!property) {
      throw new Error('Property not found');
    }

    return property;
  } catch (error) {
    console.error('Error in view_property_details service:', error);
    throw error;
  }
}
const getHostPendingPropertiesListedByLocalPartner = async (hostId) => {
  const pendingProperties = await Property.aggregate([
    {
      $match: {
        selected_host: hostId,
        status: 'published'
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "host_id",
        foreignField: "_id",
        as: "local_partner",
      },
    },
    {
      $unwind: "$local_partner",
    },
    // Lookup the selected host details
    {
      $lookup: {
        from: "users",
        localField: "selected_host",
        foreignField: "email",
        as: "selected_host_details",
      },
    },
    {
      $unwind: "$selected_host_details",
    },
    // Lookup total PUBLISHED properties created by local partner
    {
      $lookup: {
        from: "properties",
        let: { localPartnerId: "$local_partner._id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  {
                    $or: [
                      { $eq: ["$host_id", "$$localPartnerId"] },
                      { $eq: ["$assigned_partner", "$$localPartnerId"] }
                    ]
                  },
                  { $eq: ["$status", "published"] } // Add status filter here
                ]
              }
            }
          },
          {
            $count: "total"
          }
        ],
        as: "partner_property_count"
      }
    },
    // Project desired fields
    {
      $project: {
        _id: 1,
        title: 1,
        description: 1,
        price: 1,
        address: 1,
        pricing: 1,
        basic_properties: 1,
        approved_by_host: 1,
        photos: 1,
        amenities: 1,
        property_type: 1,
        rejected_by_host: 1,
        status: 1,
        createdAt: 1,
        updatedAt: 1,
        // Include local partner who created the property
        local_partner: {
          _id: "$local_partner._id",
          fullname: "$local_partner.fullname",
          email: "$local_partner.email",
          profile_image: "$local_partner.profile_image",
          createdAt: '$local_partner.createdAt',
          total_properties: {
            $ifNull: [
              { $arrayElemAt: ["$partner_property_count.total", 0] },
              0
            ]
          }
        },
        // Include selected host details
        selected_host: {
          _id: "$selected_host_details._id",
          fullname: "$selected_host_details.fullname",
          email: "$selected_host_details.email",
          profile_image: "$selected_host_details.profile_image",
          is_host_verified: "$selected_host_details.is_host_verified",
          rating: "$selected_host_details.rating",
        },
      },
    },
    {
      $sort: { createdAt: -1 }, // Sort by newest first
    },
  ]);

  return {
    properties: pendingProperties,
    total: pendingProperties.length,
  };
};

const approveLocalPartnerProperty = async (id, userId, action, host_id) => {

  try {
    let updateFields;

    if (action === "approve") {
      // First, find the property to get current host_id
      const property = await Property.findOne({
        _id: id,
        selected_host: userId
      });

      if (!property) {
        throw new Error('Property not found or user not authorized to approve this property');
      }

      updateFields = {
        approved_by_host: true,
        rejected_by_host: false,
        assigned_partner: property.host_id, // Previous host_id goes here
        host_id: host_id, // New host_id from parameter
        selected_host: null,
        management_plan: 'Local Partner'
      };
    } else if (action === "reject") {
      updateFields = {
        rejected_by_host: true,
        approved_by_host: false
      };
    } else {
      throw new Error("Invalid action. Must be 'approve' or 'reject'.");
    }

    // Update the property
    const updatedProperty = await Property.findOneAndUpdate(
      {
        _id: id,
        selected_host: userId
      },
      updateFields,
      {
        new: true, // Return the updated document
        runValidators: true // Run schema validators
      }
    );

    if (!updatedProperty) {
      throw new Error('Property not found or user not authorized to approve this property');
    }

    return {
      success: true,
      message: `Property ${action}ed successfully`,
      data: updatedProperty
    };
  } catch (error) {
    throw new Error(`Failed to ${action} property: ${error.message}`);
  }
};

const addBlockedDates = async (propertyId, blockedDatesData) => {
  try {
    const { start_date, end_date, reason } = blockedDatesData;

    // Validate dates
    const startDate = new Date(start_date);
    const endDate = new Date(end_date);

    if (startDate >= endDate) {
      throw new Error('End date must be after start date');
    }

    // Check if property exists
    const property = await Property.findById(propertyId);
    if (!property) {
      throw new Error('Property not found');
    }

    // Check for overlapping bookings
    const overlappingBookings = await Booking.find({
      property_id: propertyId,
      status: { $in: ['confirmed', 'checked_in'] },
      $or: [
        {
          check_in: { $lte: endDate },
          check_out: { $gte: startDate }
        }
      ]
    });

    if (overlappingBookings.length > 0) {
      throw new Error('Cannot block dates with existing bookings');
    }

    // Check for overlapping blocked dates
    const overlappingBlocked = property.availability.blocked_dates.some(blocked => {
      const blockedStart = new Date(blocked.start_date);
      const blockedEnd = new Date(blocked.end_date);

      return (startDate <= blockedEnd && endDate >= blockedStart);
    });

    if (overlappingBlocked) {
      throw new Error('Dates overlap with existing blocked dates');
    }

    // Add blocked dates
    const newBlockedDate = {
      start_date: startDate,
      end_date: endDate,
      reason: reason || "Unavailable"
    };

    const updatedProperty = await Property.findByIdAndUpdate(
      propertyId,
      {
        $push: {
          'availability.blocked_dates': newBlockedDate
        }
      },
      { new: true }
    );

    return updatedProperty.availability.blocked_dates;
  } catch (error) {
    throw new Error(`Error adding blocked dates: ${error.message}`);
  }
};

const removeBlockedDates = async (propertyId, blockedDateId) => {
  try {
    const property = await Property.findById(propertyId);
    if (!property) {
      throw new Error('Property not found');
    }

    const updatedProperty = await Property.findByIdAndUpdate(
      propertyId,
      {
        $pull: {
          'availability.blocked_dates': { _id: blockedDateId }
        }
      },
      { new: true }
    );

    return updatedProperty.availability.blocked_dates;
  } catch (error) {
    throw new Error(`Error removing blocked dates: ${error.message}`);
  }
};

// Get blocked dates for a property
const getBlockedDates = async (propertyId) => {
  try {
    const property = await Property.findById(propertyId)
      .select('availability.blocked_dates');

    if (!property) {
      throw new Error('Property not found');
    }

    return property.availability.blocked_dates;
  } catch (error) {
    throw new Error(`Error fetching blocked dates: ${error.message}`);
  }
};
export default {
  approveLocalPartnerProperty,
  searchLocalPartners,
  getHostPendingPropertiesListedByLocalPartner,
  deleteHostProperty,
  getLocalPartners,
  getHostProperties,
  getPropertyDetails,
  fetchApprovedProperties,
  create_or_update_property,
  get_property_draft,
  get_user_drafts,
  delete_draft,
  submit_property_for_approval,
  get_all_properties,
  get_pending_properties,
  approve_reject_property,
  get_properties_by_host,
  get_properties_by_local_partner,
  searchProperties,
  view_property_details,
  removeBlockedDates,
  addBlockedDates,
  getBlockedDates
};