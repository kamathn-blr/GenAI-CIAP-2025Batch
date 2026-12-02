import { createClient } from "./client";

/**
 * Uploads an image file to the Supabase 'complaint-images' storage bucket.
 * Returns the public URL of the uploaded image.
 */
export async function uploadComplaintImage(
  file: File,
  folder: string = "evidence"
): Promise<{ url: string | null; error: string | null }> {
  try {
    const supabase = createClient();
    const fileExt = file.name.split(".").pop();
    const fileName = `${folder}/${Date.now()}_${Math.random()
      .toString(36)
      .substring(2, 9)}.${fileExt}`;

    const { data, error } = await supabase.storage
      .from("complaint-images")
      .upload(fileName, file, {
        cacheControl: "3600",
        upsert: false,
      });

    if (error) {
      return { url: null, error: error.message };
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("complaint-images").getPublicUrl(fileName);

    return { url: publicUrl, error: null };
  } catch (err: any) {
    return { url: null, error: err.message || "Failed to upload image." };
  }
}

