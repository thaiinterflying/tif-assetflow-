import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { prisma } from '@/lib/prisma';

const assetFolder = 'thai-inter-flying';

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
  folder: string = assetFolder,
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

type ImageRef = { cloudinaryPublicId: string | null; imageUrl: string | null };

// Only clean up after the new database state has committed. A cleanup failure
// must not make the client retry an already successful edit or retirement.
export async function cleanupAssetImage(previous: ImageRef, current: ImageRef) {
  const { cloudinaryPublicId: id, imageUrl } = previous;
  if (!id || !imageUrl || id === current.cloudinaryPublicId || imageUrl === current.imageUrl) return;
  if (!id.startsWith(assetFolder + '/') || !/^[\w-]+$/.test(id.slice(assetFolder.length + 1))) return;
  try {
    // The edit API accepts client-supplied IDs. Require evidence of a local upload.
    const upload = await prisma.auditLog.findFirst({
      where: { OR: [
        { action: 'UPLOAD_IMAGE', entityType: 'Upload', entityId: id,
          newData: { path: ['secure_url'], equals: imageUrl } },
        { action: 'UPLOAD_ASSET_IMAGE', entityType: 'Asset',
          AND: [
            { newData: { path: ['cloudinaryPublicId'], equals: id } },
            { newData: { path: ['imageUrl'], equals: imageUrl } },
          ] },
      ] },
      select: { id: true },
    });
    if (!upload) return;
    const where = { OR: [{ cloudinaryPublicId: id }, { imageUrl }] };
    const [asset, returned] = await Promise.all([
      prisma.asset.findFirst({ where, select: { id: true } }),
      prisma.assetReturn.findFirst({ where, select: { id: true } }),
    ]);
    if (asset || returned) return;
    ensureConfig();
    const response = await cloudinary.uploader.destroy(id, { invalidate: true });
    if (!['ok', 'not found'].includes(response.result)) throw new Error('Unexpected destroy result');
  } catch (error) {
    console.error('Asset image cleanup failed', id, error instanceof Error ? error.message : 'Cloudinary or database error');
  }
}
