import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser, unauthorized } from '@/lib/auth';
import { requireRoles } from '@/lib/roles';
import { rejectRequestSchema, formatZodError } from '@/lib/validations';
import { createAuditLog } from '@/lib/audit-log';
import { BorrowStatus, Role } from '@prisma/client';

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const user = await getAuthUser(request);
    if (!user) return unauthorized();
    const roleError = requireRoles(user, Role.ADMIN, Role.APPROVER);
    if (roleError) return roleError;

    const { id } = await params;
    const borrowRequest = await prisma.borrowRequest.findUnique({
      where: { id },
      include: { asset: true, borrower: true },
    });

    if (!borrowRequest) {
      return NextResponse.json({ message: 'ไม่พบคำขอยืมสินทรัพย์' }, { status: 404 });
    }

    if (borrowRequest.status !== BorrowStatus.EXTENSION_PENDING) {
      return NextResponse.json({
        message: 'คำขอนี้ไม่ได้อยู่ในสถานะรออนุมัติการยืมต่อ (สถานะปัจจุบัน: ' + borrowRequest.status + ')',
      }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const parsed = rejectRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(formatZodError(parsed.error), { status: 400 });
    }

    // Determine status to revert back to: OVERDUE if today is past expectedReturnDate, otherwise BORROWED
    const isPastDue = new Date() > new Date(borrowRequest.expectedReturnDate);
    const revertedStatus = isPastDue ? BorrowStatus.OVERDUE : BorrowStatus.BORROWED;

    const updatedRequest = await prisma.borrowRequest.update({
      where: { id },
      data: {
        status: revertedStatus,
        rejectedReason: parsed.data.rejectedReason,
        extendedReturnDate: null,
      },
      include: { asset: true, borrower: true },
    });

    await createAuditLog(
      user.sub,
      'REJECT_EXTEND_BORROW',
      'BorrowRequest',
      id,
      borrowRequest,
      updatedRequest
    );

    return NextResponse.json(updatedRequest);
  } catch (error: any) {
    console.error('Reject extend borrow error:', error);
    return NextResponse.json({ message: error.message || 'เกิดข้อผิดพลาดในการปฏิเสธการยืมต่อ' }, { status: 500 });
  }
}
