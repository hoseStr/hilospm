import React, { useState } from 'react';
import { Zap, Lock, Mail, ArrowRight, ArrowLeft, ShieldCheck, Check } from 'lucide-react';

interface AuthViewProps {
  onSuccessLogin: (email: string) => void;
  onBackToLanding: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({ onSuccessLogin, onBackToLanding }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Por favor ingresa tu correo electrónico.');
      return;
    }
    if (!password.trim()) {
      setError('Por favor ingresa tu contraseña.');
      return;
    }

    setIsLoading(true);
    setError(null);

    // Simulate instant seamless auth
    setTimeout(() => {
      setIsLoading(false);
      onSuccessLogin(email);
    }, 450);
  };

  const handleUseDemoAccount = () => {
    setEmail('dev@hilospm.com');
    setPassword('sprint2026!');
    setIsLoading(true);
    setError(null);

    setTimeout(() => {
      setIsLoading(false);
      onSuccessLogin('dev@hilospm.com');
    }, 350);
  };

  return (
    <div className="min-h-screen bg-[#0c0d14] flex flex-col justify-center items-center px-4 sm:px-6 relative overflow-hidden py-12">
      {/* Glow backdrop */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-purple-600/15 blur-[100px] pointer-events-none rounded-full" />

      {/* Back button */}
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
        {/* Header */}
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center text-white mx-auto mb-4 shadow-lg shadow-purple-900/50">
            <Zap className="w-6 h-6 fill-white text-white" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            Ingreso a Hilo<span className="text-purple-400">SPM</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
            Acceso al workspace ágil de tu squad
          </p>
        </div>

        {/* Quick Demo Access banner */}
        <div className="mb-6 p-3.5 rounded-xl bg-purple-950/50 border border-purple-800/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-purple-400 shrink-0" />
            <div className="text-left">
              <p className="text-xs font-medium text-white">¿Quieres probar rápido?</p>
              <p className="text-[11px] text-slate-400">Acceso precargado sin registro</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleUseDemoAccount}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 rounded-lg transition-colors whitespace-nowrap shadow-sm min-h-[40px] flex items-center gap-1"
          >
            <span>Demo 1-Clic</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-950/40 border border-red-800/40 text-red-300 text-xs">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Correo Electrónico
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="desarrollador@squad.com"
                className="w-full pl-10 pr-3.5 py-2.5 bg-slate-900/90 border border-purple-900/40 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500/80 focus:border-purple-500 min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full pl-10 pr-3.5 py-2.5 bg-slate-900/90 border border-purple-900/40 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500/80 focus:border-purple-500 min-h-[44px]"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 transition-all shadow-lg shadow-purple-900/30 active:scale-[0.99] disabled:opacity-50 min-h-[44px]"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>Ingresar al Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>

        <div className="mt-6 text-center text-xs text-slate-500">
          <span>Modo demostración activo · Sin base de datos externa ni cobros</span>
        </div>
      </div>
    </div>
  );
};
