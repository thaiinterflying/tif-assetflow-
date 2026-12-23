'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X, Camera, AlertCircle, RefreshCw } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { useLanguage } from '../providers/LanguageProvider';

interface QRScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (decodedText: string) => void;
  title?: string;
}

export default function QRScannerModal({
  isOpen,
  onClose,
  onScan,
  title,
}: QRScannerModalProps) {
  const { language } = useLanguage();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const qrRegionId = 'html5qr-code-region';

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) {
      setCameraError(null);
      setStarting(false);
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setStarting(true);

    const stopScanner = async () => {
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        try {
          if (instance.isScanning) {
            await instance.stop();
          }
          instance.clear();
        } catch {
          // Ignore teardown errors if modal closed mid-initialization
        }
      }
    };

    const timer = setTimeout(async () => {
      if (cancelled) return;
      try {
        const scanner = new Html5Qrcode(qrRegionId);
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: (width, height) => {
              const size = Math.min(width, height) * 0.7;
              return { width: size, height: size };
            },
            aspectRatio: 1.0,
          },
          (decodedText) => {
            if (cancelled) return;
            cancelled = true;
            onScanRef.current(decodedText);
            stopScanner();
            onCloseRef.current();
          },
          () => {
            // Ignore per-frame decode misses
          }
        );
        if (!cancelled) {
          setStarting(false);
        } else {
          await stopScanner();
        }
      } catch (err: any) {
        if (!cancelled) {
          setStarting(false);
          const msg = String(err?.message || err || '');
          if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
            setCameraError(
              language === 'th'
                ? 'เบราว์เซอร์ไม่ได้รับอนุญาตให้เข้าถึงกล้อง กรุณาอนุญาตสิทธิ์กล้องในการตั้งค่าเบราว์เซอร์แล้วลองใหม่'
                : 'Camera permission was denied. Please allow camera access in your browser settings and try again.'
            );
          } else if (msg.toLowerCase().includes('notfound') || msg.toLowerCase().includes('no camera')) {
            setCameraError(
              language === 'th'
                ? 'ไม่พบกล้องบนอุปกรณ์นี้ กรุณาเชื่อมต่อกล้องหรือลองบนอุปกรณ์มือถือ'
                : 'No camera was found on this device. Please connect a webcam or try on a mobile device.'
            );
          } else {
            setCameraError(
              language === 'th'
                ? 'ไม่สามารถเปิดกล้องเพื่อสแกน QR Code ได้ กรุณาตรวจสอบว่าไม่มีแอปอื่นใช้งานกล้องอยู่'
                : 'Unable to start the camera. Make sure no other app is using it and try again.'
            );
          }
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopScanner();
    };
  }, [isOpen, retryToken, language]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-slate-900 border border-slate-800 text-slate-100 rounded-2xl overflow-hidden shadow-2xl max-w-sm w-full relative flex flex-col animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sky-400">
            <Camera size={18} />
            <h3 className="text-sm font-bold tracking-wide">
              {title || (language === 'th' ? 'สแกน QR Code สินทรัพย์' : 'Scan Asset QR Code')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={language === 'th' ? 'ปิดหน้าต่างสแกน' : 'Close scanner'}
            className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Camera container */}
        <div className="p-6 flex flex-col items-center gap-4">
          <div className="relative w-64 h-64 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex items-center justify-center">
            <div id={qrRegionId} className="w-full h-full object-cover" />

            {starting && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 gap-2 z-10">
                <div className="w-7 h-7 border-3 border-sky-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-[11px] text-slate-400">
                  {language === 'th' ? 'กำลังเปิดกล้อง...' : 'Starting camera...'}
                </span>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/95 p-5 text-center gap-3 z-20">
                <div className="w-11 h-11 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                  <AlertCircle size={22} />
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => setRetryToken((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>{language === 'th' ? 'ลองใหม่' : 'Try Again'}</span>
                </button>
              </div>
            )}

            {!cameraError && !starting && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-[180px] h-[180px] border border-sky-500/30 rounded-lg relative">
                  <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-sky-400 to-transparent animate-scan-line" />
                  <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-sky-400 rounded-tl" />
                  <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-sky-400 rounded-tr" />
                  <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-sky-400 rounded-bl" />
                  <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-sky-400 rounded-br" />
                </div>
              </div>
            )}
          </div>

          <div className="text-center space-y-1">
            <p className="text-[11px] font-medium text-slate-400">
              {language === 'th'
                ? 'กรุณาจัดให้รหัส QR Code อยู่กึ่งกลางของกรอบกล้อง'
                : 'Please align the QR Code with the center of the camera frame.'}
            </p>
            <p className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
              <AlertCircle size={12} />
              <span>
                {language === 'th'
                  ? 'ต้องการสิทธิ์เข้าใช้งานกล้องถ่ายรูป (Webcam)'
                  : 'Webcam access permission required'}
              </span>
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-950/60 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            {language === 'th' ? 'ยกเลิก' : 'Cancel'}
          </button>
        </div>
      </div>
    </div>
  );
}
