import Property from "../../models/property.model.js";
import mongoose from "mongoose";
import property_service from "../../services/property.service.js";
import { validationResult } from "express-validator";
import {
  uploadPropertyPhotos,
  deletePropertyPhotos,
} from "../../utils/cloudinary.js";

const create_or_update_property = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
      received_body: req.body,
    });
  }

  try {
    const { property_id = null, step, step_data, is_draft = true } = req.body;
    const host_id = req.user?.id || req.body;

    const finalStep = parseInt(step);

    // Extract files for photo operations (step 4)
    let files = null;
    let replacement_files = null;

    if (req.files) {
      // Handle organized files (from organizePropertyFiles middleware)
      if (req.organizedFiles) {
        files =
          req.organizedFiles.photos.length > 0
            ? req.organizedFiles.photos
            : req.organizedFiles.new_photos.length > 0
              ? req.organizedFiles.new_photos
              : null;
        replacement_files =
          req.organizedFiles.replacement_photos.length > 0
            ? req.organizedFiles.replacement_photos
            : null;
      } else {
        // Handle direct multer files object
        files = req.files.photos || req.files.new_photos || null;
        replacement_files = req.files.replacement_photos || null;

        // Fallback for single array approach
        if (!files && Array.isArray(req.files)) {
          files = req.files.filter(
            (file) =>
              file.fieldname === "photos" || file.fieldname === "new_photos"
          );
          replacement_files = req.files.filter(
            (file) => file.fieldname === "replacement_photos"
          );

          files = files.length > 0 ? files : null;
          replacement_files =
            replacement_files.length > 0 ? replacement_files : null;
        }
      }
    }

    // Parse JSON fields for photo operations if they exist
    let parsedStepData = step_data;

    if (finalStep === 4 || finalStep === 5) {
      try {
        // Parse deleted photos if sent as JSON string
        if (req.body.deleted_photos) {
          const deletedPhotos =
            typeof req.body.deleted_photos === "string"
              ? JSON.parse(req.body.deleted_photos)
              : req.body.deleted_photos;

          parsedStepData = {
            ...parsedStepData,
            deleted_photos: deletedPhotos,
          };
        }

        // Parse replaced photos if sent as JSON string
        if (req.body.replaced_photos) {
          const replacedPhotos =
            typeof req.body.replaced_photos === "string"
              ? JSON.parse(req.body.replaced_photos)
              : req.body.replaced_photos;

          parsedStepData = {
            ...parsedStepData,
            replaced_photos: replacedPhotos,
          };
        }
      } catch (parseError) {
        console.error("Error parsing photo operation data:", parseError);
        return res.status(400).json({
          success: false,
          message: "Invalid JSON format in photo operation data",
          error: parseError.message,
        });
      }
    }

    // Call the enhanced service with all photo operation parameters
    const result = await property_service.create_or_update_property({
      property_id,
      step: finalStep,
      step_data: parsedStepData,
      is_draft,
      host_id,
      files, // New photo files
      replacement_files, // Replacement photo files
    });

    // Proper null/undefined check with detailed logging
    if (!result) {
      console.error("Service returned null/undefined result");
      return res.status(500).json({
        success: false,
        message: "Service returned no response",
      });
    }

    // Check if result has the expected structure
    if (typeof result !== "object" || !result.hasOwnProperty("success")) {
      console.error("Service returned invalid result structure:", result);
      return res.status(500).json({
        success: false,
        message: "Service returned invalid response format",
      });
    }

    // Ensure statusCode exists, default to 500 if missing
    const statusCode = result.statusCode || 500;

    // Enhanced response with photo operation feedback
    const response = {
      success: result.success,
      message: result.message || "Operation completed",
      data: result.data,
      missing_fields: result.missing_fields,
      error: result.error,
    };

    // Add photo operation summary for step 4 success responses
    if (finalStep === 4 && result.success && result.data) {
      response.photo_operations_summary = {
        total_photos: result.data.photo_count || 0,
        operations_performed: {
          new_uploads: files?.length || 0,
          replacements: replacement_files?.length || 0,
          deletions: parsedStepData.deleted_photos?.length || 0,
        },
      };
    }

    return res.status(statusCode).json(response);
  } catch (err) {
    console.error("Error in create_or_update_property controller:", err);

    // Enhanced error response with more context
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: err.message,
      context: {
        step: req.body.step,
        property_id: req.body.property_id,
        operation_type: req.body.property_id ? "update" : "create",
      },
    });
  }
};

/* ---------------- helpers ---------------- */
const safeParse = (v, fallback = null) => {
  if (v == null) return fallback;
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return fallback;
  }
};

const toNum = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

const uniqStrings = (arr) =>
  Array.from(
    new Set(
      (Array.isArray(arr) ? arr : [])
        .map((x) => (x == null ? "" : String(x).trim()))
        .filter(Boolean)
    )
  );

const getPhotoKey = (ph) =>
  ph?.id ||
  ph?._id?.toString?.() ||
  ph?.public_id ||
  ph?.key ||
  ph?.url ||
  ph?.path;

const isPhotoOpRequest = (body, files) =>
  Boolean(
    body?.deleted_photos ||
    body?.replaced_photos ||
    body?.photo_order ||
    (files &&
      (files.photos?.length ||
        files.new_photos?.length ||
        files.replacement_photos?.length ||
        Array.isArray(files)))
  );

// roles: "admin", "super_admin", "property_manager", "host", "local_partner"
const hasRole = (user, role) => {
  if (!user) return false;
  const r = Array.isArray(user.role) ? user.role : [user.role].filter(Boolean);
  return r.map(String).includes(role);
};

const isSameId = (a, b) => {
  try {
    return String(a) === String(b);
  } catch {
    return false;
  }
};

const canManageGlove = (user, property) => {
  if (!user || !property) return false;
  // Admins
  if (hasRole(user, "admin") || hasRole(user, "super_admin")) return true;
  // Property managers
  if (hasRole(user, "property_manager")) return true;
  // Host (owner)
  if (hasRole(user, "host") && isSameId(property.host_id, user.id || user._id))
    return true;
  // Assigned Local Partner
  if (
    hasRole(user, "local_partner") &&
    property.assigned_partner &&
    isSameId(property.assigned_partner, user.id || user._id)
  )
    return true;

  return false;
};

/* ---------------- controller ---------------- */
export const editProperty = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID format",
      });
    }

    const property = await Property.findById(id);
    if (!property) {
      return res
        .status(404)
        .json({ success: false, message: "Property not found" });
    }

    // Normalize files input (supports .fields(), .any(), or organizePropertyFiles)
    const filesByField = (() => {
      if (req.organizedFiles) return req.organizedFiles;
      const blank = { photos: [], replacement_photos: [], new_photos: [] };
      if (!req.files) return blank;

      if (Array.isArray(req.files)) {
        // from .any()
        req.files.forEach((f) => {
          if (blank[f.fieldname]) blank[f.fieldname].push(f);
        });
        return blank;
      }
      // from .fields()
      return {
        photos: req.files.photos || [],
        replacement_photos: req.files.replacement_photos || [],
        new_photos: req.files.new_photos || [],
      };
    })();

    const body = req.body || {};
    const step_data = safeParse(body.step_data, body.step_data) || {};

    /* ---------- simple fields (only set if provided) ---------- */
    if (body.title != null || step_data.title != null) {
      property.title = String(body.title ?? step_data.title).trim();
    }
    if (body.description != null || step_data.description != null) {
      property.description = String(body.description ?? step_data.description);
    }
    if (body.address != null || step_data.address != null) {
      property.address = String(body.address ?? step_data.address).trim();
    }

    // coordinates (accepts nested or flat)
    const coords =
      safeParse(body.coordinates, body.coordinates) ||
      step_data.coordinates ||
      {};
    if (coords && typeof coords === "object") {
      if (coords.latitude != null)
        property.set("coordinates.latitude", Number(coords.latitude));
      if (coords.longitude != null)
        property.set("coordinates.longitude", Number(coords.longitude));
    }
    if (body.latitude != null)
      property.set("coordinates.latitude", Number(body.latitude));
    if (body.longitude != null)
      property.set("coordinates.longitude", Number(body.longitude));

    // basic_properties
    const basic =
      safeParse(body.basic_properties, body.basic_properties) ||
      step_data.basic_properties ||
      {};
    const setIfNum = (path, val) => {
      if (val != null) property.set(path, toNum(val, 0));
    };
    setIfNum("basic_properties.bedrooms", basic.bedrooms ?? body.bedrooms);
    setIfNum("basic_properties.beds", basic.beds ?? body.beds);
    setIfNum("basic_properties.bathrooms", basic.bathrooms ?? body.bathrooms);
    const sqft =
      basic.squareFootage ??
      basic.square_footage ??
      body.squareFootage ??
      body.square_footage;
    setIfNum("basic_properties.squareFootage", sqft);

    // contact_info (phone is optional)
    const contact =
      safeParse(body.contact_info, body.contact_info) ||
      step_data.contact_info ||
      {};
    const phone =
      contact.phone_number ??
      contact.phoneNumber ??
      body.phone_number ??
      body.phoneNumber;
    if (phone != null) property.set("contact_info.phone_number", String(phone));
    const pcm =
      contact.preferred_contact_method ??
      body.preferred_contact_method ??
      step_data.preferred_contact_method;
    if (pcm != null)
      property.set("contact_info.preferred_contact_method", String(pcm));

    // amenities (supports flat, nested, dot-notation) + overwrite flag
    const amenitiesNested =
      safeParse(body.amenities, body.amenities) || step_data.amenities || {};
    const overwrite = Boolean(
      amenitiesNested?.overwrite ??
      body["amenities.overwrite"] ??
      step_data["amenities.overwrite"] ??
      body.overwrite
    );

    const indoor = uniqStrings(
      safeParse(body.indoor, body.indoor) ??
      amenitiesNested.indoor ??
      step_data["amenities.indoor"] ??
      []
    );
    const outdoor = uniqStrings(
      safeParse(body.outdoor, body.outdoor) ??
      amenitiesNested.outdoor ??
      step_data["amenities.outdoor"] ??
      []
    );
    const nearby = uniqStrings(
      safeParse(body.nearby, body.nearby) ??
      amenitiesNested.nearby ??
      step_data["amenities.nearby"] ??
      []
    );

    if (overwrite) {
      // Replace (even empty arrays) when explicitly requested
      property.set("amenities.indoor", indoor);
      property.set("amenities.outdoor", outdoor);
      property.set("amenities.nearby", nearby);
    } else {
      if (indoor?.length) property.set("amenities.indoor", indoor);
      if (outdoor?.length) property.set("amenities.outdoor", outdoor);
      if (nearby?.length) property.set("amenities.nearby", nearby);
    }

    // pricing (supports nested + dot + flat)
    const pricing =
      safeParse(body.pricing, body.pricing) || step_data.pricing || {};
    const base =
      body.base_price ??
      body.basePrice ??
      pricing.base_price ??
      pricing.basePrice ??
      body["pricing.base_price"] ??
      step_data["pricing.base_price"];
    const guest =
      body.guest_price ??
      body.guestPrice ??
      pricing.guest_price ??
      pricing.guestPrice ??
      body["pricing.guest_price"] ??
      step_data["pricing.guest_price"];

    if (base != null) property.set("pricing.base_price", toNum(base, 0));
    if (guest != null)
      property.set("pricing.guest_price", toNum(guest, toNum(base, 0)));

    const management_plan =
      body.management_plan ??
      pricing.management_plan ??
      step_data.management_plan;
    if (management_plan != null)
      property.set("management_plan", String(management_plan));

    if (body.status) property.status = String(body.status);
    if (body.is_draft != null) {
      const d = String(body.is_draft).toLowerCase();
      property.status = ["true", "1", "yes", "y"].includes(d)
        ? "draft"
        : "published";
    }

    /* ---------- photo operations (only if present) ---------- */
    if (isPhotoOpRequest(body, filesByField)) {
      const deleted_photos =
        safeParse(body.deleted_photos, body.deleted_photos) || [];
      const replaced_photos =
        safeParse(body.replaced_photos, body.replaced_photos) || [];
      const photo_order = safeParse(body.photo_order, body.photo_order) || [];

      const newFiles = filesByField.photos?.length
        ? filesByField.photos
        : filesByField.new_photos?.length
          ? filesByField.new_photos
          : [];
      const replacementFiles = filesByField.replacement_photos || [];

      let current = Array.isArray(property.photos) ? [...property.photos] : [];

      // Deletions
      if (deleted_photos.length) {
        const delSet = new Set(deleted_photos.map(String));
        const toDeletePublicIds = [];
        current = current.filter((ph) => {
          const match = delSet.has(String(getPhotoKey(ph)));
          if (match && ph.public_id) toDeletePublicIds.push(ph.public_id);
          return !match;
        });
        if (toDeletePublicIds.length) {
          try {
            await deletePropertyPhotos(toDeletePublicIds);
          } catch (e) {
            // non-fatal
          }
        }
      }

      // Replacements: replaced_photos[i] -> replacementFiles[i]
      if (replaced_photos.length && replacementFiles.length) {
        const uploadedReplacements = await uploadPropertyPhotos(
          replacementFiles,
          property._id
        );
        for (
          let i = 0;
          i < replaced_photos.length && i < uploadedReplacements.length;
          i++
        ) {
          const targetId = String(replaced_photos[i]);
          const uploaded = uploadedReplacements[i];
          const idx = current.findIndex(
            (ph) => String(getPhotoKey(ph)) === targetId
          );
          if (idx >= 0) {
            if (current[idx]?.public_id) {
              try {
                await deletePropertyPhotos([current[idx].public_id]);
              } catch (e) { }
            }
            current.splice(idx, 1, uploaded);
          } else {
            current.push(uploaded);
          }
        }
      }

      // New uploads
      if (newFiles.length) {
        const uploaded = await uploadPropertyPhotos(newFiles, property._id);
        current.push(...uploaded);
      }

      // Reorder (only if a full order is provided)
      if (
        Array.isArray(photo_order) &&
        photo_order.length &&
        photo_order.length === current.length
      ) {
        const mapById = new Map(
          current.map((ph) => [String(getPhotoKey(ph)), ph])
        );
        const reordered = photo_order
          .map((pid) => mapById.get(String(pid)))
          .filter(Boolean);
        if (reordered.length === current.length) current = reordered;
      }

      property.photos = current;
    }

    /* ---------- White-Glove (glove_management) ---------- */
    {
      // Accept nested or flat fields
      const gm =
        safeParse(body.glove_management, body.glove_management) ||
        step_data.glove_management ||
        {};

      // Unified sources (supporting alternative names)
      const cleaning =
        gm.cleaning_status ??
        body.cleaning_status ??
        step_data.cleaning_status;

      // key exchange aliases handled here
      const keyExchange =
        gm.key_exchange_status ??
        gm.keys_exchange ??
        gm.key_exchange ??
        body.key_exchange_status ??
        body.keys_exchange ??
        body.key_exchange ??
        step_data.key_exchange_status ??
        step_data.keys_exchange ??
        step_data.key_exchange;

      const cleaning_notes =
        gm.cleaning_notes ?? body.cleaning_notes ?? step_data.cleaning_notes;

      const keys_notes =
        gm.keys_notes ?? body.keys_notes ?? step_data.keys_notes;

      // Only touch if any WG field present
      if (
        cleaning !== undefined ||
        keyExchange !== undefined ||
        cleaning_notes !== undefined ||
        keys_notes !== undefined
      ) {

        // current & next cleaning state
        const currentCleaning =
          property.glove_management?.cleaning_status || "pending";
        const nextCleaning =
          cleaning !== undefined ? String(cleaning) : currentCleaning;

        // Rule: block advancing keys beyond "not_ready" unless cleaning is "done"
        if (
          keyExchange !== undefined &&
          ["awaiting", "handed_over", "ready"].includes(String(keyExchange)) &&
          String(nextCleaning) !== "done"
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Keys exchange cannot be set/advanced until cleaning status is 'done'.",
          });
        }

        // Set all fields (create subdoc if missing)
        property.set("glove_management.property_id", property._id); // <-- attach property id
        if (cleaning !== undefined)
          property.set(
            "glove_management.cleaning_status",
            String(nextCleaning)
          );
        if (keyExchange !== undefined)
          property.set(
            "glove_management.key_exchange_status",
            String(keyExchange)
          );
        if (cleaning_notes !== undefined)
          property.set(
            "glove_management.cleaning_notes",
            String(cleaning_notes)
          );
        if (keys_notes !== undefined)
          property.set("glove_management.keys_notes", String(keys_notes));

        property.set(
          "glove_management.updated_by",
          req.user?.id || req.user?._id || null
        );
        property.set("glove_management.updated_at", new Date());
      }
    }

    await property.save();
    const fresh = await Property.findById(property._id).lean();

    return res.status(200).json({
      success: true,
      message: "Property updated successfully",
      data: fresh,
    });
  } catch (err) {
    console.error("editProperty error:", err);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: err?.message || String(err),
    });
  }
};

const get_property_draft = async (req, res) => {
  try {
    const { id } = req.params;
    const host_id = req.user?.id || req.body?.host_id;

    const result = await property_service.get_property_draft(id, host_id);

    return res.status(result.statusCode).json({
      success: result.success,
      message: result.message,
      data: result.data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch property draft",
      error: error.message,
    });
  }
};

const get_user_drafts = async (req, res) => {
  try {
    const host_id = req.user.id;
    const limit = parseInt(req.query.limit) || 10;
    const skip = parseInt(req.query.skip) || 0;

    const { drafts, total } = await property_service.get_user_drafts(
      host_id,
      limit,
      skip
    );

    return res.status(200).json({
      success: true,
      message: "User drafts retrieved successfully",
      data: {
        drafts,
        total,
        limit,
        skip,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch user drafts",
      error: error.message,
    });
  }
};

const delete_draft = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array(),
    });
  }

  try {
    const { id } = req.params;
    const host_id = req.user.id;

    const result = await property_service.delete_draft(id, host_id);

    return res.status(result.statusCode).json({
      success: result.success,
      message: result.message,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to delete draft",
      error: error.message,
    });
  }
};

const submit_property = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array(),
    });
  }

  try {
    const { id } = req.params;
    const host_id = req.user.id;

    const result = await property_service.submit_property_for_approval(
      id,
      host_id
    );

    return res.status(result.statusCode).json({
      success: result.success,
      message: result.message,
      data: result.data,
      missing_fields: result.missing_fields,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to submit property",
      error: error.message,
    });
  }
};

// controllers/property.controller.js
export const get_all_properties = async (req, res) => {
  try {
    // pagination
    const limit = Math.max(parseInt(req.query.limit, 10) || 10, 1);
    const skip = Math.max(parseInt(req.query.skip, 10) || 0, 0);

    // sort mapping
    const rawSortField = (req.query.sortField || "createdAt").toString();
    const rawSortOrder = (req.query.sortOrder || "desc")
      .toString()
      .toLowerCase();
    const sortOrder = rawSortOrder === "asc" ? 1 : -1;

    const sortFieldMap = {
      createdAt: "createdAt",
      title: "title",
      "host_id.fullname": "host_name",
      management_plan: "management_plan",
      status: "status",
      "pricing.base_price": "pricing.base_price",
    };
    const sortField = sortFieldMap[rawSortField] || "createdAt";
    const sortStage = { [sortField]: sortOrder, _id: 1 }; // tie-breaker

    // filters
    const baseMatch = { is_deleted: false };

    if (req.query.status) {
      const uiStatus = String(req.query.status).toLowerCase();
      if (uiStatus === "active") baseMatch.status = "published";
      else if (uiStatus === "inactive") baseMatch.status = "draft";
      else if (uiStatus === "draft" || uiStatus === "published")
        baseMatch.status = uiStatus;
    }

    if (req.query.serviceType) {
      const st = String(req.query.serviceType).toLowerCase();
      if (st.includes("host")) baseMatch.management_plan = "Host";
      else if (st.includes("partner"))
        baseMatch.management_plan = "Local Partner";
      else if (st.includes("rashtask")) baseMatch.management_plan = "Raahtak";
    }

    const search = req.query.search ? String(req.query.search).trim() : "";
    const searchRegex = search ? new RegExp(search, "i") : null;

    // pipeline
    const prePipeline = [
      { $match: baseMatch },
      {
        $lookup: {
          from: "users",
          localField: "host_id",
          foreignField: "_id",
          as: "host",
        },
      },
      {
        $addFields: {
          host_name: {
            $ifNull: [{ $arrayElemAt: ["$host.fullname", 0] }, ""],
          },
        },


      },
      {
        $lookup: {
          from: "users",
          localField: "assigned_partner",
          foreignField: "_id",
          as: "assignedPartnerUser",
        },
      },
      {
        $addFields: {
          assigned_partner_name: {
            $ifNull: [{ $arrayElemAt: ["$assignedPartnerUser.fullname", 0] }, ""],
          },
        },
      },

    ];

    if (searchRegex) {
      prePipeline.push({
        $match: {
          $or: [{ title: searchRegex }, { host_name: searchRegex }],
        },
      });
    }

    const pipeline = [
      ...prePipeline,
      {
        $facet: {
          data: [
            { $sort: sortStage },
            { $skip: skip },
            { $limit: limit },

            { $project: { host: 0, assignedPartnerUser: 0 } },
          ],
          totalCount: [{ $count: "count" }],
        },
      },
    ];

    const result = await Property.aggregate(pipeline);
    const properties = result?.[0]?.data ?? [];

    const total = result?.[0]?.totalCount?.[0]?.count ?? 0;

    return res.status(200).json({
      success: true,
      data: {
        properties,
        total,
      },
    });
  } catch (error) {
    console.error("get_all_properties error:", error);
    return res
      .status(500)
      .json({ success: false, message: error.message || "Server error" });
  }
};
// export const get_all_properties = async (req, res) => {
//   try {
//     const limit = Math.max(parseInt(req.query.limit, 10) || 10, 1);
//     const skip = Math.max(parseInt(req.query.skip, 10) || 0, 0);
//     const status = req.query.status || null;          // "Active" | "Pending" | "Inactive" or null
//     const search = req.query.search || null;          // string or null
//     const sortField = req.query.sortField || 'createdAt';
//     const sortOrder = req.query.sortOrder || 'desc';  // "asc" | "desc"
//     const serviceType = req.query.serviceType || null;

//     const { properties, total } = await property_service.get_all_properties(
//       limit, skip, status, search, sortField, sortOrder, serviceType
//     );

//     return res.status(200).json({
//       success: true,
//       data: { properties, total, limit, skip }
//     });
//   } catch (error) {
//     return res.status(500).json({
//       success: false,
//       message: 'Failed to fetch properties',
//       error: error.message
//     });
//   }
// };

const get_pending_properties = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const skip = parseInt(req.query.skip) || 0;

    const { properties, total } = await property_service.get_pending_properties(
      limit,
      skip
    );

    return res.status(200).json({
      success: true,
      data: {
        properties,
        total,
        limit,
        skip,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch pending properties",
      error: error.message,
    });
  }
};

const approve_reject_property = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array(),
    });
  }

  try {
    const id = req.params.id;
    const { status, rejection_reason } = req.body;
    const admin_id = req.admin._id;

    const result = await property_service.approve_reject_property(
      id,
      status,
      rejection_reason,
      admin_id
    );

    return res.status(result.statusCode).json({
      success: result.success,
      message: result.message,
      data: result.data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to update property status",
      error: error.message,
    });
  }
};

const get_properties_by_host = async (req, res) => {
  const host_id = req.user._id;
  const result = await property_service.get_properties_by_host(host_id);
  if (result.success) {
    return res.status(200).json({ success: true, properties: result.data });
  } else {
    return res
      .status(result.statusCode)
      .json({ success: false, message: result.message, error: result.error });
  }
};

const get_properties_by_local_partner = async (req, res) => {
  const partner_id = req.user._id;
  const result = await property_service.get_properties_by_local_partner(
    partner_id
  );
  if (result.success) {
    return res.status(200).json({ success: true, properties: result.data });
  } else {
    return res
      .status(result.statusCode)
      .json({ success: false, message: result.message, error: result.error });
  }
};

const getApprovedProperties = async (req, res) => {
  // Validate request
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }

  try {
    // Extract query parameters
    const { limit = 10, page = 1, sort = "-createdAt" } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Call service
    const result = await property_service.fetchApprovedProperties({
      limit,
      skip,
      sort,
    });

    // Handle service response
    if (!result.success) {
      return res.status(result.statusCode || 500).json({
        success: false,
        message: result.message,
        error: result.error,
      });
    }

    // Successful response
    return res.status(200).json({
      success: true,
      message: "Approved properties fetched successfully",
      data: result.data,
      pagination: {
        total: result.data.total,
        page: parseInt(page),
        pages: Math.ceil(result.data.total / parseInt(limit)),
        limit: parseInt(limit),
      },
    });
  } catch (error) {
    console.error("Error in getApprovedProperties controller:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
const getPropertyDetails = async (req, res) => {
  try {
    const { id } = req.params;

    const property = await property_service.getPropertyDetails(id);
    console.log(property);

    res.json({
      success: true,
      data: property,
    });
  } catch (error) {
    console.error("Error in getPropertyDetails controller:", error);

    const statusCode =
      error instanceof NotFoundError
        ? 404
        : error instanceof ForbiddenError
          ? 403
          : 500;

    res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to fetch property details",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
};

// Add this function to your property.controller.js file

const searchProperties = async (req, res) => {
  // Validate request
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }

  try {
    // Extract and validate query parameters
    const {
      title = "",
      minPrice = 0,
      maxPrice = Number.MAX_SAFE_INTEGER,
      limit = 10,
      page = 1,
      sort = "-createdAt",
      // Location parameters
      latitude,
      longitude,
      radius = 5, // Default 5km radius
      northeastLat,
      northeastLng,
      southwestLat,
      southwestLng,
      address,
      checkIn = null,
      checkOut = null
    } = req.query;

    // Calculate skip for pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Validate price range
    const parsedMinPrice = parseFloat(minPrice) || 0;
    const parsedMaxPrice = parseFloat(maxPrice) || Number.MAX_SAFE_INTEGER;

    if (parsedMinPrice < 0) {
      return res.status(400).json({
        success: false,
        message: "Minimum price cannot be negative",
      });
    }

    if (parsedMaxPrice < parsedMinPrice) {
      return res.status(400).json({
        success: false,
        message: "Maximum price cannot be less than minimum price",
      });
    }

    // Validate pagination parameters
    const parsedLimit = parseInt(limit);
    const parsedPage = parseInt(page);

    if (parsedLimit <= 0 || parsedLimit > 100) {
      return res.status(400).json({
        success: false,
        message: "Limit must be between 1 and 100",
      });
    }

    if (parsedPage <= 0) {
      return res.status(400).json({
        success: false,
        message: "Page must be greater than 0",
      });
    }

    // Validate location parameters
    let locationFilter = null;

    // Point + radius search
    if (latitude && longitude) {
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);
      const rad = parseFloat(radius);

      if (
        isNaN(lat) ||
        isNaN(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid latitude or longitude values",
        });
      }

      if (isNaN(rad) || rad <= 0 || rad > 1000) {
        return res.status(400).json({
          success: false,
          message: "Radius must be between 0 and 1000 km",
        });
      }

      locationFilter = {
        type: "point",
        latitude: lat,
        longitude: lng,
        radius: rad,
      };
    }
    // Bounds search
    else if (northeastLat && northeastLng && southwestLat && southwestLng) {
      const neLat = parseFloat(northeastLat);
      const neLng = parseFloat(northeastLng);
      const swLat = parseFloat(southwestLat);
      const swLng = parseFloat(southwestLng);

      if (isNaN(neLat) || isNaN(neLng) || isNaN(swLat) || isNaN(swLng)) {
        return res.status(400).json({
          success: false,
          message: "Invalid bounds coordinates",
        });
      }

      locationFilter = {
        type: "bounds",
        northeast: { lat: neLat, lng: neLng },
        southwest: { lat: swLat, lng: swLng },
      };
    }
    // Address search
    else if (address && address.trim()) {
      locationFilter = {
        type: "address",
        address: address.trim(),
      };
    }

    // Call service
    const result = await property_service.searchProperties({
      title: title.trim(),
      minPrice: parsedMinPrice,
      maxPrice: parsedMaxPrice,
      limit: parsedLimit,
      skip,
      sort,
      locationFilter,
      checkIn,
      checkOut
    });

    // Handle service response
    if (!result.success) {
      return res.status(result.statusCode || 500).json({
        success: false,
        message: result.message,
        error: result.error,
      });
    }

    // Calculate pagination info
    const totalPages = Math.ceil(result.data.total / parsedLimit);
    const hasNextPage = parsedPage < totalPages;
    const hasPrevPage = parsedPage > 1;

    // Successful response
    return res.status(200).json({
      success: true,
      message: `Found ${result.data.total} properties matching your search criteria`,
      data: {
        properties: result.data.properties,
        searchCriteria: result.data.searchCriteria,
      },
      pagination: {
        total: result.data.total,
        totalPages,
        currentPage: parsedPage,
        limit: parsedLimit,
        hasNextPage,
        hasPrevPage,
        nextPage: hasNextPage ? parsedPage + 1 : null,
        prevPage: hasPrevPage ? parsedPage - 1 : null,
      },
    });
  } catch (error) {
    console.error("Error in searchProperties controller:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error during property search",
      error: error.message,
      context: {
        searchParams: {
          title: req.query.title || null,
          minPrice: req.query.minPrice || null,
          maxPrice: req.query.maxPrice || null,
          page: req.query.page || 1,
          limit: req.query.limit || 10,
          location: req.query.latitude
            ? {
              latitude: req.query.latitude,
              longitude: req.query.longitude,
              radius: req.query.radius,
            }
            : null,
        },
      },
    });
  }
};
const view_property = async (req, res) => {
  try {
    const { id } = req.params;

    // Get property details - no status restrictions in the query
    const property = await property_service.view_property_details(id);

    // Check if user is blocked (applies to all non-admin users)
    if (req.user && req.user.status === "block") {
      return res.status(403).json({
        success: false,
        message: "Your account is blocked. Please contact support.",
      });
    }

    // Return property details to any authenticated user or admin
    return res.status(200).json({
      success: true,
      data: property,
    });
  } catch (error) {
    console.error("Error in view_property controller:", error);

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID format",
      });
    }

    if (error.message === "Property not found") {
      return res.status(404).json({
        success: false,
        message: "Property not found",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to fetch property details",
      error: error.message,
    });
  }
};
const getLocalPartners = async (req, res) => {
  try {
    const localPartners = await property_service.getLocalPartners();

    res.status(200).json({
      success: true,
      count: localPartners.length,
      data: localPartners,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const getHostProperties = async (req, res) => {
  const host_id = req.user.id;

  try {
    const hostProperties = await property_service.getHostProperties(host_id);

    res.status(200).json({
      success: true,
      count: hostProperties.length,
      data: hostProperties,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
const deleteHostProperty = async (req, res) => {
  try {
    console.log("user and id", req.user.id, req.params);

    const hostId = req.user.id;
    const propertyId = req.params.id;
    console.log(hostId, propertyId);

    const property = await property_service.deleteHostProperty(
      propertyId,
      hostId
    );
    res.status(200).json({
      success: true,
      message: "Successfully deleted Property",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const getHostPendingProperties = async (req, res) => {
  try {
    const { hostId } = req.params;

    // Validation
    if (!hostId) {
      return res.status(400).json({
        success: false,
        message: "Host ID is required",
      });
    }

    // Validate if hostId is a valid ObjectId
    if (!mongoose.Types.ObjectId.isValid(hostId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Host ID format",
      });
    }

    // Call the service function
    const result = await getHostPendingPropertiesListedByLocalPartner(hostId);

    return res.status(200).json({
      success: true,
      message: "Host pending properties fetched successfully",
      data: {
        properties: result.properties,
        total: result.total,
      },
    });
  } catch (error) {
    console.error("Error in getHostPendingProperties controller:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

// Controller with pagination and filtering options
const getHostPendingPropertiesWithPagination = async (req, res) => {
  try {
    const hostId = req.user.email;
    const {
      page = 1,
      limit = 10,
      sortBy = "createdAt",
      sortOrder = "desc",
      status,
      propertyType,
    } = req.query;

    // Validation
    if (!hostId) {
      return res.status(400).json({
        success: false,
        message: "Host ID is required",
      });
    }



    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sort = { [sortBy]: sortOrder === "desc" ? -1 : 1 };

    // You could modify the service function to accept these parameters
    // For now, calling the basic service function
    const result =
      await property_service.getHostPendingPropertiesListedByLocalPartner(
        hostId
      );

    // Apply pagination in controller (ideally should be in service)
    const paginatedProperties = result.properties.slice(
      skip,
      skip + parseInt(limit)
    );

    return res.status(200).json({
      success: true,
      message: "Host pending properties fetched successfully",
      data: {
        properties: paginatedProperties,
        total: result.total,
        currentPage: parseInt(page),
        totalPages: Math.ceil(result.total / parseInt(limit)),
        hasNextPage: skip + parseInt(limit) < result.total,
        hasPrevPage: page > 1,
      },
    });
  } catch (error) {
    console.error(
      "Error in getHostPendingPropertiesWithPagination controller:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

const approveAndReject = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.email;
    const host_id = req.user._id || req.user.id;
    const { action } = req.body;
    // Validate ID
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Property ID is required",
      });
    }

    if (!action || !["approve", "reject"].includes(action.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: "Action must be either 'approve' or 'reject'",
      });
    }

    // Call service function
    const result = await property_service.approveLocalPartnerProperty(
      id,
      userId,
      action,
      host_id
    );

    return res.status(200).json(result);
  } catch (error) {
    console.error("Error approving property:", error);

    // Handle specific error cases
    if (error.message.includes("Property not found")) {
      return res.status(404).json({
        success: false,
        message: "Property not found",
      });
    }

    if (error.message.includes("Cast to ObjectId failed")) {
      return res.status(400).json({
        success: false,
        message: "Invalid property ID format",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};
const searchLocalPartnersController = async (req, res) => {
  try {
    const { query } = req.query;

    if (!query || query.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Search query is required'
      });
    }

    const localPartners = await property_service.searchLocalPartners(query.trim());

    res.status(200).json({
      success: true,
      message: 'Local partners retrieved successfully',
      data: localPartners,
      count: localPartners.length
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
};




const addBlockedDates = async (req, res) => {
  try {
    const { propertyId } = req.params;
    const blockedDatesData = req.body;

    const blockedDates = await property_service.addBlockedDates(propertyId, blockedDatesData);

    res.status(201).json({
      success: true,
      message: 'Blocked dates added successfully',
      data: blockedDates,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Remove blocked dates from a property
const removeBlockedDates = async (req, res) => {
  try {
    const { propertyId, blockedDateId } = req.params;

    const blockedDates = await property_service.removeBlockedDates(propertyId, blockedDateId);

    res.status(200).json({
      success: true,
      message: 'Blocked dates removed successfully',
      data: blockedDates,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// Get blocked dates for a property
const getBlockedDates = async (req, res) => {
  try {
    const { propertyId } = req.params;

    const blockedDates = await property_service.getBlockedDates(propertyId);

    res.status(200).json({
      success: true,
      count: blockedDates.length,
      data: blockedDates,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};
export default {
  editProperty,
  searchLocalPartnersController,
  approveAndReject,
  getLocalPartners,
  deleteHostProperty,
  getApprovedProperties,
  create_or_update_property,
  getHostProperties,
  get_property_draft,
  get_user_drafts,
  view_property,
  delete_draft,
  submit_property,
  get_all_properties,
  get_pending_properties,
  approve_reject_property,
  get_properties_by_host,
  get_properties_by_local_partner,
  getPropertyDetails,
  searchProperties,
  getHostPendingPropertiesWithPagination,
  addBlockedDates,
  removeBlockedDates,
  getBlockedDates
};
