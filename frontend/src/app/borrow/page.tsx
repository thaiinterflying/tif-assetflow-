'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import api from '@/lib/api';

import { 
  ClipboardList, 
  PlusCircle, 
  Check, 
  X, 
  AlertCircle, 
  FileText, 
  Ban, 
  Eye, 
  Undo2, 
  Calendar, 
  Clock, 
  Inbox, 
  Edit3, 
  CalendarRange,
  FileSpreadsheet,
  Loader2,
  Download,
  ShieldCheck,
  CheckSquare,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';
import { TableSkeleton } from '@/components/common/Skeleton';
import PageTransition from '@/components/common/PageTransition';
import AnimatedCounter from '@/components/common/AnimatedCounter';
import { useToast } from '@/components/providers/ToastProvider';
import { useDialog } from '@/components/providers/DialogProvider';

interface BorrowRequest {
  id: string;
  requestNo: string;
  borrowDate: string;
  expectedReturnDate: string;
  purpose: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'BORROWED' | 'RETURN_PENDING' | 'RETURNED' | 'OVERDUE' | 'CANCELLED' | 'EXTENSION_PENDING';
  rejectedReason?: string;
  extendedReturnDate?: string | null;
  extensionReason?: string | null;
  conditionChecked?: boolean;
  conditionNote?: string | null;
  createdAt: string;
  asset: {
    id: string;
    assetCode: string;
    name: string;
    category?: string | null;
    serialNumber?: string | null;
  };
  borrower: {
    employeeCode?: string | null;
    firstName: string;
    lastName: string;
    department: string;
    email?: string | null;
    phone?: string | null;
  };
  approvedBy?: {
    id: string;
    name: string;
    email: string;
  } | null;
  assetReturn?: {
    id: string;
    returnDate: string;
    condition: 'NORMAL' | 'DAMAGED' | 'LOST' | 'INCOMPLETE';
    conditionNote?: string | null;
    imageUrl?: string | null;
  } | null;
}

function BorrowContent() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const searchParams = useSearchParams();
  const toast = useToast();
  const dialog = useDialog();
  const [requests, setRequests] = useState<BorrowRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'pending' | 'history'>('pending');
  const [selectedReturn, setSelectedReturn] = useState<BorrowRequest | null>(null);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const filterParam = searchParams.get('filter');
    if (tabParam === 'pending' || tabParam === 'history') {
      setActiveTab(tabParam);
    }
    if (filterParam) {
      setStatusFilter(filterParam);
      if (filterParam === 'OVERDUE' || filterParam === 'RETURNED' || filterParam === 'BORROWED') {
        setActiveTab('history');
      }
    }
  }, [searchParams]);

  // Return date edit states
  const [customReturnDate, setCustomReturnDate] = useState<string>('');
  const [isEditingDate, setIsEditingDate] = useState(false);

  // Extend borrow modal states (กรณี 2: ยืมต่อ)
  const [selectedExtendItem, setSelectedExtendItem] = useState<BorrowRequest | null>(null);
  const [extensionDate, setExtensionDate] = useState<string>('');
  const [isConditionChecked, setIsConditionChecked] = useState<boolean>(false);
  const [conditionNote, setConditionNote] = useState<string>('');
  const [extensionReason, setExtensionReason] = useState<string>('');
  const [submittingExtension, setSubmittingExtension] = useState<boolean>(false);

  // Approver review modal states (สำหรับ Admin / Approver ตรวจสอบและอนุมัติการยืมต่อ)
  const [selectedExtensionReview, setSelectedExtensionReview] = useState<BorrowRequest | null>(null);
  const [reviewingExtension, setReviewingExtension] = useState<boolean>(false);

  const fetchRequests = async () => {
    try {
      const res = await api.get('/borrow-requests');
      const data: BorrowRequest[] = res.data || [];
      setRequests(data);

      // Smart default tab selection:
      // If URL does not have tab or filter, and pending is empty while requests exist,
      // default activeTab to 'history' so user sees their borrow records immediately.
      const tabParam = searchParams.get('tab');
      const filterParam = searchParams.get('filter');
      if (!tabParam && !filterParam) {
        const hasPending = data.some((r) => r.status === 'PENDING' || r.status === 'RETURN_PENDING' || r.status === 'EXTENSION_PENDING');
        if (!hasPending && data.length > 0) {
          setActiveTab('history');
        }
      }
    } catch (err) {
      console.error('Failed to fetch borrow requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  useEffect(() => {
    if (selectedReturn) {
      const dateVal = selectedReturn.assetReturn?.returnDate 
        ? new Date(selectedReturn.assetReturn.returnDate)
        : new Date();
      // Format to yyyy-MM-ddThh:mm local
      const formatted = new Date(dateVal.getTime() - dateVal.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setCustomReturnDate(formatted);
      setIsEditingDate(false);
    }
  }, [selectedReturn]);

  const handleApprove = async (id: string, requestNo: string) => {
    const confirmed = await dialog.confirm({
      message: t('confirmApproveBorrow', { requestNo }),
      variant: 'success',
    });
    if (!confirmed) return;
    try {
      await api.patch(`/borrow-requests/${id}/approve`);
      toast.success(t('approvedSuccess'), `${t('approvedBorrow')}${requestNo}`);
      fetchRequests();
    } catch (err: any) {
      toast.error(t('approveFailed'), err.response?.data?.message || t('cannotApprove'));
    }
  };

  const handleReject = async (id: string, requestNo: string) => {
    const reason = await dialog.prompt({
      title: language === 'th' ? 'ปฏิเสธคำขอยืม' : 'Reject Borrow Request',
      message: t('confirmReject') || t('promptRejectReason'),
      variant: 'danger',
      required: true,
    });
    if (reason === null) return;
    if (!reason.trim()) {
      toast.warning(t('reasonRequired'), t('reasonRequiredDesc'));
      return;
    }

    try {
      await api.patch(`/borrow-requests/${id}/reject`, { rejectedReason: reason });
      toast.success(t('rejectedSuccess'), `${t('rejectedRequest')}${requestNo}`);
      fetchRequests();
    } catch (err: any) {
      toast.error(t('operationFailed'), err.response?.data?.message || t('cannotReject'));
    }
  };

  const handleCancel = async (id: string, requestNo: string) => {
    const confirmed = await dialog.confirm({
      message: t('confirmCancel', { requestNo }),
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await api.patch(`/borrow-requests/${id}/cancel`);
      toast.success(t('cancelledSuccess'), `${t('cancelledRequest')}${requestNo}`);
      fetchRequests();
    } catch (err: any) {
      toast.error(language === 'th' ? 'การยกเลิกล้มเหลว' : 'Cancellation failed', err.response?.data?.message || t('cannotCancel'));
    }
  };

  const handleApproveReturnWithDate = async () => {
    if (!selectedReturn) return;
    const reqNo = selectedReturn.requestNo;
    const id = selectedReturn.id;
    const confirmed = await dialog.confirm({
      message: t('confirmApproveReturn', { requestNo: reqNo }),
      variant: 'success',
    });
    if (!confirmed) return;
    try {
      await api.patch(`/borrow-requests/${id}/approve-return`, {
        returnDate: new Date(customReturnDate).toISOString(),
      });
      toast.success(t('approvedReturn'), `${t('approvedReturnCode')}${reqNo}`);
      setSelectedReturn(null);
      fetchRequests();
    } catch (err: any) {
      toast.error(t('approveFailed'), err.response?.data?.message || t('cannotApproveReturn'));
    }
  };

  const handleSaveReturnDate = async () => {
    if (!selectedReturn) return;
    try {
      const res = await api.patch(`/borrow-requests/${selectedReturn.id}`, {
        returnDate: new Date(customReturnDate).toISOString(),
      });
      toast.success(t('editDateTimeSuccess'), t('editDateTimeDesc'));
      setIsEditingDate(false);
      
      // Update local state to reflect edit inside modal
      setSelectedReturn({
        ...selectedReturn,
        assetReturn: {
          ...selectedReturn.assetReturn!,
          returnDate: res.data.returnDate,
        }
      });
      fetchRequests();
    } catch (err: any) {
      toast.error(t('editFailed'), err.response?.data?.message || t('cannotEditDate'));
    }
  };

  const handleRejectReturn = async (id: string, requestNo: string) => {
    const confirmed = await dialog.confirm({
      message: t('confirmRejectReturn', { requestNo }),
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await api.patch(`/borrow-requests/${id}/reject-return`);
      toast.success(t('rejectReturnSuccess'), `${t('rejectReturnCode')}${requestNo}`);
      setSelectedReturn(null);
      fetchRequests();
    } catch (err: any) {
      toast.error(t('operationFailed'), err.response?.data?.message || t('cannotRejectReturn'));
    }
  };

  const openExtendModal = (item: BorrowRequest) => {
    setSelectedExtendItem(item);
    setIsConditionChecked(false);
    setConditionNote('');
    setExtensionReason('');
    
    // Safely calculate default new return date (7 days ahead)
    const now = new Date();
    const currDue = new Date(item.expectedReturnDate);
    const baseDate = !isNaN(currDue.getTime()) && currDue > now ? currDue : now;
    const targetDate = new Date(baseDate.getTime() + 7 * 24 * 60 * 60 * 1000);
    const yyyy = targetDate.getFullYear();
    const mm = String(targetDate.getMonth() + 1).padStart(2, '0');
    const dd = String(targetDate.getDate()).padStart(2, '0');
    setExtensionDate(`${yyyy}-${mm}-${dd}`);
  };

  const handleRequestExtend = async () => {
    if (!selectedExtendItem) return;
    if (!isConditionChecked) {
      toast.warning(
        language === 'th' ? 'กรุณาเช็คอุปกรณ์' : 'Condition Check Required',
        language === 'th' ? 'กรุณาติ๊กถูกยืนยันว่าได้ตรวจสอบอุปกรณ์แล้วและไม่มีปัญหา' : 'Please check the verification checkbox confirming the device has no issues.'
      );
      return;
    }
    if (!extensionDate) {
      toast.warning(
        language === 'th' ? 'ระบุวันส่งคืนใหม่' : 'Date Required',
        language === 'th' ? 'กรุณาระบุวันกำหนดส่งคืนใหม่' : 'Please specify a new expected return date.'
      );
      return;
    }
    if (!extensionReason.trim()) {
      toast.warning(
        language === 'th' ? 'ระบุเหตุผล' : 'Reason Required',
        language === 'th' ? 'กรุณาระบุเหตุผลความจำเป็นในการขอยืมต่อ' : 'Please specify a reason for extending the borrow period.'
      );
      return;
    }

    setSubmittingExtension(true);
    try {
      await api.post(`/borrow-requests/${selectedExtendItem.id}/extend`, {
        newExpectedReturnDate: new Date(extensionDate).toISOString(),
        conditionChecked: true,
        conditionNote: conditionNote.trim() || undefined,
        extensionReason: extensionReason.trim(),
      });
      toast.success(
        language === 'th' ? 'ส่งคำขอยืมต่อแล้ว' : 'Extension Submitted',
        t('extensionRequestedSuccess')
      );
      setSelectedExtendItem(null);
      fetchRequests();
    } catch (err: any) {
      toast.error(
        language === 'th' ? 'ขอยืมต่อไม่สำเร็จ' : 'Extension Failed',
        err.response?.data?.message || (language === 'th' ? 'เกิดข้อผิดพลาดในการส่งคำขอยืมต่อ' : 'Failed to submit borrow extension')
      );
    } finally {
      setSubmittingExtension(false);
    }
  };

  const handleApproveExtension = async (item: BorrowRequest) => {
    const confirmed = await dialog.confirm({
      message: t('confirmApproveExtension'),
      variant: 'success',
    });
    if (!confirmed) return;
    setReviewingExtension(true);
    try {
      await api.patch(`/borrow-requests/${item.id}/approve-extension`);
      toast.success(
        language === 'th' ? 'อนุมัติสำเร็จ' : 'Approved',
        t('extensionApprovedSuccess')
      );
      setSelectedExtensionReview(null);
      fetchRequests();
    } catch (err: any) {
      toast.error(
        language === 'th' ? 'เกิดข้อผิดพลาด' : 'Error',
        err.response?.data?.message || (language === 'th' ? 'ไม่สามารถอนุมัติการยืมต่อได้' : 'Failed to approve extension')
      );
    } finally {
      setReviewingExtension(false);
    }
  };

  const handleRejectExtension = async (item: BorrowRequest) => {
    const reason = await dialog.prompt({
      title: language === 'th' ? 'ปฏิเสธคำขอยืมต่อ' : 'Reject Extension Request',
      message: t('confirmRejectExtension'),
      variant: 'danger',
      required: true,
    });
    if (reason === null) return;
    if (!reason.trim()) {
      toast.warning(t('reasonRequired'), t('reasonRequiredDesc'));
      return;
    }

    setReviewingExtension(true);
    try {
      await api.patch(`/borrow-requests/${item.id}/reject-extension`, {
        rejectedReason: reason.trim(),
      });
      toast.success(
        language === 'th' ? 'ปฏิเสธสำเร็จ' : 'Rejected',
        t('extensionRejectedSuccess')
      );
      setSelectedExtensionReview(null);
      fetchRequests();
    } catch (err: any) {
      toast.error(
        language === 'th' ? 'เกิดข้อผิดพลาด' : 'Error',
        err.response?.data?.message || (language === 'th' ? 'ไม่สามารถปฏิเสธการยืมต่อได้' : 'Failed to reject extension')
      );
    } finally {
      setReviewingExtension(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-full bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border border-amber-200/60 dark:border-amber-900/50">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
            {t('PENDING')}
          </span>
        );
      case 'EXTENSION_PENDING':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-full bg-purple-50 dark:bg-purple-950/20 text-purple-600 dark:text-purple-400 border border-purple-200/60 dark:border-purple-900/50">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse"></span>
            {t('EXTENSION_PENDING')}
          </span>
        );
      case 'RETURN_PENDING':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-full bg-orange-50 dark:bg-orange-950/20 text-orange-600 dark:text-orange-400 border border-orange-200/60 dark:border-orange-900/50">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-ping"></span>
            {t('RETURN_PENDING')}
          </span>
        );
      case 'BORROWED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-full bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-900/50">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
            {t('BORROWED')}
          </span>
        );
      case 'RETURNED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-full bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-900/50">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            {t('RETURNED')}
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-full bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-900/50">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            {t('REJECTED')}
          </span>
        );
      case 'OVERDUE':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-full bg-red-50 dark:bg-red-950/30 text-red-500 dark:text-red-400 border border-red-200/60 dark:border-red-900/50 animate-pulse font-sans">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping"></span>
            {t('OVERDUE')}
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-full bg-slate-50 dark:bg-slate-800/30 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
            {t('CANCELLED')}
          </span>
        );
      default:
        return <span className="px-2.5 py-1 text-[10px] font-bold rounded-full bg-slate-100 text-slate-600">{status}</span>;
    }
  };

  const getConditionBadge = (cond: string) => {
    switch (cond) {
      case 'NORMAL':
        return <span className="px-2.5 py-1 text-[10px] bg-emerald-50 text-emerald-600 border border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900 rounded-lg font-bold">{t('conditionNormal')}</span>;
      case 'INCOMPLETE':
        return <span className="px-2.5 py-1 text-[10px] bg-amber-50 text-amber-600 border border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900 rounded-lg font-bold">{t('conditionIncomplete')}</span>;
      case 'DAMAGED':
        return <span className="px-2.5 py-1 text-[10px] bg-red-50 text-red-600 border border-red-200 dark:bg-red-950/25 dark:text-red-400 dark:border-red-900 rounded-lg font-bold">{t('conditionDamaged')}</span>;
      case 'LOST':
        return <span className="px-2.5 py-1 text-[10px] bg-red-950/20 text-red-500 border border-red-900 rounded-lg font-bold font-sans">{t('conditionLost')}</span>;
      default:
        return <span className="px-2.5 py-1 text-[10px] bg-slate-100 text-slate-600 border border-slate-200 rounded-lg font-bold">{cond}</span>;
    }
  };

  // Stats Card Counts
  const statsCounts = {
    total: requests.length,
    pending: requests.filter((r) => r.status === 'PENDING' || r.status === 'RETURN_PENDING' || r.status === 'EXTENSION_PENDING').length,
    borrowed: requests.filter((r) => r.status === 'BORROWED').length,
    overdue: requests.filter((r) => r.status === 'OVERDUE').length,
  };

  // Filter requests based on tab, role, search, and status dropdown
  const showTabs = user?.role === 'ADMIN' || user?.role === 'APPROVER';
  
  const handleFilterClick = (filterVal: string) => {
    setStatusFilter(filterVal);
    if (filterVal === 'PENDING' || filterVal === 'RETURN_PENDING' || filterVal === 'EXTENSION_PENDING') {
      setActiveTab('pending');
    } else if (['BORROWED', 'RETURNED', 'OVERDUE', 'REJECTED_CANCELLED'].includes(filterVal)) {
      setActiveTab('history');
    }
  };

  const filteredList = requests.filter((item) => {
    // 1. If user selected a specific status pill (not ALL), prioritize that filter
    if (statusFilter !== 'ALL') {
      if (statusFilter === 'REJECTED_CANCELLED') {
        if (item.status !== 'REJECTED' && item.status !== 'CANCELLED') return false;
      } else {
        if (item.status !== statusFilter) return false;
      }
    } else if (showTabs) {
      // When viewing 'ALL' statuses, partition by activeTab
      if (activeTab === 'pending') {
        if (item.status !== 'PENDING' && item.status !== 'RETURN_PENDING' && item.status !== 'EXTENSION_PENDING') return false;
      } else {
        if (item.status === 'PENDING' || item.status === 'RETURN_PENDING' || item.status === 'EXTENSION_PENDING') return false;
      }
    }

    // 2. Search Term filter with safe optional chaining
    const search = searchTerm.trim().toLowerCase();
    if (!search) return true;

    const matchesSearch =
      (item.requestNo || '').toLowerCase().includes(search) ||
      (item.asset?.name || '').toLowerCase().includes(search) ||
      (item.asset?.assetCode || '').toLowerCase().includes(search) ||
      (item.borrower?.firstName || '').toLowerCase().includes(search) ||
      (item.borrower?.lastName || '').toLowerCase().includes(search) ||
      (item.borrower?.department || '').toLowerCase().includes(search) ||
      (item.purpose || '').toLowerCase().includes(search);

    return matchesSearch;
  });

  const filterOptions = [
    { label: t('filterAll'), value: 'ALL', count: requests.length },
    { label: t('filterPending'), value: 'PENDING', count: requests.filter(r => r.status === 'PENDING').length },
    { label: t('filterExtensionPending'), value: 'EXTENSION_PENDING', count: requests.filter(r => r.status === 'EXTENSION_PENDING').length },
    { label: t('filterReturnPending'), value: 'RETURN_PENDING', count: requests.filter(r => r.status === 'RETURN_PENDING').length },
    { label: t('filterBorrowed'), value: 'BORROWED', count: requests.filter(r => r.status === 'BORROWED').length },
    { label: t('filterReturned'), value: 'RETURNED', count: requests.filter(r => r.status === 'RETURNED').length },
    { label: t('filterOverdue'), value: 'OVERDUE', count: requests.filter(r => r.status === 'OVERDUE').length },
    { label: t('filterRejectedCancelled'), value: 'REJECTED_CANCELLED', count: requests.filter(r => r.status === 'REJECTED' || r.status === 'CANCELLED').length }
  ];

  const [exporting, setExporting] = useState(false);

  const getStatusText = (status: string) => {
    switch (status) {
      case 'PENDING':
        return language === 'th' ? 'รออนุมัติ (Pending)' : 'Pending Review';
      case 'EXTENSION_PENDING':
        return language === 'th' ? 'รออนุมัติยืมต่อ (Pending Extension)' : 'Pending Extension';
      case 'APPROVED':
        return language === 'th' ? 'อนุมัติแล้ว (Approved)' : 'Approved';
      case 'BORROWED':
        return language === 'th' ? 'กำลังยืม (Borrowed)' : 'Borrowed';
      case 'RETURN_PENDING':
        return language === 'th' ? 'รอยืนยันการคืน (Return Pending)' : 'Return Pending';
      case 'RETURNED':
        return language === 'th' ? 'คืนแล้ว (Returned)' : 'Returned';
      case 'OVERDUE':
        return language === 'th' ? 'เกินกำหนดคืน (Overdue)' : 'Overdue';
      case 'REJECTED':
        return language === 'th' ? 'ปฏิเสธ (Rejected)' : 'Rejected';
      case 'CANCELLED':
        return language === 'th' ? 'ยกเลิก (Cancelled)' : 'Cancelled';
      default:
        return status;
    }
  };

  const getConditionText = (cond: string) => {
    switch (cond) {
      case 'NORMAL':
        return language === 'th' ? 'ปกติ (Normal)' : 'Normal';
      case 'INCOMPLETE':
        return language === 'th' ? 'อุปกรณ์ไม่ครบ (Incomplete)' : 'Incomplete';
      case 'DAMAGED':
        return language === 'th' ? 'ชำรุด (Damaged)' : 'Damaged';
      case 'LOST':
        return language === 'th' ? 'สูญหาย (Lost)' : 'Lost';
      default:
        return cond;
    }
  };

  const exportToExcel = async () => {
    const listToExport = filteredList.length > 0 ? filteredList : requests;
    if (listToExport.length === 0) {
      toast.error(
        language === 'th' ? 'ไม่พบข้อมูล' : 'No Data',
        language === 'th' ? 'ไม่มีรายการคำขอยืมสำหรับส่งออก Excel' : 'No borrow records to export'
      );
      return;
    }

    setExporting(true);
    try {
      const XLSX = await import('xlsx');

      const rows = listToExport.map((item, idx) => {
        const formatDate = (d?: string | null) => {
          if (!d) return '-';
          return new Date(d).toLocaleString(language === 'th' ? 'th-TH' : 'en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });
        };

        const formatShortDate = (d?: string | null) => {
          if (!d) return '-';
          return new Date(d).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          });
        };

        return {
          [language === 'th' ? 'ลำดับ' : 'No.']: idx + 1,
          [language === 'th' ? 'เลขที่คำขอยืม' : 'Request No.']: item.requestNo || '-',
          [language === 'th' ? 'วันที่ยื่นคำขอ' : 'Created Date']: formatDate(item.createdAt),
          [language === 'th' ? 'วันที่เริ่มยืม' : 'Borrow Date']: formatShortDate(item.borrowDate),
          [language === 'th' ? 'กำหนดส่งคืน' : 'Expected Return']: formatShortDate(item.expectedReturnDate),
          [language === 'th' ? 'รหัสครุภัณฑ์' : 'Asset Code']: item.asset?.assetCode || '-',
          [language === 'th' ? 'ชื่อครุภัณฑ์' : 'Asset Name']: item.asset?.name || '-',
          [language === 'th' ? 'หมวดหมู่' : 'Category']: item.asset?.category || '-',
          [language === 'th' ? 'Serial Number' : 'Serial Number']: item.asset?.serialNumber || '-',
          [language === 'th' ? 'ผู้ขอยืม' : 'Borrower']: `${item.borrower?.firstName || ''} ${item.borrower?.lastName || ''}`.trim() || '-',
          [language === 'th' ? 'รหัสพนักงาน' : 'Employee Code']: item.borrower?.employeeCode || '-',
          [language === 'th' ? 'แผนก' : 'Department']: item.borrower?.department || '-',
          [language === 'th' ? 'วัตถุประสงค์' : 'Purpose']: item.purpose || '-',
          [language === 'th' ? 'สถานะ' : 'Status']: getStatusText(item.status),
          [language === 'th' ? 'ผู้อนุมัติ' : 'Approved By']: item.approvedBy?.name || '-',
          [language === 'th' ? 'เหตุผลที่ปฏิเสธ' : 'Rejected Reason']: item.rejectedReason || '-',
          [language === 'th' ? 'วันที่คืนจริง' : 'Actual Return Date']: formatDate(item.assetReturn?.returnDate),
          [language === 'th' ? 'สภาพการคืน' : 'Return Condition']: item.assetReturn ? getConditionText(item.assetReturn.condition) : '-',
          [language === 'th' ? 'หมายเหตุสภาพการคืน' : 'Return Note']: item.assetReturn?.conditionNote || '-',
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(rows);

      // Auto-fit column widths
      worksheet['!cols'] = [
        { wch: 8 },  // ลำดับ
        { wch: 18 }, // เลขที่คำขอยืม
        { wch: 22 }, // วันที่ยื่นคำขอ
        { wch: 16 }, // วันที่เริ่มยืม
        { wch: 16 }, // กำหนดส่งคืน
        { wch: 16 }, // รหัสครุภัณฑ์
        { wch: 30 }, // ชื่อครุภัณฑ์
        { wch: 18 }, // หมวดหมู่
        { wch: 20 }, // Serial Number
        { wch: 24 }, // ผู้ขอยืม
        { wch: 15 }, // รหัสพนักงาน
        { wch: 26 }, // แผนก
        { wch: 35 }, // วัตถุประสงค์
        { wch: 22 }, // สถานะ
        { wch: 20 }, // ผู้อนุมัติ
        { wch: 28 }, // เหตุผลที่ปฏิเสธ
        { wch: 22 }, // วันที่คืนจริง
        { wch: 22 }, // สภาพการคืน
        { wch: 30 }, // หมายเหตุสภาพการคืน
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Borrow Requests');

      const dateStr = new Date().toISOString().slice(0, 10);
      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `TIF_Borrow_Requests_${dateStr}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(
        language === 'th' ? 'ดาวน์โหลดสำเร็จ' : 'Export Successful',
        language === 'th'
          ? `ส่งออกข้อมูลคำขอยืม ${listToExport.length} รายการเป็นไฟล์ Excel เรียบร้อยแล้ว`
          : `Exported ${listToExport.length} borrow records to Excel file successfully.`
      );
    } catch (err) {
      console.error('Export Excel failed:', err);
      toast.error(
        language === 'th' ? 'เกิดข้อผิดพลาด' : 'Export Error',
        language === 'th' ? 'ไม่สามารถส่งออกไฟล์ Excel ได้' : 'Failed to export Excel file'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <PageTransition className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Premium Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 md:p-8 text-white shadow-lg border border-slate-800 shadow-indigo-950/20 animate-fade-in">
        <div className="absolute inset-0 opacity-5 bg-[linear-gradient(to_right,#f0f0f0_1px,transparent_1px),linear-gradient(to_bottom,#f0f0f0_1px,transparent_1px)] bg-[size:4rem_4rem]"></div>
        <div className="relative flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="space-y-2">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">{t('borrowTitle')}</h1>
            <p className="text-slate-400 text-xs md:text-sm max-w-xl font-normal leading-relaxed">
              {t('borrowDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={exportToExcel}
              disabled={exporting || (filteredList.length === 0 && requests.length === 0)}
              className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3.5 rounded-2xl font-bold text-xs shadow-lg shadow-emerald-600/20 cursor-pointer transition-all hover:scale-[1.03] active:scale-95 duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              title={language === 'th' ? 'ดาวน์โหลดเป็นไฟล์ Excel (.xlsx)' : 'Download as Excel file (.xlsx)'}
            >
              {exporting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <FileSpreadsheet size={16} />
              )}
              <span>{language === 'th' ? 'ดาวน์โหลด Excel' : 'Download Excel'}</span>
            </button>

            {(user?.role === 'STAFF' || user?.role === 'ADMIN' || user?.role === 'APPROVER') && (
              <Link
                href="/borrow/new"
                className="flex items-center justify-center gap-2 bg-gradient-to-r from-sky-400 via-sky-500 to-indigo-500 hover:from-sky-500 hover:to-indigo-600 text-white px-6 py-3.5 rounded-2xl font-bold text-xs shadow-lg shadow-sky-500/20 cursor-pointer transition-all hover:scale-[1.03] active:scale-95 duration-200 hover:shadow-indigo-500/30"
              >
                <PlusCircle size={16} />
                <span>{t('requestBorrow')}</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Stats Cards Section */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Total */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex items-center justify-between card-hover relative overflow-hidden group animate-fade-in-up stagger-1">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-slate-100/40 dark:bg-slate-800/10 group-hover:scale-125 transition-transform duration-500 blur-xl"></div>
          <div className="relative space-y-1">
            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{t('totalRequests')}</p>
            <p className="text-2xl font-extrabold text-slate-800 dark:text-white mt-1">
              <AnimatedCounter value={statsCounts.total} /> <span className="text-xs font-normal text-slate-400">{t('items')}</span>
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-slate-50 dark:bg-slate-950/50 text-slate-500 flex items-center justify-center shrink-0 border border-slate-100 dark:border-slate-800 relative z-10 shadow-inner">
            <ClipboardList size={22} />
          </div>
        </div>

        {/* Card 2: Pending */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex items-center justify-between card-hover relative overflow-hidden group animate-fade-in-up stagger-2">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-amber-500/5 group-hover:scale-125 transition-transform duration-500 blur-xl"></div>
          <div className="relative space-y-1">
            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{t('pendingReview')}</p>
            <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
              <AnimatedCounter value={statsCounts.pending} /> <span className="text-xs font-normal text-slate-400">{t('items')}</span>
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/20 text-amber-500 flex items-center justify-center shrink-0 border border-amber-100 dark:border-amber-900/30 relative z-10 shadow-inner">
            <AlertCircle size={22} className={statsCounts.pending > 0 ? 'animate-pulse' : ''} />
          </div>
        </div>

        {/* Card 3: Borrowed */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex items-center justify-between card-hover relative overflow-hidden group animate-fade-in-up stagger-3">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-sky-500/5 group-hover:scale-125 transition-transform duration-500 blur-xl"></div>
          <div className="relative space-y-1">
            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{t('currentlyBorrowed')}</p>
            <p className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-1">
              <AnimatedCounter value={statsCounts.borrowed} /> <span className="text-xs font-normal text-slate-400">{t('items')}</span>
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950/20 text-sky-500 flex items-center justify-center shrink-0 border border-sky-100 dark:border-sky-900/30 relative z-10 shadow-inner">
            <FileText size={22} />
          </div>
        </div>

        {/* Card 4: Overdue */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800 shadow-sm flex items-center justify-between card-hover relative overflow-hidden group animate-fade-in-up stagger-4">
          <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-red-500/5 group-hover:scale-125 transition-transform duration-500 blur-xl"></div>
          <div className="relative space-y-1">
            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{t('overdueReturn')}</p>
            <p className="text-2xl font-extrabold text-red-500 dark:text-red-400 mt-1">
              <AnimatedCounter value={statsCounts.overdue} /> <span className="text-xs font-normal text-slate-400">{t('items')}</span>
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/20 text-red-500 flex items-center justify-center shrink-0 border border-red-100 dark:border-red-900/30 relative z-10 shadow-inner">
            <Ban size={22} className={statsCounts.overdue > 0 ? 'animate-bounce' : ''} />
          </div>
        </div>
      </div>

      {/* Tabs and Filters Section */}
      <div className="space-y-5">
        {/* Tabs for Admin/Approver */}
        {showTabs && (
          <div className="flex border-b border-slate-200 dark:border-slate-800 font-heading">
            <button
              onClick={() => {
                setActiveTab('pending');
                setStatusFilter('ALL');
              }}
              className={`px-6 py-4 text-xs font-bold border-b-[3px] transition-all duration-200 cursor-pointer ${
                activeTab === 'pending'
                  ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                  : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
              }`}
            >
              {t('pendingTab')} ({requests.filter(r => r.status === 'PENDING' || r.status === 'RETURN_PENDING').length})
            </button>
            <button
              onClick={() => {
                setActiveTab('history');
                setStatusFilter('ALL');
              }}
              className={`px-6 py-4 text-xs font-bold border-b-[3px] transition-all duration-200 cursor-pointer ${
                activeTab === 'history'
                  ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                  : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
              }`}
            >
              {t('historyTab')} ({requests.filter(r => r.status !== 'PENDING' && r.status !== 'RETURN_PENDING').length})
            </button>
          </div>
        )}

        {/* Search & Filter pills block */}
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
            {/* Filter pills */}
            <div className="flex flex-wrap gap-2 w-full md:w-auto overflow-x-auto no-scrollbar py-1">
              {filterOptions.map((opt) => {
                const isActive = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => handleFilterClick(opt.value)}
                    className={`px-4 py-2.5 rounded-2xl text-[11px] font-bold transition-all duration-200 cursor-pointer flex items-center gap-1.5 border whitespace-nowrap
                      ${isActive 
                        ? 'bg-sky-500 text-white border-sky-500 shadow-md shadow-sky-500/10' 
                        : 'bg-white hover:bg-slate-50 text-slate-500 border-slate-200/80 dark:bg-slate-900 dark:border-slate-800 dark:hover:bg-slate-800 dark:text-slate-400'
                      }`}
                  >
                    <span>{opt.label}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold
                      ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'}`}>
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search Bar & Quick Export */}
            <div className="flex items-center gap-2.5 w-full md:w-auto">
              <div className="relative w-full md:w-80 shrink-0">
                <input
                  type="text"
                  placeholder={t('searchBorrowPlaceholder')}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl pl-4 pr-10 py-3 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-sky-500 dark:focus:border-sky-500 transition-colors shadow-sm"
                />
                <div className="absolute top-3.5 right-3.5 text-slate-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
              </div>

              <button
                onClick={exportToExcel}
                disabled={exporting || (filteredList.length === 0 && requests.length === 0)}
                className="flex items-center gap-1.5 px-3.5 py-3 rounded-2xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800/60 transition-all cursor-pointer shadow-sm shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                title={language === 'th' ? 'ส่งออกข้อมูลที่กรองอยู่เป็น Excel' : 'Export filtered data to Excel'}
              >
                {exporting ? (
                  <Loader2 size={16} className="animate-spin text-emerald-600" />
                ) : (
                  <Download size={16} className="text-emerald-600 dark:text-emerald-400" />
                )}
                <span className="hidden sm:inline">.xlsx</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Requests List Block */}
      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : filteredList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-3xl p-16 text-center text-slate-400 shadow-sm flex flex-col items-center justify-center animate-fade-in max-w-lg mx-auto mt-6">
          <div className="w-16 h-16 rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 text-slate-400 flex items-center justify-center mb-4 shadow-inner">
            <Inbox size={32} className="text-slate-300 dark:text-slate-600" />
          </div>
          <h3 className="text-sm font-bold text-slate-755 dark:text-slate-300">{t('noBorrowFound')}</h3>
          <p className="text-[11px] text-slate-400 mt-1.5 max-w-xs leading-relaxed">
            {t('noBorrowDesc')}
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm animate-fade-in">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  <th className="px-6 py-4.5">{t('requestNo')}</th>
                  <th className="px-6 py-4.5">{t('borrowerDepartment')}</th>
                  <th className="px-6 py-4.5">{t('assetCode')}</th>
                  <th className="px-6 py-4.5">{t('borrowPeriod')}</th>
                  <th className="px-6 py-4.5">{t('purpose')}</th>
                  <th className="px-6 py-4.5">{t('status')}</th>
                  <th className="px-6 py-4.5 text-center">{t('manage')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredList.map((item) => {
                  const initials = (item.borrower?.firstName || '?').charAt(0).toUpperCase();
                  return (
                    <tr key={item.id} className="table-row-hover transition-all duration-150">
                      {/* Request No */}
                      <td className="px-6 py-4.5">
                        <span className="font-mono font-bold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40 border border-sky-100 dark:border-sky-900/50 px-2.5 py-1.5 rounded-xl text-[10px] shadow-sm">
                          {item.requestNo}
                        </span>
                      </td>

                      {/* Borrower user profile */}
                      <td className="px-6 py-4.5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-slate-700 to-indigo-900 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
                            {initials}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-white leading-tight">
                              {item.borrower?.firstName || ''} {item.borrower?.lastName || ''}
                            </p>
                            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 font-medium">
                              {item.borrower?.department || '-'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Asset Details */}
                      <td className="px-6 py-4.5">
                        <p className="font-bold text-slate-800 dark:text-white leading-tight line-clamp-1" title={item.asset?.name}>
                          {item.asset?.name || '-'}
                        </p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-1 font-medium">
                          {item.asset?.assetCode || '-'}
                        </p>
                      </td>

                      {/* Dates */}
                      <td className="px-6 py-4.5 text-slate-600 dark:text-slate-400 space-y-1 shrink-0">
                        <div className="flex items-center gap-1.5 text-[10px] font-medium">
                          <Calendar size={13} className="text-slate-400" />
                          <span>{t('borrowDate')} {new Date(item.borrowDate).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-US')}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] font-bold">
                          <Clock size={13} className="text-slate-400" />
                          <span>{language === 'th' ? 'คืน:' : 'Return:'} {new Date(item.expectedReturnDate).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-US')}</span>
                        </div>
                      </td>

                      {/* Purpose */}
                      <td className="px-6 py-4.5 text-slate-500 dark:text-slate-400 max-w-[140px] truncate" title={item.purpose}>
                        {item.purpose}
                      </td>

                      {/* Status */}
                      <td className="px-6 py-4.5">
                        {getStatusBadge(item.status)}
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4.5 text-center">
                        <div className="flex items-center justify-center gap-2">
                          {/* Approver / Admin actions on Pending list */}
                          {item.status === 'PENDING' && (user?.role === 'ADMIN' || user?.role === 'APPROVER') && (
                            <>
                              <button
                                onClick={() => handleApprove(item.id, item.requestNo)}
                                className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 rounded-xl transition-all hover:scale-110 active:scale-95 cursor-pointer"
                                title={t('approveBorrowTitle')}
                              >
                                <Check size={14} />
                              </button>
                              <button
                                onClick={() => handleReject(item.id, item.requestNo)}
                                className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400 border border-rose-200 dark:border-rose-900 rounded-xl transition-all hover:scale-110 active:scale-95 cursor-pointer"
                                title={t('rejectRequestTitle')}
                              >
                                <X size={14} />
                              </button>
                            </>
                          )}

                          {/* Return approval actions for ADMIN */}
                          {item.status === 'RETURN_PENDING' && user?.role === 'ADMIN' && (
                            <button
                              onClick={() => setSelectedReturn(item)}
                              className="flex items-center gap-1.5 px-3 py-2 bg-sky-50 dark:bg-sky-950/30 hover:bg-sky-100 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-900/50 rounded-xl transition-all hover:scale-[1.02] active:scale-95 cursor-pointer text-[10px] font-bold shadow-sm"
                              title={t('checkReturnTitle')}
                            >
                              <Eye size={12} />
                              <span>{t('checkReturnCondition')}</span>
                            </button>
                          )}

                          {/* Inspect details for completed returns (ADMIN view/edit date) */}
                          {item.status === 'RETURNED' && user?.role === 'ADMIN' && (
                            <button
                              onClick={() => setSelectedReturn(item)}
                              className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-xl transition-all hover:scale-[1.02] active:scale-95 cursor-pointer text-[10px] font-bold"
                              title={t('inspectReturnTitle')}
                            >
                              <Eye size={12} />
                              <span>{language === 'th' ? 'รายละเอียดคืน' : 'Return Details'}</span>
                            </button>
                          )}

                          {/* Staff can cancel their own pending request */}
                          {item.status === 'PENDING' && user?.role === 'STAFF' && (
                            <button
                              onClick={() => handleCancel(item.id, item.requestNo)}
                              className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-slate-800/20 text-slate-500 hover:text-red-500 hover:bg-rose-50 hover:border-red-200 border border-slate-200 dark:border-slate-800 rounded-xl transition-all active:scale-95 cursor-pointer text-[10px] font-bold"
                            >
                              <Ban size={12} />
                              <span>{language === 'th' ? 'ยกเลิกคำขอ' : 'Cancel Request'}</span>
                            </button>
                          )}

                          {/* Extension approval action for ADMIN or APPROVER */}
                          {item.status === 'EXTENSION_PENDING' && (user?.role === 'ADMIN' || user?.role === 'APPROVER') && (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => setSelectedExtensionReview(item)}
                                className="flex items-center gap-1.5 px-3 py-2 bg-purple-50 dark:bg-purple-950/30 hover:bg-purple-100 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-900/50 rounded-xl transition-all hover:scale-[1.02] active:scale-95 cursor-pointer text-[10px] font-bold shadow-sm"
                                title={t('checkExtensionTitle')}
                              >
                                <Eye size={12} />
                                <span>{language === 'th' ? 'ตรวจคำขอยืมต่อ' : 'Review Extension'}</span>
                              </button>
                              <button
                                onClick={() => handleApproveExtension(item)}
                                className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 rounded-xl transition-all hover:scale-110 active:scale-95 cursor-pointer"
                                title={t('approveExtension')}
                              >
                                <Check size={14} />
                              </button>
                              <button
                                onClick={() => handleRejectExtension(item)}
                                className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400 border border-rose-200 dark:border-rose-900 rounded-xl transition-all hover:scale-110 active:scale-95 cursor-pointer"
                                title={t('rejectExtension')}
                              >
                                <X size={14} />
                              </button>
                            </div>
                          )}

                          {item.status === 'EXTENSION_PENDING' && user?.role === 'STAFF' && (
                            <span className="px-2.5 py-1 text-[10px] font-bold rounded-lg bg-purple-50 dark:bg-purple-950/20 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-900/40">
                              {language === 'th' ? 'รอพิจารณาคำขอยืมต่อ' : 'Pending Extension Review'}
                            </span>
                          )}

                          {item.status !== 'PENDING' && item.status !== 'RETURN_PENDING' && item.status !== 'EXTENSION_PENDING' && (
                            <div className="flex justify-center items-center gap-1.5">
                              <Link
                                href={`/assets/${item.asset?.id || ''}`}
                                className="p-2 border border-slate-200 dark:border-slate-800 hover:border-sky-500 hover:text-sky-600 dark:hover:text-sky-400 text-slate-500 rounded-xl transition-colors cursor-pointer"
                                title={language === 'th' ? 'รายละเอียดสินทรัพย์' : 'Asset Details'}
                              >
                                <Eye size={14} />
                              </Link>
                              {(user?.role === 'ADMIN' || user?.role === 'STAFF') && (item.status === 'BORROWED' || item.status === 'OVERDUE') && (
                                <>
                                  {/* กรณี 1: เมื่อกำหนดเวลาต้องคืนของ ส่งคืนตามปกติ */}
                                  <Link
                                    href={`/returns/new?requestId=${item.id}`}
                                    className="inline-flex items-center gap-1 px-3 py-2 bg-emerald-50 dark:bg-emerald-950/20 hover:bg-emerald-100 text-emerald-600 dark:text-emerald-455 border border-emerald-200 dark:border-emerald-900/50 rounded-xl transition-all hover:scale-[1.02] active:scale-95 cursor-pointer font-bold text-[10px]"
                                    title={language === 'th' ? 'กรณี 1: คืนของตามปกติ' : 'Case 1: Normal Return'}
                                  >
                                    <Undo2 size={12} />
                                    <span>{language === 'th' ? 'คืนของ' : 'Return'}</span>
                                  </Link>

                                  {/* กรณี 2: ถ้าต้องการยืมต่อ ให้มีปุ่ม เช็ค ว่าอุปกรณ์ นั้นมีปัญหาอะไรไหม จะมีเช็ค box ให้ติ๊กถูก และก็ทำการกดยืมต่อ */}
                                  <button
                                    onClick={() => openExtendModal(item)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-50 dark:bg-indigo-950/30 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900/50 rounded-xl transition-all hover:scale-[1.02] active:scale-95 cursor-pointer font-bold text-[10px] shadow-sm"
                                    title={language === 'th' ? 'กรณี 2: เช็คสภาพอุปกรณ์และยืมต่อ' : 'Case 2: Inspect & Extend Borrow'}
                                  >
                                    <Clock size={12} className="text-indigo-500" />
                                    <span>{language === 'th' ? 'ยืมต่อ' : 'Extend'}</span>
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Return Details Modal */}
      {selectedReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-3xl shadow-xl max-w-md w-full relative flex flex-col gap-5 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b dark:border-slate-800">
              <div className="flex items-center gap-2 text-sky-500">
                <CalendarRange size={18} />
                <h3 className="text-sm font-bold text-slate-800 dark:text-white">{language === 'th' ? 'รายละเอียดการส่งคืนครุภัณฑ์' : 'Asset Return Details'}</h3>
              </div>
              <button
                onClick={() => setSelectedReturn(null)}
                className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Content */}
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
              {/* Asset Info Card */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'th' ? 'สินทรัพย์' : 'Asset'}</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-white mt-1 leading-snug">{selectedReturn.asset?.name || '-'}</p>
                  <p className="text-[9px] text-slate-400 font-mono mt-0.5">{selectedReturn.asset?.assetCode || '-'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'th' ? 'ผู้ส่งคืน' : 'Returner'}</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-white mt-1 leading-snug">
                    {selectedReturn.borrower?.firstName || ''} {selectedReturn.borrower?.lastName || ''}
                  </p>
                  <p className="text-[9px] text-slate-400 mt-0.5">{language === 'th' ? 'แผนก' : 'Dept'}: {selectedReturn.borrower?.department || '-'}</p>
                </div>
              </div>

              {/* Dates */}
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-[10px] text-slate-400 font-bold">{language === 'th' ? 'วันที่ยืมใช้งาน' : 'Borrow Date'}</p>
                  <p className="font-semibold text-slate-700 dark:text-slate-300 mt-1">
                    {new Date(selectedReturn.borrowDate).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-US')}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold">{language === 'th' ? 'กำหนดส่งคืนเดิม' : 'Expected Return Date'}</p>
                  <p className="font-semibold text-slate-700 dark:text-slate-300 mt-1">
                    {new Date(selectedReturn.expectedReturnDate).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-US')}
                  </p>
                </div>
              </div>

              {/* Return Condition reported */}
              <div className="space-y-3 pt-3 border-t dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{language === 'th' ? 'สภาพครุภัณฑ์ที่ส่งคืน:' : 'Returned Condition:'}</span>
                  <span className="text-xs">
                    {selectedReturn.assetReturn && getConditionBadge(selectedReturn.assetReturn.condition)}
                  </span>
                </div>

                {/* Edit Return Date (ADMIN feature) */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{language === 'th' ? 'วันที่ส่งคืนจริง' : 'Actual Return Date'}</label>
                  
                  {selectedReturn.status === 'RETURN_PENDING' ? (
                    // In pending approval state, show datetime-local directly
                    <input
                      type="datetime-local"
                      value={customReturnDate}
                      onChange={(e) => setCustomReturnDate(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-sky-500"
                    />
                  ) : selectedReturn.status === 'RETURNED' ? (
                    // In already approved state, display as editable fields
                    isEditingDate ? (
                      <div className="flex gap-2 items-center">
                        <input
                          type="datetime-local"
                          value={customReturnDate}
                          onChange={(e) => setCustomReturnDate(e.target.value)}
                          className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-sky-500"
                        />
                        <button
                          onClick={handleSaveReturnDate}
                          className="p-2 bg-emerald-500 text-white rounded-xl text-xs font-bold hover:bg-emerald-600 active:scale-95 transition-all cursor-pointer"
                          title={language === 'th' ? 'บันทึกวันที่ใหม่' : 'Save New Date'}
                        >
                          <Check size={14} />
                        </button>
                        <button
                          onClick={() => setIsEditingDate(false)}
                          className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 rounded-xl text-xs font-bold hover:bg-slate-200 transition-all cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-950 px-3.5 py-2 rounded-xl border border-slate-100 dark:border-slate-800">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {new Date(selectedReturn.assetReturn?.returnDate || '').toLocaleString(language === 'th' ? 'th-TH' : 'en-US')}
                        </span>
                        {user?.role === 'ADMIN' && (
                          <button
                            onClick={() => {
                              const dateVal = selectedReturn.assetReturn?.returnDate 
                                ? new Date(selectedReturn.assetReturn.returnDate)
                                : new Date();
                              const formatted = new Date(dateVal.getTime() - dateVal.getTimezoneOffset() * 60000)
                                .toISOString()
                                .slice(0, 16);
                              setCustomReturnDate(formatted);
                              setIsEditingDate(true);
                            }}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-sky-500 transition-colors cursor-pointer"
                            title={language === 'th' ? 'แก้ไขวันที่คืน' : 'Edit Return Date'}
                          >
                            <Edit3 size={12} />
                          </button>
                        )}
                      </div>
                    )
                  ) : (
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {selectedReturn.assetReturn?.returnDate ? new Date(selectedReturn.assetReturn.returnDate).toLocaleString(language === 'th' ? 'th-TH' : 'en-US') : '-'}
                    </p>
                  )}
                </div>
                
                {/* Notes */}
                {selectedReturn.assetReturn?.conditionNote && (
                  <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-2xl border border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed shadow-inner">
                    <p className="font-bold text-slate-400 dark:text-slate-500 text-[10px] mb-1">{language === 'th' ? 'หมายเหตุสภาพที่รายงาน:' : 'Reported Condition Note:'}</p>
                    {selectedReturn.assetReturn.conditionNote}
                  </div>
                )}

                {/* Evidence Image */}
                {selectedReturn.assetReturn?.imageUrl ? (
                  <div className="space-y-1.5">
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'th' ? 'หลักฐานรูปภาพถ่าย:' : 'Evidence Image:'}</p>
                    <div className="h-44 w-full border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-950 flex items-center justify-center relative shadow-sm">
                      <a href={selectedReturn.assetReturn.imageUrl} target="_blank" rel="noreferrer" className="w-full h-full block group">
                        <img
                          src={selectedReturn.assetReturn.imageUrl}
                          alt="Evidence Photo"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 cursor-pointer"
                        />
                      </a>
                    </div>
                    <p className="text-[9px] text-slate-400 text-center mt-1">{language === 'th' ? 'คลิกที่ภาพเพื่อขยายภาพขนาดเต็ม' : 'Click image to view full size'}</p>
                  </div>
                ) : (
                  <p className="text-[10px] text-slate-400 italic bg-slate-50/50 dark:bg-slate-950/50 py-2 px-3 rounded-xl border border-dashed dark:border-slate-800 text-center font-medium">
                    {language === 'th' ? 'ไม่มีรูปภาพประกอบสภาพส่งคืน' : 'No return condition photos'}
                  </p>
                )}
              </div>
            </div>

            {/* Actions Footer */}
            <div className="pt-4 border-t dark:border-slate-800 flex justify-end gap-3">
              <button
                onClick={() => setSelectedReturn(null)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer"
              >
                {language === 'th' ? 'ปิดหน้าต่าง' : 'Close'}
              </button>
              
              {selectedReturn.status === 'RETURN_PENDING' && user?.role === 'ADMIN' && (
                <>
                  <button
                    onClick={async () => {
                      const reqNo = selectedReturn.requestNo;
                      await handleRejectReturn(selectedReturn.id, reqNo);
                    }}
                    className="px-5 py-2.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-900 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer"
                  >
                    {language === 'th' ? 'ปฏิเสธการคืน' : 'Reject Return'}
                  </button>
                  <button
                    onClick={handleApproveReturnWithDate}
                    className="px-5 py-2.5 bg-gradient-to-r from-sky-400 via-sky-500 to-indigo-500 hover:from-sky-500 hover:to-indigo-600 text-white rounded-xl text-xs font-bold shadow-md shadow-sky-500/10 transition-all active:scale-95 cursor-pointer"
                  >
                    {language === 'th' ? 'อนุมัติรับคืน' : 'Approve Return'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Extend Borrow Modal (กรณี 2: ถ้าต้องการยืมต่อ ให้มีปุ่ม เช็ค ว่าอุปกรณ์ นั้นมีปัญหาอะไรไหม จะมีเช็ค box ให้ติ๊กถูก และก็ทำการกดยืมต่อ) */}
      {selectedExtendItem && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedExtendItem(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl shadow-2xl max-w-lg w-full flex flex-col overflow-hidden my-auto max-h-[92vh]">
            {/* 1. FIXED Header (ไม่เลื่อนหาย) */}
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-100 dark:border-indigo-900/50 shrink-0 shadow-inner">
                  <Clock size={20} />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-800 dark:text-white leading-tight">
                    {language === 'th' ? 'แบบฟอร์มตรวจสอบอุปกรณ์และขอยืมต่อ' : 'Inspect Asset & Request Extension'}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {language === 'th' ? 'กรณี 2: ยืมต่อ — กรุณาเช็คสภาพอุปกรณ์ก่อนยืนยันกดยืมต่อ' : 'Verify asset condition before submitting extension'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExtendItem(null)}
                className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* 2. SCROLLABLE Body (เลื่อนดูข้อมูลได้เฉพาะส่วนนี้) */}
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto max-h-[58vh] sm:max-h-[62vh]">
              {/* Asset Summary Card */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{language === 'th' ? 'สินทรัพย์ที่ขอยืมต่อ' : 'Asset Being Extended'}</span>
                  <p className="text-xs font-bold text-slate-800 dark:text-white mt-0.5 truncate">{selectedExtendItem.asset?.name}</p>
                  <p className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 mt-0.5 font-semibold">{selectedExtendItem.asset?.assetCode}</p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{language === 'th' ? 'กำหนดส่งคืนเดิม' : 'Current Due Date'}</span>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                    {new Date(selectedExtendItem.expectedReturnDate).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-US')}
                  </p>
                </div>
              </div>

              {/* Step 1: Equipment Check (เช็คว่าอุปกรณ์นั้นมีปัญหาอะไรไหม) */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck size={16} className="text-indigo-500" />
                  <h4 className="text-xs font-bold text-slate-800 dark:text-white">
                    {language === 'th' ? '1. เช็คสภาพอุปกรณ์ (Inspection Check) *' : '1. Inspect Asset Condition *'}
                  </h4>
                </div>

                {/* Interactive Checkbox Card */}
                <div
                  onClick={() => setIsConditionChecked(!isConditionChecked)}
                  className={`p-4 rounded-2xl border-2 transition-all duration-200 cursor-pointer flex items-start gap-3.5 select-none ${
                    isConditionChecked
                      ? 'bg-emerald-50/90 border-emerald-500 dark:bg-emerald-950/30 dark:border-emerald-500 shadow-sm'
                      : 'bg-slate-50 hover:bg-slate-100/70 border-slate-200 hover:border-slate-300 dark:bg-slate-800/40 dark:border-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-all border ${
                      isConditionChecked
                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs scale-105'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {isConditionChecked && <Check size={14} className="stroke-[3]" />}
                  </div>
                  <div className="flex-1 text-xs">
                    <p
                      className={`font-bold leading-snug ${
                        isConditionChecked
                          ? 'text-emerald-900 dark:text-emerald-300'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {language === 'th'
                        ? 'ตรวจสอบแล้ว อุปกรณ์ไม่มีปัญหา ชำรุด หรือสูญหาย สามารถใช้งานต่อได้ตามปกติ'
                        : 'I have inspected the device; it has no defects, damages, or missing parts, and is working properly'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {language === 'th'
                        ? 'คลิกเพื่อติ๊กถูกยืนยันว่าผู้ยืมได้ตรวจสอบสภาพภายนอกและการทำงานของอุปกรณ์ชิ้นนี้แล้ว'
                        : 'Click to confirm you have verified the condition and operation of this asset'}
                    </p>
                  </div>
                </div>

                {/* Optional Condition Note */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    {language === 'th' ? 'หมายเหตุสภาพอุปกรณ์เพิ่มเติม (ถ้ามี)' : 'Additional condition notes (optional)'}
                  </label>
                  <textarea
                    value={conditionNote}
                    onChange={(e) => setConditionNote(e.target.value)}
                    rows={2}
                    placeholder={language === 'th' ? 'เช่น ตรวจสอบตัวเครื่องและอุปกรณ์เสริมครบถ้วน ใช้งานได้ปกติ...' : 'e.g. Device tested and working properly...'}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Step 2: Extension Details */}
              <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <Clock size={16} className="text-indigo-500" />
                  <h4 className="text-xs font-bold text-slate-800 dark:text-white">
                    {language === 'th' ? '2. รายละเอียดการยืมต่อ (Extension Details) *' : '2. Extension Details *'}
                  </h4>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    {language === 'th' ? 'วันกำหนดส่งคืนใหม่ *' : 'New Expected Return Date *'}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Calendar size={14} />
                    </div>
                    <input
                      type="date"
                      value={extensionDate}
                      min={new Date(new Date().getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)}
                      onChange={(e) => setExtensionDate(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-500 font-sans cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    {language === 'th' ? 'เหตุผลความจำเป็นในการขอยืมต่อ *' : 'Reason for Extension *'}
                  </label>
                  <textarea
                    value={extensionReason}
                    onChange={(e) => setExtensionReason(e.target.value)}
                    rows={2}
                    placeholder={language === 'th' ? 'ระบุเหตุผล เช่น งานโปรเจกต์ยังไม่เสร็จ หรือจำเป็นต้องใช้ในการฝึกบินต่อ...' : 'Specify reasons e.g. Project continuing, training ongoing...'}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Validation warning if checkbox not ticked */}
              {!isConditionChecked && (
                <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl text-[11px] text-amber-700 dark:text-amber-300">
                  <AlertCircle size={15} className="shrink-0 text-amber-500" />
                  <span>{language === 'th' ? 'กรุณาเช็คและติ๊กถูกยืนยันสภาพอุปกรณ์ในข้อ 1 ด้านบน เพื่อเปิดใช้งานปุ่มกดยืมต่อ' : 'Please check the verification box in step 1 above to enable the extend button'}</span>
                </div>
              )}
            </div>

            {/* 3. FIXED Footer (ติดอยู่ที่ด้านล่างเสมอ ไม่เลื่อนหนี) */}
            <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0 bg-slate-50/80 dark:bg-slate-950/80">
              <button
                type="button"
                onClick={() => setSelectedExtendItem(null)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                {language === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={!isConditionChecked || !extensionDate || !extensionReason.trim() || submittingExtension}
                onClick={handleRequestExtend}
                className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-indigo-500 via-indigo-600 to-sky-500 hover:from-indigo-600 hover:to-sky-600 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-500/20 transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 cursor-pointer"
              >
                {submittingExtension ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>{language === 'th' ? 'กำลังส่งคำขอ...' : 'Submitting...'}</span>
                  </>
                ) : (
                  <>
                    <Clock size={15} />
                    <span>{language === 'th' ? 'กดยืมต่อ' : 'Submit Extension'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Review Extension Modal (สำหรับ Admin / Approver ตรวจสอบสภาพและพิจารณาอนุมัติการยืมต่อ) */}
      {selectedExtensionReview && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedExtensionReview(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl shadow-2xl max-w-lg w-full flex flex-col overflow-hidden my-auto max-h-[92vh]">
            {/* 1. FIXED Header */}
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center border border-purple-100 dark:border-purple-900/40 shadow-inner shrink-0">
                  <Eye size={20} />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-800 dark:text-white leading-tight">
                    {language === 'th' ? 'พิจารณาคำขอยืมต่อ' : 'Review Borrow Extension'}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {language === 'th' ? 'ตรวจสอบผลการเช็คอุปกรณ์และวันกำหนดส่งคืนใหม่' : 'Inspect condition verification and proposed new return date'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExtensionReview(null)}
                className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* 2. SCROLLABLE Body */}
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto max-h-[58vh] sm:max-h-[62vh] text-xs">
              {/* Asset & Borrower Info */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'th' ? 'ผู้ขอยืมต่อ:' : 'Borrower:'}</span>
                    <p className="font-bold text-slate-800 dark:text-white text-xs mt-0.5">
                      {selectedExtensionReview.borrower?.firstName} {selectedExtensionReview.borrower?.lastName} ({selectedExtensionReview.borrower?.department})
                    </p>
                  </div>
                  <span className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 border border-sky-100 dark:border-sky-900/50 shrink-0">
                    {selectedExtensionReview.requestNo}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'th' ? 'สินทรัพย์:' : 'Asset:'}</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">{selectedExtensionReview.asset?.name} ({selectedExtensionReview.asset?.assetCode})</p>
                </div>
              </div>

              {/* Condition Check Result */}
              <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 rounded-2xl space-y-2">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold">
                  <ShieldCheck size={18} />
                  <span>{language === 'th' ? 'ผลการเช็คอุปกรณ์ก่อนขอยืมต่อ:' : 'Asset Condition Check:'}</span>
                </div>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-200 font-medium leading-relaxed">
                  {selectedExtensionReview.conditionChecked
                    ? (language === 'th' ? '✓ ผู้ยืมได้เช็คและยืนยันแล้วว่า: อุปกรณ์ไม่มีปัญหา ชำรุด เสียหาย หรือสูญหาย สามารถใช้งานต่อได้ตามปกติ' : '✓ Verified: Asset has no issues or damages and is in good working condition')
                    : (language === 'th' ? 'ยังไม่ได้ตรวจสอบ' : 'Not verified')}
                </p>
                {selectedExtensionReview.conditionNote && (
                  <p className="text-[10px] text-slate-600 dark:text-slate-400 pt-2 border-t border-emerald-200/60 dark:border-emerald-900/30">
                    <span className="font-bold">{language === 'th' ? 'หมายเหตุสภาพ:' : 'Condition Note:'}</span> {selectedExtensionReview.conditionNote}
                  </p>
                )}
              </div>

              {/* Extension Dates & Reason */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'th' ? 'กำหนดส่งคืนเดิม' : 'Original Due Date'}</span>
                  <p className="font-bold text-slate-700 dark:text-slate-300 mt-1">
                    {new Date(selectedExtensionReview.expectedReturnDate).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-US')}
                  </p>
                </div>
                <div className="p-3.5 bg-indigo-50/60 dark:bg-indigo-950/30 rounded-2xl border border-indigo-200 dark:border-indigo-900/40">
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wider">{language === 'th' ? 'กำหนดส่งคืนใหม่ที่ขอ' : 'New Requested Due Date'}</span>
                  <p className="font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
                    {selectedExtensionReview.extendedReturnDate ? new Date(selectedExtensionReview.extendedReturnDate).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-US') : '-'}
                  </p>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'th' ? 'เหตุผลความจำเป็นในการขอยืมต่อ:' : 'Reason for Extension:'}</span>
                <p className="text-slate-700 dark:text-slate-300 mt-1.5 leading-relaxed font-medium">
                  {selectedExtensionReview.extensionReason || '-'}
                </p>
              </div>
            </div>

            {/* 3. FIXED Footer */}
            <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0 bg-slate-50/80 dark:bg-slate-950/80">
              <button
                type="button"
                onClick={() => setSelectedExtensionReview(null)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                {language === 'th' ? 'ปิด' : 'Close'}
              </button>
              <button
                type="button"
                disabled={reviewingExtension}
                onClick={() => handleRejectExtension(selectedExtensionReview)}
                className="px-5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400 border border-rose-200 dark:border-rose-900 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
              >
                {language === 'th' ? 'ปฏิเสธ' : 'Reject'}
              </button>
              <button
                type="button"
                disabled={reviewingExtension}
                onClick={() => handleApproveExtension(selectedExtensionReview)}
                className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-500/20 transition-all hover:scale-[1.02] active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {reviewingExtension ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Check size={15} />
                )}
                <span>{language === 'th' ? 'อนุมัติการยืมต่อ' : 'Approve Extension'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  );
}

export default function BorrowPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading transactions...</div>}>
      <BorrowContent />
    </Suspense>
  );
}

