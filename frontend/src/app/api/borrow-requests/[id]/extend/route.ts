import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser, unauthorized } from '@/lib/auth';
import { requireRoles } from '@/lib/roles';
import { extendBorrowRequestSchema, formatZodError, borrowWindowError } from '@/lib/validations';
import { getSystemSettings } from '@/lib/settings';
import { daysBetween, todayInAppZone } from '@/lib/dates';
import { createAuditLog } from '@/lib/audit-log';
import { BorrowStatus, Role } from '@prisma/client';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const user = await getAuthUser(request);
    if (!user) return unauthorized();
    const roleError = requireRoles(user, Role.STAFF, Role.ADMIN, Role.APPROVER);
    if (roleError) return roleError;

    const { id } = await params;
    const borrowRequest = await prisma.borrowRequest.findUnique({
      where: { id },
      include: { asset: true, borrower: true },
    });

    if (!borrowRequest) {
      return NextResponse.json({ message: 'ไม่พบคำขอยืมสินทรัพย์ที่ระบุ' }, { status: 404 });
    }

    // Security check: STAFF and APPROVER can only request extension for their own borrowed items
    if ((user.role === Role.STAFF || user.role === Role.APPROVER) && borrowRequest.borrowerId !== user.employeeId) {
      return NextResponse.json({ message: 'คุณไม่มีสิทธิ์ขอยืมต่อแทนพนักงานท่านอื่น' }, { status: 403 });
    }

    if (
      borrowRequest.status !== BorrowStatus.BORROWED &&
      borrowRequest.status !== BorrowStatus.OVERDUE
    ) {
      return NextResponse.json({
        message: 'ไม่สามารถขอยืมต่อได้ เนื่องจากสินทรัพย์ไม่ได้อยู่ในสถานะถูกยืมอยู่ (สถานะปัจจุบัน: ' + borrowRequest.status + ')',
      }, { status: 400 });
    }

    const body = await request.json();
    const parsed = extendBorrowRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(formatZodError(parsed.error), { status: 400 });
    }

    const dto = parsed.data;

    // Check that new return date is in the future
    const today = new Date(todayInAppZone());
    if (dto.newExpectedReturnDate <= today) {
      return NextResponse.json({ message: 'วันกำหนดส่งคืนใหม่ต้องเป็นวันในอนาคต' }, { status: 400 });
    }

    if (dto.newExpectedReturnDate <= borrowRequest.expectedReturnDate) {
      return NextResponse.json({ message: 'วันกำหนดส่งคืนใหม่ต้องมากกว่าวันกำหนดส่งคืนเดิม' }, { status: 400 });
    }

    // Check system settings for maximum borrow days
    const settings = await getSystemSettings();
    const requestedExtensionDays = daysBetween(borrowRequest.borrowDate, dto.newExpectedReturnDate);
    const windowError = borrowWindowError(requestedExtensionDays, settings.maxBorrowDays * 2); // Allow extension up to policy limit
    if (windowError) {
      return NextResponse.json({ message: windowError }, { status: 400 });
    }

    const updatedRequest = await prisma.borrowRequest.update({
      where: { id },
      data: {
        status: BorrowStatus.EXTENSION_PENDING,
        extendedReturnDate: dto.newExpectedReturnDate,
        extensionReason: dto.extensionReason,
        conditionChecked: true,
        conditionNote: dto.conditionNote || null,
      },
      include: {
        asset: true,
        borrower: true,
      },
    });

    await createAuditLog(
      user.sub,
      'REQUEST_EXTEND_BORROW',
      'BorrowRequest',
      id,
      borrowRequest,
      updatedRequest
    );

    return NextResponse.json(updatedRequest);
  } catch (error: any) {
    console.error('Request extend borrow error:', error);
    return NextResponse.json({ message: error.message || 'เกิดข้อผิดพลาดในการส่งคำขอยืมต่อ' }, { status: 500 });
  }
}
