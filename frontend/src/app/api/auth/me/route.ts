import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser, unauthorized, clearAuthCookie } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const optional = request.nextUrl.searchParams.get('optional') === '1';
    const authUser = await getAuthUser(request);
    if (!authUser) return optional ? NextResponse.json(null) : unauthorized();

    const user = await prisma.user.findUnique({
      where: { id: authUser.sub },
      include: { employee: true },
    });

    if (!user) {
      return clearAuthCookie(optional ? NextResponse.json(null) : unauthorized('ไม่พบข้อมูลผู้ใช้งาน'));
    }

    const { password, ...result } = user;
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Get me error:', error);
    return NextResponse.json({ message: error.message || 'เกิดข้อผิดพลาด' }, { status: 500 });
  }
}
