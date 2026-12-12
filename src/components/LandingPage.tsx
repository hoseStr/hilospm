import React, { useState } from 'react';
import heroImage from '../assets/images/rapidito_hero_preview_1793027287185.jpg';
import { 
  Zap, 
  ArrowRight, 
  Mic, 
  Kanban, 
  Users, 
  Sparkles, 
  CheckCircle2, 
  Clock, 
  Code2, 
  Cpu,
  Layers,
  ChevronRight,
  LayoutDashboard
} from 'lucide-react';

interface LandingPageProps {
  onStart: () => void;
  onQuickDemo: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onStart, onQuickDemo }) => {
  const [imageError, setImageError] = useState(false);
  return (
    <div className="min-h-screen bg-[#0c0d14] text-slate-100 flex flex-col justify-between">
      {/* Ambient background glow */}
      <div className="relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-purple-600/15 blur-[120px] pointer-events-none rounded-full" />
        <div className="absolute top-48 right-10 w-[300px] h-[300px] bg-indigo-600/10 blur-[90px] pointer-events-none rounded-full" />

        {/* Hero Section */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-20 sm:pb-24 relative z-10">
          <div className="text-center max-w-3xl mx-auto">
            {/* Tagline kicker */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-950/70 border border-purple-800/40 text-purple-300 text-xs font-semibold mb-6 shadow-inner">
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              <span>MVP de Gestión Ágil para Squads de Software</span>
            </div>

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white text-balance leading-tight mb-6">
              Cero burocracia digital, <br />
              <span className="bg-gradient-to-r from-purple-400 via-violet-300 to-indigo-300 bg-clip-text text-transparent">
                puro código en producción.
              </span>
            </h1>

            {/* Value Proposition Phrase */}
            <p className="text-base sm:text-xl text-slate-300 leading-relaxed max-w-2xl mx-auto mb-10 text-balance font-normal">
              Centraliza y automatiza todo el flujo de tu equipo de desarrollo: 
              agendación de reuniones, repartición inteligente de tareas y sprints 
              gestionados por voz y requerimientos en audio.
            </p>

            {/* Call To Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 max-w-md mx-auto">
              <button
                onClick={onStart}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl hover:from-purple-500 hover:to-indigo-500 transition-all shadow-lg shadow-purple-900/40 hover:shadow-purple-700/50 hover:scale-[1.02] active:scale-[0.98] min-h-[48px]"
              >
                <span>Empezar con HiloSPM</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={onQuickDemo}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-medium text-slate-200 bg-slate-900/80 hover:bg-slate-800 border border-purple-800/30 rounded-xl transition-all min-h-[48px]"
              >
                <Zap className="w-4 h-4 text-purple-400" />
                <span>Explorar Demo Directa</span>
              </button>
            </div>

            {/* Quick trust metrics */}
            <div className="flex items-center justify-center gap-4 sm:gap-8 mt-8 text-xs text-slate-400">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-purple-400" />
                <span>Sin tarjeta de crédito</span>
              </div>
              <span className="text-slate-700">·</span>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-purple-400" />
                <span>Listo desde el primer clic</span>
              </div>
              <span className="text-slate-700">·</span>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-purple-400" />
                <span>Hecho para devs</span>
              </div>
            </div>
          </div>

          {/* Product Interface Showcase */}
          <div className="mt-14 max-w-5xl mx-auto">
            <div className="relative rounded-2xl p-1.5 sm:p-2 bg-gradient-to-b from-purple-500/30 via-purple-900/10 to-transparent border border-purple-700/30 shadow-2xl shadow-purple-950/60">
              <div className="overflow-hidden rounded-xl bg-slate-950 relative min-h-[380px] sm:min-h-[460px] flex items-center justify-center">
                {!imageError ? (
                  <img
                    src={heroImage}
                    alt="HiloSPM Tablero Kanban y Agente de Voz"
                    referrerPolicy="no-referrer"
                    onError={() => setImageError(true)}
                    className="w-full h-auto object-cover max-h-[500px]"
                  />
                ) : (
                  /* Stylized resilient interactive UI preview fallback */
                  <div className="w-full h-full p-6 bg-gradient-to-b from-[#131525] to-[#0c0d16] text-left">
                    <div className="flex items-center justify-between pb-4 border-b border-purple-900/40 mb-4">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-rose-500/80" />
                        <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                        <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
                        <span className="text-xs font-mono text-purple-300 ml-2">HiloSPM · Sprint 14 Board</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Agente de Voz: Listo</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                      <div className="bg-[#171a2e] border border-purple-900/40 rounded-xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase">
                          <span>Por Hacer</span>
                          <span className="text-purple-400 font-mono">5 pts</span>
                        </div>
                        <div className="bg-[#1e223d] p-3 rounded-lg border border-purple-800/30">
                          <p className="text-xs font-semibold text-white">Migrar base de datos a Postgres 16</p>
                          <p className="text-[11px] text-slate-400 mt-1">Asignado a: Mateo</p>
                        </div>
                      </div>

                      <div className="bg-[#171a2e] border border-purple-900/40 rounded-xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-purple-300 uppercase">
                          <span>En Progreso</span>
                          <span className="text-purple-400 font-mono">8 pts</span>
                        </div>
                        <div className="bg-[#1e223d] p-3 rounded-lg border border-purple-600/40 shadow-sm">
                          <p className="text-xs font-semibold text-white">Componente de entrada por voz</p>
                          <p className="text-[11px] text-slate-400 mt-1">Asignado a: Camila</p>
                        </div>
                      </div>

                      <div className="bg-[#171a2e] border border-purple-900/40 rounded-xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-emerald-400 uppercase">
                          <span>Completado</span>
                          <span className="text-emerald-400 font-mono">5 pts</span>
                        </div>
                        <div className="bg-[#1e223d] p-3 rounded-lg border border-emerald-800/40">
                          <p className="text-xs font-semibold text-white">Auditoría de tokens de autenticación</p>
                          <p className="text-[11px] text-slate-400 mt-1">Revisado por: Sofía</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Floating quick feature tags */}
                <div className="absolute bottom-4 left-4 right-4 sm:left-6 sm:right-auto bg-[#0e101a]/90 backdrop-blur-md border border-purple-800/40 rounded-xl p-3 sm:p-4 max-w-md shadow-xl z-20">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-300 shrink-0">
                      <Mic className="w-5 h-5 text-purple-400" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-white">Comando de voz en vivo</p>
                      <p className="text-xs text-slate-400">"Asignar migración de base de datos a Mateo"</p>
                    </div>
                    <span className="ml-auto text-[10px] font-mono font-medium text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-2 py-0.5 rounded">
                      Ejecutado
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Features Grid: The 4 Core Pillars */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-purple-900/20">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">
              ¿Por qué los pequeños equipos eligen HiloSPM?
            </h2>
            <p className="text-sm sm:text-base text-slate-400">
              Eliminamos los formularios engorrosos, los tableros lentos y las horas perdidas en organizar reuniones.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Pillar 1: Kanban Ágil */}
            <div className="bg-[#121422]/90 border border-purple-900/30 rounded-2xl p-6 hover:border-purple-600/50 transition-all flex flex-col justify-between group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-purple-900/30 border border-purple-700/40 flex items-center justify-center text-purple-400 mb-4 group-hover:scale-110 transition-transform">
                  <Kanban className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-white mb-2">
                  Tablero Kanban por Sprints
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed mb-4">
                  Visualiza el flujo de trabajo en 4 columnas. Modifica el backlog, asigna story points y gestiona sprints en segundos.
                </p>
              </div>
              <div className="text-xs text-purple-400 font-medium flex items-center gap-1">
                <span>Vista interactiva</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Pillar 2: Agente de Voz */}
            <div className="bg-[#121422]/90 border border-purple-900/30 rounded-2xl p-6 hover:border-purple-600/50 transition-all flex flex-col justify-between group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-purple-900/30 border border-purple-700/40 flex items-center justify-center text-purple-400 mb-4 group-hover:scale-110 transition-transform">
                  <Mic className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-white mb-2">
                  Agente con Entrada por Voz
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed mb-4">
                  Habla en lenguaje natural para asignar tareas, marcarlas como completadas o agendar la daily sin tocar el mouse.
                </p>
              </div>
              <div className="text-xs text-purple-400 font-medium flex items-center gap-1">
                <span>Web Speech API en vivo</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Pillar 3: Disponibilidad & Stack */}
            <div className="bg-[#121422]/90 border border-purple-900/30 rounded-2xl p-6 hover:border-purple-600/50 transition-all flex flex-col justify-between group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-purple-900/30 border border-purple-700/40 flex items-center justify-center text-purple-400 mb-4 group-hover:scale-110 transition-transform">
                  <Users className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-white mb-2">
                  Disponibilidad & Tecnologías
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed mb-4">
                  Registra horarios reales de disponibilidad y habilidades tecnológicas de cada programador. Previene sobrecargas.
                </p>
              </div>
              <div className="text-xs text-purple-400 font-medium flex items-center gap-1">
                <span>Balance de carga inteligente</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Pillar 4: Audio a Requerimientos */}
            <div className="bg-[#121422]/90 border border-purple-900/30 rounded-2xl p-6 hover:border-purple-600/50 transition-all flex flex-col justify-between group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-purple-900/30 border border-purple-700/40 flex items-center justify-center text-purple-400 mb-4 group-hover:scale-110 transition-transform">
                  <Layers className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-white mb-2">
                  Audios a Requerimientos
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed mb-4">
                  Pega o graba audios de clientes y reuniones. Extráelos en User Stories y expórtalos al backlog con un solo clic.
                </p>
              </div>
              <div className="text-xs text-purple-400 font-medium flex items-center gap-1">
                <span>Extracción instantánea</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
        </section>

        {/* Comparison Callout: Con Burocracia vs Con HiloSPM */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="rounded-2xl bg-gradient-to-r from-purple-950/60 to-indigo-950/40 border border-purple-800/40 p-6 sm:p-10">
            <h3 className="text-xl sm:text-2xl font-bold text-white mb-6 text-center">
              Dile adiós a la burocracia de los softwares tradicionales
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="space-y-3 bg-red-950/20 border border-red-900/30 p-5 rounded-xl">
                <p className="font-semibold text-red-300">❌ La burocracia habitual</p>
                <p className="text-xs text-slate-300">• Llenar 12 campos obligatorios solo para reportar un bug.</p>
                <p className="text-xs text-slate-300">• Dailies de 45 minutos donde nadie recuerda qué hizo ayer.</p>
                <p className="text-xs text-slate-300">• Hojas de cálculo desactualizadas para saber quién sabe qué tecnología.</p>
                <p className="text-xs text-slate-300">• Audios de WhatsApp de clientes perdidos en chats personales.</p>
              </div>

              <div className="space-y-3 bg-purple-950/40 border border-purple-600/40 p-5 rounded-xl">
                <p className="font-semibold text-purple-300">✅ Con HiloSPM</p>
                <p className="text-xs text-slate-200">• Creas tareas por voz en 3 segundos mientras compilas.</p>
                <p className="text-xs text-slate-200">• Dailies automáticas y agendadas con enlace listo.</p>
                <p className="text-xs text-slate-200">• Matriz visual de stack tecnológico y carga horaria en tiempo real.</p>
                <p className="text-xs text-slate-200">• Conversión directa de audios a User Stories en el Kanban.</p>
              </div>
            </div>

            <div className="mt-8 text-center">
              <button
                onClick={onStart}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-purple-600 hover:bg-purple-500 rounded-xl transition-all shadow-md shadow-purple-900/40"
              >
                <span>Probar la experiencia interactiva</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="border-t border-purple-900/20 py-8 bg-[#0a0a10]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-purple-400" />
            <span className="font-semibold text-slate-400">HiloSPM</span>
            <span>· MVP para equipos ágiles</span>
          </div>
          <div>
            <span>Diseñado con pasión para pequeños equipos de software. Español.</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
