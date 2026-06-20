import { v2 as cloudinary } from "cloudinary";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import dotenv from 'dotenv';

dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Storage for admin profile images
const profile_image_storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "admin_profiles",
    allowed_formats: ["jpg", "png", "jpeg", "gif", "webp"],
    resource_type: "image",
    transformation: [
      { width: 300, height: 300, crop: "fill", gravity: "face" },
      { quality: "auto" },
    ],
  },
});

// Storage for user profile images
const user_profile_image_storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "user_profiles",
    allowed_formats: ["jpg", "png", "jpeg", "gif", "webp"],
    resource_type: "image",
    transformation: [
      { width: 300, height: 300, crop: "fill", gravity: "face" },
      { quality: "auto" },
    ],
  },
});

// Storage for host verification documents (images and PDFs)
const host_verification_storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: "host_verification_docs",
    allowed_formats: ["jpg", "png", "jpeg", "gif", "webp", "pdf"],
    resource_type: "auto", // allows both images and PDFs
    transformation: [
      { quality: "auto" },
    ],
  },
});

// NEW: Storage for property photos
const property_photos_storage = new CloudinaryStorage({
  cloudinary,
  params: (req, file) => ({
    folder: `property_photos/${req.body.property_id || 'drafts'}`,
    allowed_formats: ["jpg", "png", "jpeg", "gif", "webp"],
    resource_type: "image",
    public_id: `${Date.now()}_${file.originalname.split('.')[0]}`,
    transformation: [
      { width: 1200, height: 800, crop: "limit", quality: "auto:good" },
      { fetch_format: "auto" }
    ],
  }),
});

// NEW: Generate thumbnail versions for property photos
const property_photos_with_thumbnails = new CloudinaryStorage({
  cloudinary,
  params: (req, file) => ({
    folder: `property_photos/${req.body.property_id || 'drafts'}`,
    allowed_formats: ["jpg", "png", "jpeg", "gif", "webp"],
    resource_type: "image",
    public_id: `${Date.now()}_${file.originalname.split('.')[0]}`,
    eager: [
      { width: 1200, height: 800, crop: "limit", quality: "auto:good" }, // Main image
      { width: 400, height: 300, crop: "fill", quality: "auto:good", transformation: "c_thumb" }, // Thumbnail
      { width: 800, height: 600, crop: "limit", quality: "auto:good" } // Medium size
    ],
    eager_async: false, // Generate transformations immediately
  }),
});

// Utility function to upload a file buffer to Cloudinary (for direct uploads)
async function uploadToCloudinary(file, folder = "uploads") {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: folder,
        resource_type: "auto", // auto-detects image/pdf
        quality: "auto",
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );
    stream.end(file.buffer);
  });
}

// NEW: Utility function to upload multiple property photos
async function uploadPropertyPhotos(files, property_id = null) {
  const folder = property_id ? `property_photos/${property_id}` : "property_photos/drafts";
  
  const uploadPromises = files.map((file, index) => {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: folder,
          public_id: `${Date.now()}_${index}_${file.originalname.split('.')[0]}`,
          resource_type: "image",
          transformation: [
            { width: 1200, height: 800, crop: "limit", quality: "auto:good" },
            { fetch_format: "auto" }
          ],
          eager: [
            { width: 400, height: 300, crop: "fill", quality: "auto:good" }, // Thumbnail
            { width: 800, height: 600, crop: "limit", quality: "auto:good" } // Medium
          ],
          eager_async: false,
        },
        (error, result) => {
          if (error) return reject(error);
          resolve({
            url: result.secure_url,
            public_id: result.public_id,
            thumbnail: result.eager[0]?.secure_url,
            medium: result.eager[1]?.secure_url,
            width: result.width,
            height: result.height,
            format: result.format,
            bytes: result.bytes
          });
        }
      );
      stream.end(file.buffer);
    });
  });

  try {
    const results = await Promise.all(uploadPromises);
    return results;
  } catch (error) {
    throw new Error(`Failed to upload property photos: ${error.message}`);
  }
}

// NEW: Utility function to delete property photos
async function deletePropertyPhotos(public_ids) {
  try {
    const deletePromises = public_ids.map(public_id => 
      cloudinary.uploader.destroy(public_id)
    );
    
    const results = await Promise.all(deletePromises);
    return results;
  } catch (error) {
    throw new Error(`Failed to delete property photos: ${error.message}`);
  }
}

// NEW: Utility function to reorganize photos when property moves from draft to final
async function movePhotosToPropertyFolder(draft_photos, property_id) {
  const movePromises = draft_photos.map(async (photo) => {
    try {
      // Extract public_id from URL or use stored public_id
      const public_id = photo.public_id || photo.url.split('/').pop().split('.')[0];
      
      // Move to property-specific folder
      const result = await cloudinary.uploader.rename(
        public_id,
        `property_photos/${property_id}/${public_id.split('/').pop()}`
      );
      
      return {
        ...photo,
        url: result.secure_url,
        public_id: result.public_id
      };
    } catch (error) {
      console.error(`Failed to move photo ${photo.url}:`, error);
      return photo; // Return original if move fails
    }
  });

  return Promise.all(movePromises);
}

export { 
  cloudinary, 
  profile_image_storage, 
  host_verification_storage,
  user_profile_image_storage, 
  property_photos_storage,
  property_photos_with_thumbnails,
  uploadToCloudinary,
  uploadPropertyPhotos,
  deletePropertyPhotos,
  movePhotosToPropertyFolder
};