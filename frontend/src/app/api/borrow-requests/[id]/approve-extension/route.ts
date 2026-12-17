import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser, unauthorized } from '@/lib/auth';
import { requireRoles } from '@/lib/roles';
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

    if (!borrowRequest.extendedReturnDate) {
      return NextResponse.json({ message: 'ไม่พบข้อมูลวันที่ขอยืมต่อ' }, { status: 400 });
    }

    const updatedRequest = await prisma.borrowRequest.update({
      where: { id },
      data: {
        status: BorrowStatus.BORROWED,
        expectedReturnDate: borrowRequest.extendedReturnDate,
        approvedById: user.sub,
        approvedAt: new Date(),
        rejectedReason: null,
      },
      include: { asset: true, borrower: true },
    });

    await createAuditLog(
      user.sub,
      'APPROVE_EXTEND_BORROW',
      'BorrowRequest',
      id,
      borrowRequest,
      updatedRequest
    );

    return NextResponse.json(updatedRequest);
  } catch (error: any) {
    console.error('Approve extend borrow error:', error);
    return NextResponse.json({ message: error.message || 'เกิดข้อผิดพลาดในการอนุมัติการยืมต่อ' }, { status: 500 });
  }
}
