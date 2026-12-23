import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser, unauthorized } from '@/lib/auth';
import { requireRoles } from '@/lib/roles';
import { resetEmployeePasswordSchema, formatZodError } from '@/lib/validations';
import { createAuditLog } from '@/lib/audit-log';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const authUser = await getAuthUser(request);
    if (!authUser) return unauthorized();
    const roleError = requireRoles(authUser, Role.ADMIN);
    if (roleError) return roleError;

    const { id } = await params;
    const body = await request.json();
    const parsed = resetEmployeePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(formatZodError(parsed.error), { status: 400 });
    }

    const employee = await prisma.employee.findUnique({
      where: { id },
      include: { user: { select: { id: true, email: true, role: true } } },
    });

    if (!employee) {
      return NextResponse.json({ message: 'ไม่พบข้อมูลพนักงานที่ระบุ' }, { status: 404 });
    }

    if (!employee.user) {
      return NextResponse.json(
        { message: 'พนักงานท่านนี้ยังไม่มีบัญชีผู้ใช้งานสำหรับเข้าสู่ระบบ' },
        { status: 400 },
      );
    }

    const hashedPassword = await bcrypt.hash(parsed.data.password, 10);

    await prisma.user.update({
      where: { id: employee.user.id },
      data: { password: hashedPassword },
    });

    // Never write plaintext passwords or hashes to the audit log.
    await createAuditLog(
      authUser.sub,
      'RESET_PASSWORD',
      'User',
      employee.user.id,
      { email: employee.user.email, employeeId: employee.id, employeeCode: employee.employeeCode },
      { email: employee.user.email, employeeId: employee.id, employeeCode: employee.employeeCode, passwordReset: true },
    );

    return NextResponse.json({
      success: true,
      message: 'รีเซ็ตรหัสผ่านเรียบร้อยแล้ว',
    });
  } catch (error: any) {
    console.error('Reset employee password error:', error);
    return NextResponse.json({ message: error.message || 'เกิดข้อผิดพลาด' }, { status: 500 });
  }
}
