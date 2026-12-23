'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import api from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useDialog } from '@/components/providers/DialogProvider';
import PageTransition from '@/components/common/PageTransition';
import { Skeleton } from '@/components/common/Skeleton';
import Pagination from '@/components/common/Pagination';
import {
  Edit2,
  Phone,
  Briefcase,
  Mail,
  Search,
  UserPlus,
  X,
  Users,
  Building2,
  ShieldCheck,
  Fingerprint,
  Lock,
  LayoutGrid,
  List,
  RefreshCw,
  Copy,
  Check,
  Save,
  PhoneCall,
  UserX,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  Dices,
} from 'lucide-react';

interface EmployeeData {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  department: string;
  email: string;
  phone?: string | null;
  isActive: boolean;
  user?: {
    id: string;
    email: string;
    role: string;
  } | null;
}

export default function EmployeesPage() {
  const { user: currentUser } = useAuth();
  const { language } = useLanguage();
  const toast = useToast();
  const dialog = useDialog();
  const isAdmin = currentUser?.role === 'ADMIN';

  const [employees, setEmployees] = useState<EmployeeData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [mounted, setMounted] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  // Deactivated staff are hidden by default; their borrowing history is
  // unaffected either way, it does not read this list.
  const [showInactive, setShowInactive] = useState(false);

  // Optional login account attached while creating. An Employee row on its own
  // is only a borrower record: the password lives on User, so without this the
  // person cannot sign in at all.
  const [createAccount, setCreateAccount] = useState(false);
  const [accountData, setAccountData] = useState({
    password: '',
    confirmPassword: '',
    role: 'STAFF',
  });

  // Modal Dialog State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeData | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Reset Password Modal State
  const [resetTarget, setResetTarget] = useState<EmployeeData | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    employeeCode: '',
    firstName: '',
    lastName: '',
    department: '',
    email: '',
    phone: '',
  });

  const fetchEmployees = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const res = await api.get(showInactive ? '/employees?includeInactive=true' : '/employees');
      setEmployees(res.data);
      if (isManualRefresh) {
        toast.success(
          language === 'th' ? 'รีเฟรชข้อมูลเรียบร้อย' : 'Data Refreshed',
          language === 'th' ? 'ซิงค์ข้อมูลรายชื่อพนักงานล่าสุดแล้ว' : 'Synchronized latest employee directory.'
        );
      }
    } catch (err) {
      console.error('Failed to fetch employees', err);
      toast.error(
        language === 'th' ? 'เกิดข้อผิดพลาดในการโหลดข้อมูล' : 'Error loading data',
        language === 'th' ? 'ไม่สามารถดึงข้อมูลพนักงานจากเซิร์ฟเวอร์ได้' : 'Failed to retrieve employees data.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setMounted(true);
    fetchEmployees();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showInactive]);

  // Intentionally do not close on Escape key so users never lose typed form data accidentally.

  const copyText = (text: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedCode(text);
    toast.success('Copied!', text);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // Compute Department List for Quick Filter Chips
  const departmentList = useMemo(() => {
    const counts: Record<string, number> = {};
    employees.forEach((e) => {
      if (e.department) {
        counts[e.department] = (counts[e.department] || 0) + 1;
      }
    });
    return [
      { name: 'ALL', count: employees.length },
      ...Object.entries(counts).map(([name, count]) => ({ name, count })),
    ];
  }, [employees]);

  // Compute KPI Stats
  const stats = useMemo(() => {
    const total = employees.length;
    const depts = new Set(employees.map((e) => e.department)).size;
    const withPhone = employees.filter((e) => Boolean(e.phone)).length;
    const withTifEmail = employees.filter((e) => e.email && e.email.includes('@tif.ac.th')).length;
    return { total, depts, withPhone, withTifEmail };
  }, [employees]);

  // Filtered employees list
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      if (selectedDeptFilter !== 'ALL' && emp.department !== selectedDeptFilter) {
        return false;
      }
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;
      return (
        emp.employeeCode.toLowerCase().includes(q) ||
        emp.firstName.toLowerCase().includes(q) ||
        emp.lastName.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        (emp.phone && emp.phone.includes(q))
      );
    });
  }, [employees, searchQuery, selectedDeptFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedDeptFilter, showInactive, pageSize]);

  const paginatedEmployees = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, currentPage, pageSize]);

  const hasActiveFilters = searchQuery !== '' || selectedDeptFilter !== 'ALL';

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedDeptFilter('ALL');
  };

  // Open modal for Create
  const handleOpenCreateModal = () => {
    setEditingEmployee(null);
    setFormData({
      employeeCode: '',
      firstName: '',
      lastName: '',
      department: '',
      email: '',
      phone: '',
    });
    setCreateAccount(false);
    setAccountData({ password: '', confirmPassword: '', role: 'STAFF' });
    setIsModalOpen(true);
  };

  // Open modal for Edit
  const handleOpenEditModal = (emp: EmployeeData) => {
    setEditingEmployee(emp);
    setCreateAccount(false);
    setAccountData({ password: '', confirmPassword: '', role: 'STAFF' });
    setFormData({
      employeeCode: emp.employeeCode,
      firstName: emp.firstName,
      lastName: emp.lastName,
      department: emp.department,
      email: emp.email,
      phone: emp.phone || '',
    });
    setIsModalOpen(true);
  };

  const handleOpenResetPassword = (emp: EmployeeData) => {
    setResetTarget(emp);
    setResetPassword('');
    setResetConfirmPassword('');
    setShowResetPassword(false);
  };

  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    const array = new Uint32Array(10);
    crypto.getRandomValues(array);
    const generated = Array.from(array, (n) => chars[n % chars.length]).join('');
    setResetPassword(generated);
    setResetConfirmPassword(generated);
    setShowResetPassword(true);
  };

  const handleCopyGeneratedPassword = async () => {
    if (!resetPassword) return;
    try {
      await navigator.clipboard.writeText(resetPassword);
      toast.success(
        language === 'th' ? 'คัดลอกรหัสผ่านแล้ว' : 'Password Copied',
        language === 'th' ? 'สามารถนำไปส่งให้พนักงานได้ทันที' : 'Ready to share with the employee.'
      );
    } catch {
      toast.error(language === 'th' ? 'คัดลอกไม่สำเร็จ' : 'Copy Failed');
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;

    if (resetPassword.length < 6) {
      toast.warning(
        language === 'th' ? 'รหัสผ่านสั้นเกินไป' : 'Password Too Short',
        language === 'th' ? 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' : 'New password must be at least 6 characters.'
      );
      return;
    }

    if (resetPassword !== resetConfirmPassword) {
      toast.warning(
        language === 'th' ? 'รหัสผ่านไม่ตรงกัน' : 'Passwords Do Not Match',
        language === 'th' ? 'กรุณากรอกช่องยืนยันรหัสผ่านให้ตรงกัน' : 'Confirmation does not match the new password.'
      );
      return;
    }

    setResettingPassword(true);
    try {
      await api.post(`/employees/${resetTarget.id}/reset-password`, {
        password: resetPassword,
      });
      toast.success(
        language === 'th' ? 'รีเซ็ตรหัสผ่านเรียบร้อย' : 'Password Reset',
        language === 'th'
          ? `ตั้งรหัสผ่านใหม่ให้ ${resetTarget.firstName} ${resetTarget.lastName} แล้ว`
          : `Password updated for ${resetTarget.firstName} ${resetTarget.lastName}.`
      );
      setResetTarget(null);
      setResetPassword('');
      setResetConfirmPassword('');
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        (language === 'th' ? 'ไม่สามารถรีเซ็ตรหัสผ่านได้' : 'Failed to reset password');
      toast.error(
        language === 'th' ? 'ดำเนินการไม่สำเร็จ' : 'Operation Failed',
        Array.isArray(msg) ? msg.join(', ') : msg
      );
    } finally {
      setResettingPassword(false);
    }
  };

  // Save (Create or Update)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // The confirmation field never reaches the server: it is a typing guard for
    // the admin, who is setting a password on someone else's behalf and has no
    // other way to catch a slip.
    if (!editingEmployee && createAccount) {
      if (accountData.password.length < 6) {
        toast.error(
          language === 'th' ? 'รหัสผ่านสั้นเกินไป' : 'Password Too Short',
          language === 'th'
            ? 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร'
            : 'Password must be at least 6 characters long'
        );
        return;
      }
      if (accountData.password !== accountData.confirmPassword) {
        toast.error(
          language === 'th' ? 'รหัสผ่านไม่ตรงกัน' : 'Passwords Do Not Match',
          language === 'th'
            ? 'กรุณากรอกช่องยืนยันรหัสผ่านให้ตรงกับรหัสผ่านที่ตั้งไว้'
            : 'The confirmation does not match the password entered'
        );
        return;
      }
    }

    setSubmitting(true);

    try {
      if (editingEmployee) {
        const res = await api.patch(`/employees/${editingEmployee.id}`, formData);
        toast.success(
          language === 'th' ? 'อัปเดตข้อมูลพนักงานเรียบร้อย' : 'Employee Details Updated',
          language === 'th'
            ? `แก้ไขข้อมูลคุณ ${res.data.firstName} ${res.data.lastName} เรียบร้อยแล้ว`
            : `Updated details for ${res.data.firstName} ${res.data.lastName}`
        );
      } else {
        const res = await api.post('/employees', {
          ...formData,
          account: createAccount
            ? { password: accountData.password, role: accountData.role }
            : undefined,
        });
        toast.success(
          language === 'th' ? 'ลงทะเบียนพนักงานใหม่เรียบร้อย' : 'New Employee Registered',
          res.data.accountCreated
            ? language === 'th'
              ? `ลงทะเบียน ${res.data.firstName} ${res.data.lastName} พร้อมบัญชีเข้าใช้งาน ${res.data.email} แล้ว`
              : `Registered ${res.data.firstName} ${res.data.lastName} with a login account for ${res.data.email}`
            : language === 'th'
            ? `ลงทะเบียน ${res.data.firstName} ${res.data.lastName} เข้าสู่ระบบแล้ว`
            : `Registered ${res.data.firstName} ${res.data.lastName} into system`
        );
      }
      setIsModalOpen(false);
      fetchEmployees();
    } catch (err: any) {
      const errorMsg =
        err.response?.data?.message ||
        (language === 'th' ? 'เกิดข้อผิดพลาดในการบันทึกข้อมูล' : 'Error saving employee data');
      toast.error(
        language === 'th' ? 'ดำเนินการไม่สำเร็จ' : 'Operation Failed',
        Array.isArray(errorMsg) ? errorMsg.join(', ') : errorMsg
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Deactivate. The employee record and their borrowing history are kept.
  const handleDeactivate = async (id: string, name: string) => {
    const confirmed = await dialog.confirm({
      title: language === 'th' ? 'ยืนยันปิดการใช้งานพนักงาน' : 'Deactivate Employee',
      message:
        language === 'th'
          ? `ยืนยันปิดการใช้งานพนักงาน: ${name}? ข้อมูลพนักงานและประวัติการยืม-คืนจะยังคงอยู่ในระบบ`
          : `Deactivate employee ${name}? Their record and borrowing history stay in the system.`,
      variant: 'warning',
    });
    if (!confirmed) return;

    try {
      const res = await api.delete(`/employees/${id}`);
      toast.success(
        language === 'th' ? 'ดำเนินการเรียบร้อยแล้ว' : 'Action Completed',
        res.data?.message ||
          (language === 'th'
            ? `ปิดการใช้งานพนักงาน ${name} เรียบร้อยแล้ว`
            : `Deactivated employee ${name}`)
      );
      fetchEmployees();
    } catch (err: any) {
      toast.error(
        language === 'th' ? 'ดำเนินการไม่สำเร็จ' : 'Action Failed',
        err.response?.data?.message ||
          (language === 'th' ? 'ไม่สามารถปิดการใช้งานพนักงานท่านนี้ได้' : 'Cannot deactivate this employee')
      );
    }
  };

  // Permanent delete. The server only lets this through for an employee with no
  // borrowing history, no asset in hand and no login account, so a record typed
  // in by mistake can go without punching a hole in the audit trail. Everyone
  // else is refused with a message pointing back at deactivation.
  const handleDelete = async (id: string, name: string) => {
    const confirmed = await dialog.confirm({
      title: language === 'th' ? 'ยืนยันลบข้อมูลพนักงานถาวร' : 'Permanently Delete Employee',
      message:
        language === 'th'
          ? `ยืนยันลบข้อมูลพนักงาน: ${name} ออกจากระบบอย่างถาวร?\n\nการลบนี้ย้อนกลับไม่ได้ และทำได้เฉพาะพนักงานที่ยังไม่มีประวัติการยืม-คืน ไม่ได้ถือครองสินทรัพย์ และไม่มีบัญชีผู้ใช้งานผูกอยู่`
          : `Permanently delete employee ${name}?\n\nThis cannot be undone, and is only allowed for an employee with no borrowing history, no asset in hand and no linked user account.`,
      variant: 'danger',
      confirmText: language === 'th' ? 'ลบถาวร' : 'Delete Permanently',
    });
    if (!confirmed) return;

    try {
      const res = await api.delete(`/employees/${id}?permanent=true`);
      toast.success(
        language === 'th' ? 'ลบข้อมูลเรียบร้อยแล้ว' : 'Employee Deleted',
        res.data?.message ||
          (language === 'th'
            ? `ลบข้อมูลพนักงาน ${name} ออกจากระบบแล้ว`
            : `Removed employee ${name} from the system`)
      );
      fetchEmployees();
    } catch (err: any) {
      toast.error(
        language === 'th' ? 'ลบข้อมูลไม่สำเร็จ' : 'Delete Failed',
        err.response?.data?.message ||
          (language === 'th' ? 'ไม่สามารถลบข้อมูลพนักงานท่านนี้ได้' : 'Cannot delete this employee')
      );
    }
  };

  return (
    <PageTransition className="space-y-6">
      {/* ===== HEADER TITLE & ACTIONS ===== */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-800 dark:text-slate-100 font-heading">
              {language === 'th' ? 'บริหารจัดการรายชื่อและบุคลากร' : 'Employee Directory'}
            </h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
              {filteredEmployees.length}
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1">
            Thai Inter Flying Co., Ltd. • {stats.depts}{' '}
            {language === 'th' ? 'แผนกงานในระบบ' : 'Departments Active'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => fetchEmployees(true)}
            disabled={refreshing}
            className="p-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition-all shadow-xs btn-press cursor-pointer disabled:opacity-50"
            title={language === 'th' ? 'รีเฟรชข้อมูล' : 'Refresh Data'}
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin text-sky-500' : ''} />
          </button>

          {isAdmin && (
            <button
              onClick={handleOpenCreateModal}
              className="flex items-center gap-2 bg-sky-500 hover:bg-sky-600 text-white px-4 py-2.5 rounded-xl font-semibold text-xs shadow-md shadow-sky-500/20 transition-all btn-press cursor-pointer font-heading"
            >
              <UserPlus size={16} />
              <span>{language === 'th' ? 'เพิ่มพนักงาน' : 'Add Staff'}</span>
            </button>
          )}
        </div>
      </div>

      {/* ===== SUMMARY METRIC CARDS ===== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Staff */}
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-2xl shadow-xs hover:shadow-md transition-all flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              {language === 'th' ? 'พนักงานทั้งหมด' : 'Total Staff'}
            </p>
            <p className="text-2xl font-extrabold text-slate-800 dark:text-slate-100 mt-1">
              {stats.total}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
            <Users size={20} />
          </div>
        </div>

        {/* Departments */}
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-2xl shadow-xs hover:shadow-md transition-all flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
              {language === 'th' ? 'แผนกงาน' : 'Departments'}
            </p>
            <p className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-1">
              {stats.depts}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <Building2 size={20} />
          </div>
        </div>

        {/* Corporate Email Users */}
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-2xl shadow-xs hover:shadow-md transition-all flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
              {language === 'th' ? 'อีเมลองค์กร TIF' : 'Corporate Email'}
            </p>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
              {stats.withTifEmail}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <ShieldCheck size={20} />
          </div>
        </div>

        {/* Direct Phone */}
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-2xl shadow-xs hover:shadow-md transition-all flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
              {language === 'th' ? 'มีเบอร์โทรติดต่อ' : 'Direct Contacts'}
            </p>
            <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
              {stats.withPhone}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <PhoneCall size={20} />
          </div>
        </div>
      </div>

      {/* ===== CONTROLS TOOLBAR ===== */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
        {/* Search Box */}
        <div className="flex-1 relative">
          <Search className="absolute inset-y-0 left-3.5 my-auto text-slate-400" size={18} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'th'
                ? 'ค้นหาด้วยรหัสพนักงาน, ชื่อ-นามสกุล, แผนก หรืออีเมล...'
                : 'Search by code, name, department, email...'
            }
            className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl pl-10 pr-10 py-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-3 my-auto text-slate-400 hover:text-slate-600 p-1"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Department Chips Filter */}
        <div className="flex flex-wrap items-center gap-2">
          {departmentList.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] max-w-full">
              {departmentList.map((dept) => (
                <button
                  key={dept.name}
                  onClick={() => setSelectedDeptFilter(dept.name)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    selectedDeptFilter === dept.name
                      ? 'bg-sky-500 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span>{dept.name === 'ALL' ? (language === 'th' ? 'ทั้งหมด' : 'All') : dept.name}</span>
                  <span
                    className={`px-1.5 py-0.2 text-[9px] font-mono rounded-md ${
                      selectedDeptFilter === dept.name
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-400'
                    }`}
                  >
                    {dept.count}
                  </span>
                </button>
              ))}
            </div>
          )}

          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-900/50 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
            >
              <X size={14} />
              <span>Reset</span>
            </button>
          )}

          <button
            onClick={() => setShowInactive((prev) => !prev)}
            className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border transition-colors cursor-pointer ${
              showInactive
                ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/50'
                : 'text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
            title={language === 'th' ? 'สลับการแสดงพนักงานที่ปิดใช้งาน' : 'Toggle deactivated employees'}
          >
            <UserX size={14} />
            <span>{language === 'th' ? 'แสดงผู้ที่ปิดใช้งาน' : 'Show deactivated'}</span>
          </button>

          <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block" />

          {/* View Mode Switcher */}
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg transition-all text-xs font-medium flex items-center gap-1 cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Table View"
            >
              <List size={16} />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-all text-xs font-medium flex items-center gap-1 cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Grid Cards View"
            >
              <LayoutGrid size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* ===== CONTENT DISPLAY ===== */}
      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden p-6 space-y-4 shadow-xs">
          {Array.from({ length: 5 }).map((_, idx) => (
            <Skeleton key={idx} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : filteredEmployees.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-16 text-center shadow-xs max-w-lg mx-auto">
          <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 text-slate-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Users size={32} />
          </div>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-1">
            {language === 'th' ? 'ไม่พบข้อมูลพนักงาน' : 'No Employees Found'}
          </h3>
          <p className="text-xs text-slate-400 dark:text-slate-500 mb-6">
            {hasActiveFilters
              ? 'No staff members match your search keywords or department filter. Try resetting your query.'
              : 'There are no employees registered in the system.'}
          </p>
          {hasActiveFilters ? (
            <button
              onClick={clearFilters}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-white shadow-md shadow-sky-500/20 transition-all cursor-pointer"
            >
              Reset Filters
            </button>
          ) : isAdmin ? (
            <button
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-white shadow-md shadow-sky-500/20 transition-all cursor-pointer"
            >
              <UserPlus size={16} />
              <span>{language === 'th' ? 'เพิ่มพนักงาน' : 'Add Employee'}</span>
            </button>
          ) : null}
        </div>
      ) : viewMode === 'table' ? (
        /* TABLE VIEW */
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3.5 px-5">{language === 'th' ? 'รหัสพนักงาน' : 'Code'}</th>
                  <th className="py-3.5 px-5">{language === 'th' ? 'ชื่อ - นามสกุล' : 'Full Name'}</th>
                  <th className="py-3.5 px-5">{language === 'th' ? 'แผนก / ฝ่าย' : 'Department'}</th>
                  <th className="py-3.5 px-5">{language === 'th' ? 'อีเมลองค์กร' : 'Corporate Email'}</th>
                  <th className="py-3.5 px-5">{language === 'th' ? 'เบอร์โทรศัพท์' : 'Direct Phone'}</th>
                  {isAdmin && <th className="py-3.5 px-5 text-right">{language === 'th' ? 'จัดการ' : 'Actions'}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {paginatedEmployees.map((emp) => {
                  const initials = `${emp.firstName.charAt(0)}${emp.lastName.charAt(0)}`.toUpperCase();
                  return (
                    <tr key={emp.id} className="table-row-hover transition-colors">
                      {/* Code */}
                      <td className="py-4 px-5">
                        <button
                          onClick={(e) => copyText(emp.employeeCode, e)}
                          className="font-mono font-bold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          title="Click to copy code"
                        >
                          <span>{emp.employeeCode}</span>
                          {copiedCode === emp.employeeCode ? (
                            <Check size={10} className="text-emerald-500" />
                          ) : (
                            <Copy size={10} className="opacity-40" />
                          )}
                        </button>
                      </td>

                      {/* Full Name */}
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold text-xs font-mono shrink-0 shadow-xs">
                            {initials}
                          </div>
                          <span className="font-bold text-slate-800 dark:text-slate-100">
                            {emp.firstName} {emp.lastName}
                          </span>
                          {!emp.isActive && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 px-2 py-0.5 rounded-md shrink-0">
                              {language === 'th' ? 'ปิดใช้งาน' : 'Deactivated'}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Department */}
                      <td className="py-4 px-5">
                        <span className="inline-flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-lg font-semibold text-[11px]">
                          <Briefcase size={12} className="text-sky-500" />
                          <span>{emp.department}</span>
                        </span>
                      </td>

                      {/* Corporate Email */}
                      <td className="py-4 px-5 font-medium">
                        <a
                          href={`mailto:${emp.email}`}
                          className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
                        >
                          <Mail size={13} className="text-slate-400" />
                          <span>{emp.email}</span>
                        </a>
                      </td>

                      {/* Direct Phone */}
                      <td className="py-4 px-5 font-mono">
                        {emp.phone ? (
                          <a
                            href={`tel:${emp.phone}`}
                            className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-amber-500 transition-colors"
                          >
                            <Phone size={13} className="text-amber-500" />
                            <span>{emp.phone}</span>
                          </a>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600 text-xs">-</span>
                        )}
                      </td>

                      {/* Admin Actions */}
                      {isAdmin && (
                        <td className="py-4 px-5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenResetPassword(emp)}
                              disabled={!emp.user}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 text-slate-500 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                              title={
                                emp.user
                                  ? language === 'th'
                                    ? 'รีเซ็ตรหัสผ่าน'
                                    : 'Reset Password'
                                  : language === 'th'
                                  ? 'พนักงานท่านนี้ยังไม่มีบัญชีเข้าใช้งานระบบ'
                                  : 'No linked login account'
                              }
                            >
                              <KeyRound size={14} />
                            </button>
                            <button
                              onClick={() => handleOpenEditModal(emp)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-sky-500 hover:text-sky-600 text-slate-500 transition-colors cursor-pointer"
                              title="Edit Employee"
                            >
                              <Edit2 size={14} />
                            </button>
                            {emp.isActive && (
                              <button
                                onClick={() => handleDeactivate(emp.id, `${emp.firstName} ${emp.lastName}`)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-500 hover:text-amber-600 text-slate-500 transition-colors cursor-pointer"
                                title={language === 'th' ? 'ปิดการใช้งานพนักงาน' : 'Deactivate employee'}
                              >
                                <UserX size={14} />
                              </button>
                            )}
                            <button
                              onClick={() => handleDelete(emp.id, `${emp.firstName} ${emp.lastName}`)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-red-500 hover:text-red-600 text-slate-500 transition-colors cursor-pointer"
                              title={language === 'th' ? 'ลบข้อมูลพนักงานถาวร' : 'Delete employee permanently'}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalItems={filteredEmployees.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[12, 24, 48]}
          />
        </div>
      ) : (
        /* GRID CARDS VIEW */
        <>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {paginatedEmployees.map((emp, idx) => {
            const initials = `${emp.firstName.charAt(0)}${emp.lastName.charAt(0)}`.toUpperCase();
            return (
              <div
                key={emp.id}
                className={`bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover-lift transition-all flex flex-col justify-between space-y-4 animate-fade-in-up stagger-${Math.min(
                  idx + 1,
                  12
                )}`}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono font-bold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 px-2.5 py-0.5 rounded-md border border-sky-100 dark:border-sky-900/50">
                      {emp.employeeCode}
                    </span>
                    {isAdmin && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenResetPassword(emp)}
                          disabled={!emp.user}
                          className="p-1 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 text-slate-400 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                          title={
                            emp.user
                              ? language === 'th'
                                ? 'รีเซ็ตรหัสผ่าน'
                                : 'Reset Password'
                              : language === 'th'
                              ? 'พนักงานท่านนี้ยังไม่มีบัญชีเข้าใช้งานระบบ'
                              : 'No linked login account'
                          }
                        >
                          <KeyRound size={13} />
                        </button>
                        <button
                          onClick={() => handleOpenEditModal(emp)}
                          className="p-1 border border-slate-200 dark:border-slate-700 hover:border-sky-500 hover:text-sky-600 text-slate-400 rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit2 size={13} />
                        </button>
                        {emp.isActive && (
                          <button
                            onClick={() => handleDeactivate(emp.id, `${emp.firstName} ${emp.lastName}`)}
                            className="p-1 border border-slate-200 dark:border-slate-700 hover:border-amber-500 hover:text-amber-600 text-slate-400 rounded-lg transition-colors cursor-pointer"
                            title={language === 'th' ? 'ปิดการใช้งานพนักงาน' : 'Deactivate employee'}
                          >
                            <UserX size={13} />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(emp.id, `${emp.firstName} ${emp.lastName}`)}
                          className="p-1 border border-slate-200 dark:border-slate-700 hover:border-red-500 hover:text-red-600 text-slate-400 rounded-lg transition-colors cursor-pointer"
                          title={language === 'th' ? 'ลบข้อมูลพนักงานถาวร' : 'Delete employee permanently'}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Profile Info */}
                  <div className="flex items-center gap-3 mt-3">
                    <div className="w-10 h-10 rounded-xl bg-sky-500 text-white flex items-center justify-center font-bold text-xs font-mono shrink-0 shadow-xs">
                      {initials}
                    </div>
                    <div className="overflow-hidden">
                      <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-snug truncate">
                        {emp.firstName} {emp.lastName}
                      </h4>
                      {!emp.isActive && (
                        <span className="inline-block mt-1 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 px-2 py-0.5 rounded-md">
                          {language === 'th' ? 'ปิดใช้งาน' : 'Deactivated'}
                        </span>
                      )}
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium mt-0.5 flex items-center gap-1 truncate">
                        <Briefcase size={11} className="text-sky-500 shrink-0" />
                        <span className="truncate">{emp.department}</span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Card Contact Links */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                  <a
                    href={`mailto:${emp.email}`}
                    className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-slate-600 dark:text-slate-300 hover:text-sky-600 transition-colors font-medium text-[11px] truncate"
                  >
                    <Mail size={13} className="text-slate-400 shrink-0" />
                    <span className="truncate">{emp.email}</span>
                  </a>

                  {emp.phone && (
                    <a
                      href={`tel:${emp.phone}`}
                      className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-600 dark:text-slate-300 hover:text-amber-500 transition-colors font-mono text-[11px]"
                    >
                      <Phone size={13} className="text-amber-500 shrink-0" />
                      <span>{emp.phone}</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <Pagination
            currentPage={currentPage}
            totalItems={filteredEmployees.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[12, 24, 48]}
          />
        </div>
        </>
      )}

      {/* REACT PORTAL MODAL DIALOG */}
      {isModalOpen &&
        mounted &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 text-left animate-fade-in"
          >
            <div
              className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col text-slate-800 dark:text-slate-100 animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-sky-500 text-white flex items-center justify-center shadow-lg shadow-sky-500/30 shrink-0 font-bold">
                    <UserPlus size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 font-heading">
                      {editingEmployee
                        ? language === 'th'
                          ? 'แก้ไขข้อมูลพนักงาน'
                          : 'Edit Employee Records'
                        : language === 'th'
                        ? 'ลงทะเบียนเพิ่มพนักงานใหม่'
                        : 'Add New Employee'}
                    </h3>
                    <p className="text-xs text-slate-400 font-medium mt-0.5">
                      {editingEmployee
                        ? `${editingEmployee.employeeCode} • ${editingEmployee.firstName} ${editingEmployee.lastName}`
                        : language === 'th'
                        ? 'กรอกข้อมูลพนักงานเพื่อบันทึกเข้าสู่ระบบ'
                        : 'Fill in details to register employee'}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIsModalOpen(false)}
                  className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                >
                  <X size={17} />
                </button>
              </div>

              {/* Form Body */}
              <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
                {/* Employee Code */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                    {language === 'th' ? 'รหัสพนักงาน *' : 'Employee Code *'}
                  </label>
                  <div className="relative">
                    <Fingerprint
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      required
                      value={formData.employeeCode}
                      onChange={(e) => setFormData({ ...formData, employeeCode: e.target.value })}
                      placeholder="690011"
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-sky-600 dark:text-sky-400 placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
                    />
                  </div>
                </div>

                {/* First Name & Last Name */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      {language === 'th' ? 'ชื่อจริง *' : 'First Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.firstName}
                      onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                      placeholder="นายวัชระ"
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      {language === 'th' ? 'นามสกุล (ชื่อเล่น) *' : 'Last Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.lastName}
                      onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                      placeholder="ผลชัย (เซฟ)"
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
                    />
                  </div>
                </div>

                {/* Department */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                    {language === 'th' ? 'แผนก / ฝ่ายงาน *' : 'Department *'}
                  </label>
                  <div className="relative">
                    <Briefcase
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      required
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      placeholder="เช่น IT Support Officer (BKK)"
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
                    />
                  </div>
                </div>

                {/* Email & Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      {language === 'th' ? 'อีเมลติดต่อ *' : 'Corporate Email *'}
                    </label>
                    <div className="relative">
                      <Mail
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="watchara.pho@tif.ac.th"
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      {language === 'th' ? 'เบอร์โทรศัพท์' : 'Direct Phone'}
                    </label>
                    <div className="relative">
                      <Phone
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="text"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="098-042-0324"
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* Login Account. Offered while creating only; an existing
                    employee account is managed from the users screen. */}
                {!editingEmployee && (
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3.5">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={createAccount}
                        onChange={(e) => setCreateAccount(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-sky-500 cursor-pointer shrink-0"
                      />
                      <span>
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                          {language === 'th'
                            ? 'สร้างบัญชีเข้าใช้งานระบบให้พนักงานท่านนี้'
                            : 'Create a login account for this employee'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium block mt-0.5 leading-relaxed">
                          {language === 'th'
                            ? 'ถ้าไม่เลือก จะบันทึกเป็นรายชื่อผู้ยืมเท่านั้น พนักงานจะยังเข้าสู่ระบบด้วยตนเองไม่ได้'
                            : 'Leave unchecked to register a borrower record only; they will not be able to sign in.'}
                        </span>
                      </span>
                    </label>

                    {createAccount && (
                      <div className="space-y-3.5 rounded-xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/40 p-3.5">
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                          {language === 'th' ? 'เข้าสู่ระบบด้วยอีเมล ' : 'Signs in with '}
                          <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                            {formData.email ||
                              (language === 'th' ? '(กรอกอีเมลด้านบน)' : '(fill in the email above)')}
                          </span>
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                              {language === 'th' ? 'รหัสผ่าน *' : 'Password *'}
                            </label>
                            <div className="relative">
                              <Lock
                                size={16}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                              />
                              <input
                                type="password"
                                required
                                minLength={6}
                                autoComplete="new-password"
                                value={accountData.password}
                                onChange={(e) =>
                                  setAccountData({ ...accountData, password: e.target.value })
                                }
                                placeholder={
                                  language === 'th' ? 'อย่างน้อย 6 ตัวอักษร' : 'At least 6 characters'
                                }
                                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
                              />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                              {language === 'th' ? 'ยืนยันรหัสผ่าน *' : 'Confirm Password *'}
                            </label>
                            <div className="relative">
                              <Lock
                                size={16}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                              />
                              <input
                                type="password"
                                required
                                minLength={6}
                                autoComplete="new-password"
                                value={accountData.confirmPassword}
                                onChange={(e) =>
                                  setAccountData({ ...accountData, confirmPassword: e.target.value })
                                }
                                placeholder={language === 'th' ? 'กรอกซ้ำอีกครั้ง' : 'Type it again'}
                                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                            {language === 'th' ? 'บทบาทในระบบ *' : 'System Role *'}
                          </label>
                          <div className="relative">
                            <ShieldCheck
                              size={16}
                              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                            />
                            <select
                              value={accountData.role}
                              onChange={(e) => setAccountData({ ...accountData, role: e.target.value })}
                              className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all cursor-pointer"
                            >
                              <option value="STAFF">
                                STAFF — {language === 'th' ? 'ยื่นคำขอยืม-คืนได้' : 'Submit borrow and return requests'}
                              </option>
                              <option value="APPROVER">
                                APPROVER — {language === 'th' ? 'อนุมัติคำขอยืม-คืนได้' : 'Approve borrow and return requests'}
                              </option>
                              <option value="VIEWER">
                                VIEWER — {language === 'th' ? 'ดูข้อมูลได้อย่างเดียว' : 'Read-only access'}
                              </option>
                              <option value="ADMIN">
                                ADMIN — {language === 'th' ? 'จัดการระบบได้ทั้งหมด' : 'Full system administration'}
                              </option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Footer Buttons */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-1 text-[10px] text-slate-400 font-medium">
                    <Lock size={12} className="text-sky-500 shrink-0" />
                    <span>Audit Logs</span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer border border-slate-200 dark:border-slate-700"
                    >
                      {language === 'th' ? 'ยกเลิก' : 'Cancel'}
                    </button>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2 bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold rounded-xl shadow-md shadow-sky-500/20 transition-all cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 font-heading"
                    >
                      {submitting ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Save size={15} />
                      )}
                      <span>
                        {submitting
                          ? language === 'th'
                            ? 'กำลังบันทึก...'
                            : 'Saving...'
                          : language === 'th'
                          ? 'บันทึกข้อมูล'
                          : 'Save Employee'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* RESET PASSWORD MODAL (no backdrop/Escape dismiss to prevent accidental loss) */}
      {resetTarget &&
        mounted &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 text-left animate-fade-in"
            role="dialog"
            aria-modal="true"
          >
            <div
              className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden text-slate-800 dark:text-slate-100 animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-500 text-white flex items-center justify-center shadow-lg shadow-indigo-500/30 shrink-0">
                    <KeyRound size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 font-heading">
                      {language === 'th' ? 'รีเซ็ตรหัสผ่านพนักงาน' : 'Reset Employee Password'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {resetTarget.firstName} {resetTarget.lastName} ({resetTarget.user?.email || resetTarget.email})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label={language === 'th' ? 'ปิด' : 'Close'}
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleResetPasswordSubmit} className="p-6 space-y-4 text-xs">
                {/* Quick generate toolbar */}
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60">
                  <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                    {language === 'th' ? 'ตั้งรหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)' : 'Set a new password (min 6 chars)'}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleGeneratePassword}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100/60 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      <Dices size={13} />
                      <span>{language === 'th' ? 'สุ่มรหัส' : 'Generate'}</span>
                    </button>
                    {resetPassword && (
                      <button
                        type="button"
                        onClick={handleCopyGeneratedPassword}
                        className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100/60 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        title={language === 'th' ? 'คัดลอกรหัสผ่าน' : 'Copy password'}
                      >
                        <Copy size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {/* New Password */}
                <div className="space-y-1.5">
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    {language === 'th' ? 'รหัสผ่านใหม่ *' : 'New Password *'}
                  </label>
                  <div className="relative">
                    <Lock size={15} className="absolute inset-y-0 left-3.5 my-auto text-slate-400" />
                    <input
                      type={showResetPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      placeholder={language === 'th' ? 'กรอกรหัสผ่านใหม่' : 'Enter new password'}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-10 py-2.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((v) => !v)}
                      className="absolute inset-y-0 right-3 my-auto text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                    >
                      {showResetPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                {/* Confirm New Password */}
                <div className="space-y-1.5">
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    {language === 'th' ? 'ยืนยันรหัสผ่านใหม่ *' : 'Confirm New Password *'}
                  </label>
                  <div className="relative">
                    <Lock size={15} className="absolute inset-y-0 left-3.5 my-auto text-slate-400" />
                    <input
                      type={showResetPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={resetConfirmPassword}
                      onChange={(e) => setResetConfirmPassword(e.target.value)}
                      placeholder={language === 'th' ? 'กรอกรหัสผ่านใหม่อีกครั้ง' : 'Re-enter new password'}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  {resetConfirmPassword && resetPassword !== resetConfirmPassword && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                      {language === 'th' ? 'รหัสผ่านไม่ตรงกัน' : 'Passwords do not match'}
                    </p>
                  )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                    <Lock size={11} className="text-indigo-500" />
                    Audit Logs
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setResetTarget(null)}
                      className="px-4 py-2 rounded-xl font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      {language === 'th' ? 'ยกเลิก' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={resettingPassword}
                      className="px-5 py-2 bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold rounded-xl shadow-md shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                    >
                      {resettingPassword ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <KeyRound size={14} />
                      )}
                      <span>
                        {resettingPassword
                          ? language === 'th'
                            ? 'กำลังบันทึก...'
                            : 'Updating...'
                          : language === 'th'
                          ? 'บันทึกรหัสผ่านใหม่'
                          : 'Reset Password'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </PageTransition>
  );
}
