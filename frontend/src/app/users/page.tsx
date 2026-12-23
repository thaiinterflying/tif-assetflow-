'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import api from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useDialog } from '@/components/providers/DialogProvider';
import PageTransition from '@/components/common/PageTransition';
import { TableSkeleton } from '@/components/common/Skeleton';
import Pagination from '@/components/common/Pagination';
import {
  Trash2,
  Shield,
  User,
  UserPlus,
  Edit2,
  Search,
  X,
  Users,
  ShieldCheck,
  UserCheck,
  Eye,
  Save,
  Mail,
  Lock,
} from 'lucide-react';

type UserRole = 'ADMIN' | 'APPROVER' | 'STAFF' | 'VIEWER';

interface UserData {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  employeeId?: string | null;
  employee?: {
    id: string;
    employeeCode: string;
    department: string;
  } | null;
}

const ROLE_OPTIONS: UserRole[] = ['ADMIN', 'APPROVER', 'STAFF', 'VIEWER'];

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const { language } = useLanguage();
  const toast = useToast();
  const dialog = useDialog();

  const [users, setUsers] = useState<UserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [mounted, setMounted] = useState(false);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    role: 'STAFF' as UserRole,
    password: '',
  });

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/users');
      setUsers(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      toast.error(
        language === 'th' ? 'โหลดข้อมูลไม่สำเร็จ' : 'Failed to load users',
        language === 'th' ? 'ไม่สามารถดึงรายชื่อผู้ใช้งานได้' : 'Could not fetch user accounts.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMounted(true);
    fetchUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Intentionally do not close on Escape key so users never lose typed form data accidentally.

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, roleFilter, pageSize]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFormData({ name: '', email: '', role: 'STAFF', password: '' });
    setIsModalOpen(true);
  };

  const openEditModal = (u: UserData) => {
    setEditingUser(u);
    setFormData({ name: u.name, email: u.email, role: u.role, password: '' });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser && formData.password.length < 6) {
      toast.warning(
        language === 'th' ? 'รหัสผ่านสั้นเกินไป' : 'Password Too Short',
        language === 'th' ? 'กรุณากำหนดรหัสผ่านอย่างน้อย 6 ตัวอักษร' : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (editingUser && formData.password && formData.password.length < 6) {
      toast.warning(
        language === 'th' ? 'รหัสผ่านสั้นเกินไป' : 'Password Too Short',
        language === 'th' ? 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' : 'New password must be at least 6 characters.'
      );
      return;
    }

    setSubmitting(true);
    try {
      if (editingUser) {
        const payload: Record<string, string> = {
          name: formData.name.trim(),
          email: formData.email.trim(),
          role: formData.role,
        };
        if (formData.password) payload.password = formData.password;
        await api.patch(`/users/${editingUser.id}`, payload);
        toast.success(
          language === 'th' ? 'บันทึกข้อมูลแล้ว' : 'User Updated',
          language === 'th' ? `อัปเดตบัญชี ${formData.name} เรียบร้อยแล้ว` : `Updated account for ${formData.name}.`
        );
      } else {
        await api.post('/users', {
          name: formData.name.trim(),
          email: formData.email.trim(),
          role: formData.role,
          password: formData.password,
        });
        toast.success(
          language === 'th' ? 'สร้างผู้ใช้งานแล้ว' : 'User Created',
          language === 'th' ? `เพิ่มบัญชี ${formData.name} เรียบร้อยแล้ว` : `Created account for ${formData.name}.`
        );
      }
      setIsModalOpen(false);
      fetchUsers();
    } catch (err: any) {
      const msg = err.response?.data?.message || (language === 'th' ? 'เกิดข้อผิดพลาดในการบันทึกข้อมูล' : 'Failed to save user account');
      toast.error(language === 'th' ? 'ดำเนินการไม่สำเร็จ' : 'Operation Failed', Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (id === currentUser?.id) {
      toast.warning(
        language === 'th' ? 'ไม่สามารถลบได้' : 'Cannot Delete',
        language === 'th' ? 'คุณไม่สามารถลบบัญชีผู้ใช้งานของตนเองได้' : 'You cannot delete your own account.'
      );
      return;
    }
    const confirmed = await dialog.confirm({
      title: language === 'th' ? 'ยืนยันลบบัญชีผู้ใช้งาน' : 'Delete User Account',
      message:
        language === 'th'
          ? `คุณแน่ใจหรือไม่ที่จะลบบัญชีผู้ใช้งาน: ${name}? การดำเนินการนี้ไม่สามารถย้อนกลับได้`
          : `Are you sure you want to delete user: ${name}? This action cannot be undone.`,
      variant: 'danger',
      confirmText: language === 'th' ? 'ลบบัญชี' : 'Delete',
    });
    if (!confirmed) return;

    try {
      await api.delete(`/users/${id}`);
      toast.success(
        language === 'th' ? 'ลบผู้ใช้งานเรียบร้อย' : 'User Deleted',
        language === 'th' ? `ลบบัญชี ${name} ออกจากระบบแล้ว` : `Removed ${name} from the system.`
      );
      fetchUsers();
    } catch (err: any) {
      toast.error(
        language === 'th' ? 'การลบล้มเหลว' : 'Delete Failed',
        err.response?.data?.message || (language === 'th' ? 'ไม่สามารถลบผู้ใช้งานได้' : 'Could not delete user')
      );
    }
  };

  const stats = useMemo(() => {
    const total = users.length;
    const admins = users.filter((u) => u.role === 'ADMIN').length;
    const approvers = users.filter((u) => u.role === 'APPROVER').length;
    const others = total - admins - approvers;
    return { total, admins, approvers, others };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.employee?.employeeCode?.toLowerCase().includes(q) ||
        u.employee?.department?.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, roleFilter]);

  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, currentPage, pageSize]);

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'ADMIN':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/70">
            <Shield size={11} />
            ADMIN
          </span>
        );
      case 'APPROVER':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/70">
            <ShieldCheck size={11} />
            APPROVER
          </span>
        );
      case 'VIEWER':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <Eye size={11} />
            VIEWER
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
            <UserCheck size={11} />
            STAFF
          </span>
        );
    }
  };

  return (
    <PageTransition className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-800 dark:text-slate-100">
              {language === 'th' ? 'จัดการผู้ใช้งานระบบ' : 'System User Management'}
            </h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
              {filteredUsers.length}
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1">
            {language === 'th'
              ? 'ตั้งค่าสิทธิ์ กำหนดบทบาท และจัดการข้อมูลบัญชีผู้ใช้งานระบบ'
              : 'Configure permissions, assign roles, and manage system user accounts'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white px-4 py-2.5 rounded-xl font-semibold text-xs shadow-md shadow-sky-500/20 hover:shadow-lg transition-all active:scale-95 cursor-pointer shrink-0"
        >
          <UserPlus size={16} />
          <span>{language === 'th' ? 'เพิ่มผู้ใช้งาน' : 'Add User'}</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div
          onClick={() => setRoleFilter('ALL')}
          className={`bg-white dark:bg-slate-900 border p-4 rounded-2xl shadow-xs hover:shadow-md transition-all flex items-center justify-between cursor-pointer ${roleFilter === 'ALL' ? 'border-sky-300 dark:border-sky-700' : 'border-slate-100 dark:border-slate-800'
            }`}
        >
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              {language === 'th' ? 'ผู้ใช้ทั้งหมด' : 'Total Users'}
            </p>
            <p className="text-2xl font-extrabold text-slate-800 dark:text-slate-100 mt-1">{stats.total}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
            <Users size={20} />
          </div>
        </div>

        <div
          onClick={() => setRoleFilter(roleFilter === 'ADMIN' ? 'ALL' : 'ADMIN')}
          className={`bg-white dark:bg-slate-900 border p-4 rounded-2xl shadow-xs hover:shadow-md transition-all flex items-center justify-between cursor-pointer ${roleFilter === 'ADMIN' ? 'border-purple-400 dark:border-purple-600' : 'border-slate-100 dark:border-slate-800'
            }`}
        >
          <div>
            <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider">Admin</p>
            <p className="text-2xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">{stats.admins}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Shield size={20} />
          </div>
        </div>

        <div
          onClick={() => setRoleFilter(roleFilter === 'APPROVER' ? 'ALL' : 'APPROVER')}
          className={`bg-white dark:bg-slate-900 border p-4 rounded-2xl shadow-xs hover:shadow-md transition-all flex items-center justify-between cursor-pointer ${roleFilter === 'APPROVER' ? 'border-blue-400 dark:border-blue-600' : 'border-slate-100 dark:border-slate-800'
            }`}
        >
          <div>
            <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Approver</p>
            <p className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">{stats.approvers}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <ShieldCheck size={20} />
          </div>
        </div>

        <div
          onClick={() => setRoleFilter(roleFilter === 'STAFF' ? 'ALL' : 'STAFF')}
          className={`bg-white dark:bg-slate-900 border p-4 rounded-2xl shadow-xs hover:shadow-md transition-all flex items-center justify-between cursor-pointer ${roleFilter === 'STAFF' ? 'border-emerald-400 dark:border-emerald-600' : 'border-slate-100 dark:border-slate-800'
            }`}
        >
          <div>
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
              {language === 'th' ? 'Staff / Viewer' : 'Staff / Viewer'}
            </p>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{stats.others}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <UserCheck size={20} />
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search size={16} className="absolute inset-y-0 left-3.5 my-auto text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={language === 'th' ? 'ค้นหาชื่อ อีเมล รหัสพนักงาน หรือแผนก...' : 'Search name, email, employee code, or department...'}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-9 py-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-3 my-auto text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="ALL">{language === 'th' ? 'ทุกบทบาท' : 'All Roles'}</option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          {(searchQuery || roleFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setRoleFilter('ALL');
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-900/50 px-3 py-2 rounded-xl cursor-pointer transition-colors"
            >
              <X size={14} />
              <span>{language === 'th' ? 'ล้าง' : 'Reset'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : filteredUsers.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-12 text-center shadow-xs">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-3">
            <Users size={26} />
          </div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {language === 'th' ? 'ไม่พบข้อมูลผู้ใช้งาน' : 'No users found'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {language === 'th' ? 'ลองเปลี่ยนคำค้นหาหรือตัวกรองบทบาท' : 'Try adjusting your search query or role filter.'}
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                  <th className="px-6 py-4">{language === 'th' ? 'ผู้ใช้งาน' : 'User'}</th>
                  <th className="px-6 py-4">{language === 'th' ? 'อีเมล' : 'Email'}</th>
                  <th className="px-6 py-4">{language === 'th' ? 'รหัสพนักงาน' : 'Employee Code'}</th>
                  <th className="px-6 py-4">{language === 'th' ? 'แผนก / ฝ่าย' : 'Department'}</th>
                  <th className="px-6 py-4">{language === 'th' ? 'บทบาท (Role)' : 'Role'}</th>
                  <th className="px-6 py-4 text-right">{language === 'th' ? 'ดำเนินการ' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                {paginatedUsers.map((u) => (
                  <tr key={u.id} className="table-row-hover hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/60 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                          {u.role === 'ADMIN' ? <Shield size={14} /> : <User size={14} />}
                        </div>
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-800 dark:text-slate-100 block truncate">
                            {u.name}
                          </span>
                          {u.id === currentUser?.id && (
                            <span className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold">
                              {language === 'th' ? '(บัญชีของคุณ)' : '(You)'}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-600 dark:text-slate-300">{u.email}</td>
                    <td className="px-6 py-4 font-mono text-slate-500 dark:text-slate-400">{u.employee?.employeeCode || '-'}</td>
                    <td className="px-6 py-4">{u.employee?.department || '-'}</td>
                    <td className="px-6 py-4">{getRoleBadge(u.role)}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 hover:border-amber-300 dark:hover:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                          title={language === 'th' ? 'แก้ไขผู้ใช้ / เปลี่ยนบทบาท' : 'Edit User / Role'}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(u.id, u.name)}
                          disabled={u.id === currentUser?.id}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          title={language === 'th' ? 'ลบผู้ใช้' : 'Delete User'}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalItems={filteredUsers.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      {/* Create / Edit Modal */}
      {mounted && isModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
            role="dialog"
            aria-modal="true"
          >
            <div
              className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800/60 flex items-center justify-center">
                    {editingUser ? <Edit2 size={16} /> : <UserPlus size={16} />}
                  </div>
                  <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                    {editingUser
                      ? language === 'th' ? 'แก้ไขบัญชีผู้ใช้งาน' : 'Edit User Account'
                      : language === 'th' ? 'เพิ่มผู้ใช้งานใหม่' : 'Add New User'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <User size={13} className="text-slate-400" />
                    <span>{language === 'th' ? 'ชื่อที่แสดง *' : 'Display Name *'}</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                    placeholder={language === 'th' ? 'เช่น สมชาย ใจดี' : 'e.g. Somchai Jaidee'}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Mail size={13} className="text-slate-400" />
                    <span>{language === 'th' ? 'อีเมล *' : 'Email *'}</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                    placeholder="user@tif.ac.th"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Shield size={13} className="text-slate-400" />
                    <span>{language === 'th' ? 'บทบาท (Role) *' : 'Role *'}</span>
                  </label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData((p) => ({ ...p, role: e.target.value as UserRole }))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500 cursor-pointer"
                  >
                    <option value="ADMIN">ADMIN — {language === 'th' ? 'ผู้ดูแลระบบทั้งหมด' : 'Full access'}</option>
                    <option value="APPROVER">APPROVER — {language === 'th' ? 'ผู้อนุมัติการยืม-คืน' : 'Approve requests'}</option>
                    <option value="STAFF">STAFF — {language === 'th' ? 'พนักงานทั่วไป (ยืมได้)' : 'Borrow assets'}</option>
                    <option value="VIEWER">VIEWER — {language === 'th' ? 'ดูข้อมูลอย่างเดียว' : 'Read-only'}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Lock size={13} className="text-slate-400" />
                    <span>
                      {editingUser
                        ? language === 'th' ? 'รหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)' : 'New Password (optional)'
                        : language === 'th' ? 'รหัสผ่าน *' : 'Password *'}
                    </span>
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    minLength={editingUser ? undefined : 6}
                    value={formData.password}
                    onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
                    placeholder={language === 'th' ? 'อย่างน้อย 6 ตัวอักษร' : 'At least 6 characters'}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    {language === 'th' ? 'ยกเลิก' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold text-white bg-sky-500 hover:bg-sky-600 disabled:opacity-60 shadow-md shadow-sky-500/20 transition-all cursor-pointer"
                  >
                    <Save size={14} />
                    <span>
                      {submitting
                        ? language === 'th' ? 'กำลังบันทึก...' : 'Saving...'
                        : language === 'th' ? 'บันทึกข้อมูล' : 'Save'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </PageTransition>
  );
}
