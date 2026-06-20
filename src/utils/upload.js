import multer from 'multer';
import { profile_image_storage, user_profile_image_storage, host_verification_storage } from './cloudinary.js';

// Upload middleware for admin profile images
export const upload_profile_image = multer({
  storage: profile_image_storage,
  fileFilter: (req, file, cb) => {
    const allowed_mimetypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
    ];
    if (allowed_mimetypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, PNG, GIF, and WEBP image files are allowed.'));
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

// Upload middleware for user profile images
export const upload_user_profile_image = multer({
  storage: user_profile_image_storage,
  fileFilter: (req, file, cb) => {
    const allowed_mimetypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
    ];
    if (allowed_mimetypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, PNG, GIF, and WEBP image files are allowed.'));
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
});

// Upload middleware for host verification documents (images and PDFs)
export const upload_host_verification_docs = multer({
  storage: host_verification_storage,
  fileFilter: (req, file, cb) => {
    const allowed_mimetypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/pdf',
    ];
    if (allowed_mimetypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, PNG, GIF, WEBP image files and PDFs are allowed.'));
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

// Enhanced upload middleware for property photos with replace/delete support
export const upload_property_photos = multer({
  storage: multer.memoryStorage(), // Store in memory so we can handle upload in service
  fileFilter: (req, file, cb) => {
    const allowed_mimetypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp',
    ];
    
    // Check if the field is one of the expected photo fields
    const allowed_fields = ['photos', 'replacement_photos', 'new_photos'];
    
    if (allowed_mimetypes.includes(file.mimetype)) {
      if (allowed_fields.includes(file.fieldname)) {
        cb(null, true);
      } else {
        cb(new Error(`Unexpected field: ${file.fieldname}. Allowed fields: ${allowed_fields.join(', ')}.`));
      }
    } else {
      cb(new Error('Only JPG, JPEG, PNG, GIF, and WEBP image files are allowed for property photos.'));
    }
  },
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit per file (larger for property photos)
    files: 20 // Maximum 20 files per upload (10 new + 10 replacements)
  },
});

// Alternative approach: Create a more flexible multer instance
export const upload_property_photos_flexible = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const allowed_mimetypes = [
      'image/jpeg',
      'image/jpg', 
      'image/png',
      'image/gif',
      'image/webp',
    ];
    
    if (allowed_mimetypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, PNG, GIF, and WEBP image files are allowed for property photos.'));
    }
  },
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit per file
    files: 20 // Maximum 20 files per upload
  },
});

// Specific middleware configurations for different use cases
export const property_photo_upload_fields = upload_property_photos_flexible.fields([
  { name: 'photos', maxCount: 10 },           // New photos
  { name: 'replacement_photos', maxCount: 10 }, // Replacement photos
  { name: 'new_photos', maxCount: 10 }         // Alternative name for new photos
]);

// Single array approach (if you want to handle all files the same way)
export const property_photo_upload_any = upload_property_photos_flexible.any();

// Specific named fields approach
export const property_photo_upload_mixed = upload_property_photos_flexible.fields([
  { name: 'photos', maxCount: 15 },
  { name: 'replacement_photos', maxCount: 15 }
]);

// Utility function to organize uploaded files by field name
export const organizeUploadedFiles = (req) => {
  const organizedFiles = {
    photos: [],
    replacement_photos: [],
    new_photos: []
  };

  if (req.files) {
    // Handle files organized by field name (from .fields())
    if (Array.isArray(req.files)) {
      // From .any() - organize by fieldname
      req.files.forEach(file => {
        if (organizedFiles.hasOwnProperty(file.fieldname)) {
          organizedFiles[file.fieldname].push(file);
        }
      });
    } else {
      // From .fields() - already organized
      Object.keys(req.files).forEach(fieldname => {
        if (organizedFiles.hasOwnProperty(fieldname)) {
          organizedFiles[fieldname] = req.files[fieldname];
        }
      });
    }
  }

  return organizedFiles;
};

// Middleware to organize files and attach to req for easy access
export const organizePropertyFiles = (req, res, next) => {
  req.organizedFiles = organizeUploadedFiles(req);
  next();
};