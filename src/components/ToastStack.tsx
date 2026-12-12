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
          className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 bg-[#17192a] border text-white text-xs rounded-xl shadow-2xl max-w-sm w-full sm:w-auto ${
            warning ? 'border-amber-600/60' : 'border-purple-600/60'
          }`}
        >
          {warning ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-purple-400 shrink-0" />
          )}
          <span className="font-medium flex-1">{toast.message}</span>
          {toast.action && (
            <button
              onClick={() => {
                toast.action!.onClick();
                onDismiss(toast.id);
              }}
              className="px-2 py-1 rounded-md text-[11px] font-semibold text-purple-200 bg-purple-900/60 hover:bg-purple-800 border border-purple-700/50"
            >
              {toast.action.label}
            </button>
          )}
          <button onClick={() => onDismiss(toast.id)} className="text-slate-400 hover:text-white" aria-label="Cerrar aviso">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    })}
  </div>
);
