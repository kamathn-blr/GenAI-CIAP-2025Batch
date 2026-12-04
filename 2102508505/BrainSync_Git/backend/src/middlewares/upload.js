import multer from 'multer';

// Files are kept in memory only long enough to upload them to private Supabase Storage.
// Never write user uploads to Render's ephemeral filesystem.
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 }, // 25 MB
});
