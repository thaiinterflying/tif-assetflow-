'use client';

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, HelpCircle, MessageSquareWarning, X } from 'lucide-react';
import { useLanguage } from './LanguageProvider';

export type DialogVariant = 'default' | 'danger' | 'warning' | 'success';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: DialogVariant;
}

export interface PromptOptions {
  title?: string;
  message: string;
  placeholder?: string;
  defaultValue?: string;
  confirmText?: string;
  cancelText?: string;
  required?: boolean;
  variant?: DialogVariant;
}

interface DialogContextType {
  confirm: (options: string | ConfirmOptions) => Promise<boolean>;
  prompt: (options: string | PromptOptions) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextType | null>(null);

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return ctx;
}

type ActiveDialog =
  | { kind: 'confirm'; options: ConfirmOptions }
  | { kind: 'prompt'; options: PromptOptions };

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const [promptValue, setPromptValue] = useState('');
  const [promptError, setPromptError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  const resolverRef = useRef<((value: any) => void) | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (dialog?.kind === 'prompt') {
      const timer = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
  }, [dialog]);

  const closeWith = useCallback((result: boolean | string | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    setPromptValue('');
    setPromptError(null);
    if (resolve) resolve(result);
  }, []);

  useEffect(() => {
    if (!dialog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dialog.kind === 'confirm') {
        e.preventDefault();
        closeWith(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dialog, closeWith]);

  const confirm = useCallback((input: string | ConfirmOptions): Promise<boolean> => {
    const options: ConfirmOptions = typeof input === 'string' ? { message: input } : input;
    return new Promise((resolve) => {
      if (resolverRef.current) {
        resolverRef.current(false);
      }
      resolverRef.current = resolve;
      setDialog({ kind: 'confirm', options });
    });
  }, []);

  const prompt = useCallback((input: string | PromptOptions): Promise<string | null> => {
    const options: PromptOptions = typeof input === 'string' ? { message: input } : input;
    return new Promise((resolve) => {
      if (resolverRef.current) {
        resolverRef.current(null);
      }
      resolverRef.current = resolve;
      setPromptValue(options.defaultValue || '');
      setPromptError(null);
      setDialog({ kind: 'prompt', options });
    });
  }, []);

  const handleConfirmClick = () => {
    if (!dialog) return;
    if (dialog.kind === 'confirm') {
      closeWith(true);
      return;
    }
    const trimmed = promptValue.trim();
    if (dialog.options.required && !trimmed) {
      setPromptError(
        language === 'th' ? 'กรุณากรอกข้อมูลก่อนดำเนินการต่อ' : 'Please enter a value to continue'
      );
      return;
    }
    closeWith(promptValue);
  };

  const variant: DialogVariant = dialog?.options.variant || (dialog?.kind === 'prompt' ? 'warning' : 'default');

  const variantStyles = {
    default: {
      iconBg: 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800/70 text-sky-600 dark:text-sky-400',
      confirmBtn: 'bg-sky-500 hover:bg-sky-600 text-white shadow-sky-500/20',
      Icon: HelpCircle,
    },
    success: {
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/70 text-emerald-600 dark:text-emerald-400',
      confirmBtn: 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/20',
      Icon: HelpCircle,
    },
    warning: {
      iconBg: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/70 text-amber-600 dark:text-amber-400',
      confirmBtn: 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/20',
      Icon: MessageSquareWarning,
    },
    danger: {
      iconBg: 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400',
      confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20',
      Icon: AlertTriangle,
    },
  }[variant];

  const Icon = variantStyles.Icon;

  return (
    <DialogContext.Provider value={{ confirm, prompt }}>
      {children}
      {mounted && dialog &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
            role="dialog"
            aria-modal="true"
            onClick={() => {
              if (dialog.kind === 'confirm') closeWith(false);
            }}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6 pb-4 flex items-start gap-4">
                <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${variantStyles.iconBg}`}>
                  <Icon size={20} />
                </div>
                <div className="flex-1 min-w-0 pt-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 leading-snug">
                      {dialog.options.title ||
                        (dialog.kind === 'prompt'
                          ? language === 'th' ? 'กรุณาระบุข้อมูล' : 'Input Required'
                          : language === 'th' ? 'ยืนยันการดำเนินการ' : 'Confirm Action')}
                    </h3>
                    <button
                      type="button"
                      onClick={() => closeWith(dialog.kind === 'confirm' ? false : null)}
                      className="p-1 -mt-1 -mr-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      aria-label={language === 'th' ? 'ปิด' : 'Close'}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed whitespace-pre-line">
                    {dialog.options.message}
                  </p>

                  {dialog.kind === 'prompt' && (
                    <div className="mt-4">
                      <textarea
                        ref={inputRef}
                        rows={3}
                        value={promptValue}
                        onChange={(e) => {
                          setPromptValue(e.target.value);
                          if (promptError) setPromptError(null);
                        }}
                        placeholder={
                          dialog.options.placeholder ||
                          (language === 'th' ? 'พิมพ์เหตุผลหรือรายละเอียดที่นี่...' : 'Enter reason or details...')
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 resize-none"
                      />
                      {promptError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 mt-1.5 font-medium">
                          {promptError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => closeWith(dialog.kind === 'confirm' ? false : null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  {dialog.options.cancelText || (language === 'th' ? 'ยกเลิก' : 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmClick}
                  className={`px-4 py-2 rounded-xl text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer ${variantStyles.confirmBtn}`}
                >
                  {dialog.options.confirmText || (language === 'th' ? 'ยืนยัน' : 'Confirm')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </DialogContext.Provider>
  );
}
