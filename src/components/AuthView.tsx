import React, { useEffect, useState } from 'react';
import { Zap, ArrowRight, ArrowLeft, ShieldCheck, AlertTriangle } from 'lucide-react';
import { backend } from '../lib/backend';

interface AuthViewProps {
  /** Código de error que devuelve el servidor tras un intento fallido con Google. */
  initialError: string | null;
  onDemoLogin: () => Promise<void>;
  onBackToLanding: () => void;
}

const AUTH_ERRORS: Record<string, string> = {
  cancelado: 'Cancelaste el inicio de sesión con Google.',
  estado_invalido: 'La solicitud de inicio de sesión caducó. Inténtalo de nuevo.',
  correo_no_verificado: 'Tu cuenta de Google no tiene el correo verificado.',
  google_no_configurado: 'El inicio de sesión con Google no está configurado en este servidor.',
  google: 'Google no pudo completar el inicio de sesión. Inténtalo de nuevo.',
};

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" className="w-5 h-5" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

export const AuthView: React.FC<AuthViewProps> = ({ initialError, onDemoLogin, onBackToLanding }) => {
  const [config, setConfig] = useState<{ google: boolean; demo: boolean } | null>(null);
  const [error, setError] = useState<string | null>(initialError ? AUTH_ERRORS[initialError] ?? AUTH_ERRORS.google : null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    backend
      .authConfig()
      .then(setConfig)
      .catch(() => setError('No hay conexión con el servidor.'));
  }, []);

  const handleGoogle = () => {
    setIsLoading(true);
    // Navegación completa: Google no permite iniciar sesión dentro de un iframe.
    window.location.href = '/api/auth/google';
  };

  const handleDemo = async () => {
    setIsLoading(true);
    setError(null);
    await onDemoLogin();
    setIsLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#0c0d14] flex flex-col justify-center items-center px-4 sm:px-6 relative overflow-hidden py-12">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-purple-600/15 blur-[100px] pointer-events-none rounded-full" />

      <div className="w-full max-w-md mb-6">
        <button
          onClick={onBackToLanding}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-purple-300 transition-colors py-2 px-1 min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver al inicio</span>
        </button>
      </div>

      <div className="w-full max-w-md bg-[#121422]/90 border border-purple-900/40 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-purple-950/60 backdrop-blur-xl relative z-10">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center text-white mx-auto mb-4 shadow-lg shadow-purple-900/50">
            <Zap className="w-6 h-6 fill-white text-white" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            Ingreso a Hilo<span className="text-purple-400">SPM</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1.5">Accede con tu cuenta de Google al workspace de tu equipo</p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-950/40 border border-red-800/40 text-red-300 text-xs flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogle}
          disabled={isLoading || !config?.google}
          className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl text-sm font-semibold text-slate-800 bg-white hover:bg-slate-100 transition-colors shadow-lg disabled:opacity-50 disabled:cursor-not-allowed min-h-[48px]"
        >
          {isLoading ? (
            <div className="w-5 h-5 border-2 border-slate-300 border-t-slate-700 rounded-full animate-spin" />
          ) : (
            <GoogleLogo />
          )}
          <span>Continuar con Google</span>
        </button>
        {config && !config.google && (
          <p className="mt-2 text-[11px] text-slate-500 text-center">
            Para activarlo, configura <code className="font-mono">GOOGLE_CLIENT_ID</code> y{' '}
            <code className="font-mono">GOOGLE_CLIENT_SECRET</code> en el servidor.
          </p>
        )}

        {config?.demo && (
          <>
            <div className="flex items-center gap-3 my-6 text-[11px] text-slate-500">
              <div className="flex-1 h-px bg-purple-900/40" />
              o
              <div className="flex-1 h-px bg-purple-900/40" />
            </div>
            <div className="p-3.5 rounded-xl bg-purple-950/50 border border-purple-800/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-purple-400 shrink-0" />
                <div className="text-left">
                  <p className="text-xs font-medium text-white">¿Quieres probar rápido?</p>
                  <p className="text-[11px] text-slate-400">Un espacio de ejemplo solo para ti</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDemo}
                disabled={isLoading}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 rounded-lg transition-colors whitespace-nowrap shadow-sm min-h-[40px] flex items-center gap-1 disabled:opacity-50"
              >
                <span>Abrir demo</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
