import React from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';

export interface ToastItem {
  id: number;
  message: string;
  tone?: 'success' | 'warning';
  action?: { label: string; onClick: () => void };
}

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => (
  <div
    className="fixed top-20 right-4 left-4 sm:left-auto z-[60] flex flex-col gap-2 items-end pointer-events-none"
    role="status"
    aria-live="polite"
  >
    {toasts.map((toast) => {
      const warning = toast.tone === 'warning';
      return (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 bg-surface border text-ink text-xs rounded-xl shadow-pop max-w-sm w-full sm:w-auto ${
            warning ? 'border-warning-solid' : 'border-brand'
          }`}
        >
          {warning ? (
            <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-brand-ink shrink-0" />
          )}
          <span className="font-medium flex-1">{toast.message}</span>
          {toast.action && (
            <button
              onClick={() => {
                toast.action!.onClick();
                onDismiss(toast.id);
              }}
              className="px-2 py-1 rounded-md text-[11px] font-semibold text-brand-ink bg-brand-soft hover:bg-brand-soft border border-brand-line"
            >
              {toast.action.label}
            </button>
          )}
          <button onClick={() => onDismiss(toast.id)} className="text-ink-3 hover:text-ink" aria-label="Cerrar aviso">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    })}
  </div>
);
