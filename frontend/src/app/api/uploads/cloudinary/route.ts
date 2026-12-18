import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, unauthorized } from '@/lib/auth';
import { createAuditLog } from '@/lib/audit-log';
import { uploadImage } from '@/lib/cloudinary';

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUser(request);
    if (!user) return unauthorized();

    const formData = await request.formData().catch(() => null);
    const file = formData?.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ message: 'กรุณาเลือกไฟล์รูปภาพที่ต้องการอัปโหลด' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const result = await uploadImage(buffer).catch((error) => {
      console.error('Cloudinary upload failed:', error);
      return null;
    });
    if (!result) {
      return NextResponse.json({ message: 'บริการอัปโหลดรูปภาพขัดข้อง กรุณาลองใหม่อีกครั้ง' }, { status: 502 });
    }

    await createAuditLog(
      user.sub,
      'UPLOAD_IMAGE',
      'Upload',
      result.public_id,
      null,
      { secure_url: result.secure_url, public_id: result.public_id },
    );

    return NextResponse.json({
      url: result.secure_url,
      publicId: result.public_id,
    });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ message: 'เกิดข้อผิดพลาดในการอัปโหลดรูปภาพ' }, { status: 500 });
  }
}
