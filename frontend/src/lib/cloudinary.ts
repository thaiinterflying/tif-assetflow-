import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';

let configured = false;

function ensureConfig() {
  if (configured) return;
  const defaults = cloudinary.config();
  const cloud_name = process.env.CLOUDINARY_CLOUD_NAME?.trim() || defaults.cloud_name;
  const api_key = process.env.CLOUDINARY_API_KEY?.trim() || defaults.api_key;
  const api_secret = process.env.CLOUDINARY_API_SECRET?.trim() || defaults.api_secret;
  if (!cloud_name || !api_key || !api_secret) {
    throw new Error('Cloudinary upload credentials are missing');
  }
  cloudinary.config({ cloud_name, api_key, api_secret });
  configured = true;
}

export async function uploadImage(
  fileBuffer: Buffer,
  folder: string = 'thai-inter-flying',
): Promise<UploadApiResponse> {
  ensureConfig();
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      // The stream uses a callback. Disable the SDK's internal promise so it
      // cannot also reject without a handler when Cloudinary returns an error.
      .upload_stream({ folder, disable_promises: true }, (error, result) => {
        if (error) return reject(error);
        if (!result?.secure_url || !result.public_id) {
          return reject(new Error('Cloudinary returned an incomplete upload result'));
        }
        resolve(result);
      })
      .on('error', reject)
      .end(fileBuffer);
  });
}
