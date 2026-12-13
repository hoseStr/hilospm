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
    <div className="min-h-screen bg-canvas text-ink flex flex-col justify-between">
      {/* Ambient background glow */}
      <div className="relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-brand/15 dark:bg-brand/25 blur-[120px] pointer-events-none rounded-full" />
        <div className="absolute top-48 right-10 w-[300px] h-[300px] bg-info-solid/10 dark:bg-brand/20 blur-[90px] pointer-events-none rounded-full" />

        {/* Hero Section */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-20 sm:pb-24 relative z-10">
          <div className="text-center max-w-3xl mx-auto">
            {/* Tagline kicker */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-soft border border-brand-line text-brand-ink text-xs font-semibold mb-6 shadow-inner">
              <Sparkles className="w-3.5 h-3.5 text-brand-ink" />
              <span>MVP de Gestión Ágil para Squads de Software</span>
            </div>

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-ink text-balance leading-tight mb-6">
              Cero burocracia digital, <br />
              <span className="bg-gradient-to-r from-brand-ink via-brand-ink to-brand-ink bg-clip-text text-transparent">
                puro código en producción.
              </span>
            </h1>

            {/* Value Proposition Phrase */}
            <p className="text-base sm:text-xl text-ink-2 leading-relaxed max-w-2xl mx-auto mb-10 text-balance font-normal">
              Centraliza y automatiza todo el flujo de tu equipo de desarrollo: 
              agendación de reuniones, repartición inteligente de tareas y sprints 
              gestionados por voz y requerimientos en audio.
            </p>

            {/* Call To Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 max-w-md mx-auto">
              <button
                onClick={onStart}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-on-brand bg-brand rounded-xl hover:bg-brand-hover transition-all shadow-lg hover:scale-[1.02] active:scale-[0.98] min-h-[48px]"
              >
                <span>Empezar con HiloSPM</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={onQuickDemo}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-medium text-ink bg-surface-2 hover:bg-surface-3 border border-brand-line rounded-xl transition-all min-h-[48px]"
              >
                <Zap className="w-4 h-4 text-brand-ink" />
                <span>Explorar Demo Directa</span>
              </button>
            </div>

            {/* Quick trust metrics */}
            <div className="flex items-center justify-center gap-4 sm:gap-8 mt-8 text-xs text-ink-3">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-brand-ink" />
                <span>Sin tarjeta de crédito</span>
              </div>
              <span className="text-ink">·</span>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-brand-ink" />
                <span>Listo desde el primer clic</span>
              </div>
              <span className="text-ink">·</span>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-brand-ink" />
                <span>Hecho para devs</span>
              </div>
            </div>
          </div>

          {/* Product Interface Showcase */}
          <div className="mt-14 max-w-5xl mx-auto">
            <div className="relative rounded-2xl p-1.5 sm:p-2 bg-gradient-to-b from-brand via-brand-soft to-transparent border border-brand-line shadow-2xl ">
              <div className="overflow-hidden rounded-xl bg-surface-2 relative min-h-[380px] sm:min-h-[460px] flex items-center justify-center">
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
                  <div className="w-full h-full p-6 bg-gradient-to-b from-surface to-canvas text-left">
                    <div className="flex items-center justify-between pb-4 border-b border-line mb-4">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-danger-solid" />
                        <div className="w-3 h-3 rounded-full bg-warning-solid" />
                        <div className="w-3 h-3 rounded-full bg-success-solid" />
                        <span className="text-xs font-mono text-brand-ink ml-2">HiloSPM · Sprint 14 Board</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono text-ink-3">
                        <span className="w-2 h-2 rounded-full bg-success-solid animate-pulse" />
                        <span>Agente de Voz: Listo</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                      <div className="bg-surface border border-line rounded-xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-ink-3 uppercase">
                          <span>Por Hacer</span>
                          <span className="text-brand-ink font-mono">5 pts</span>
                        </div>
                        <div className="bg-surface-3 p-3 rounded-lg border border-brand-line">
                          <p className="text-xs font-semibold text-ink">Migrar base de datos a Postgres 16</p>
                          <p className="text-[11px] text-ink-3 mt-1">Asignado a: Mateo</p>
                        </div>
                      </div>

                      <div className="bg-surface border border-line rounded-xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-brand-ink uppercase">
                          <span>En Progreso</span>
                          <span className="text-brand-ink font-mono">8 pts</span>
                        </div>
                        <div className="bg-surface-3 p-3 rounded-lg border border-brand shadow-sm">
                          <p className="text-xs font-semibold text-ink">Componente de entrada por voz</p>
                          <p className="text-[11px] text-ink-3 mt-1">Asignado a: Camila</p>
                        </div>
                      </div>

                      <div className="bg-surface border border-line rounded-xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-success uppercase">
                          <span>Completado</span>
                          <span className="text-success font-mono">5 pts</span>
                        </div>
                        <div className="bg-surface-3 p-3 rounded-lg border border-success-line">
                          <p className="text-xs font-semibold text-ink">Auditoría de tokens de autenticación</p>
                          <p className="text-[11px] text-ink-3 mt-1">Revisado por: Sofía</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Floating quick feature tags */}
                <div className="absolute bottom-4 left-4 right-4 sm:left-6 sm:right-auto bg-canvas backdrop-blur-md border border-brand-line rounded-xl p-3 sm:p-4 max-w-md shadow-xl z-20">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-brand border border-brand flex items-center justify-center text-brand-ink shrink-0">
                      <Mic className="w-5 h-5 text-brand-ink" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-ink">Comando de voz en vivo</p>
                      <p className="text-xs text-ink-3">"Asignar migración de base de datos a Mateo"</p>
                    </div>
                    <span className="ml-auto text-[10px] font-mono font-medium text-success bg-success-soft border border-success-line px-2 py-0.5 rounded">
                      Ejecutado
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Features Grid: The 4 Core Pillars */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-line">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold text-ink mb-3">
              ¿Por qué los pequeños equipos eligen HiloSPM?
            </h2>
            <p className="text-sm sm:text-base text-ink-3">
              Eliminamos los formularios engorrosos, los tableros lentos y las horas perdidas en organizar reuniones.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Pillar 1: Kanban Ágil */}
            <div className="bg-surface border border-line rounded-2xl p-6 hover:border-brand transition-all flex flex-col justify-between group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-brand-soft border border-brand-line flex items-center justify-center text-brand-ink mb-4 group-hover:scale-110 transition-transform">
                  <Kanban className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-ink mb-2">
                  Tablero Kanban por Sprints
                </h3>
                <p className="text-xs text-ink-3 leading-relaxed mb-4">
                  Visualiza el flujo de trabajo en 4 columnas. Modifica el backlog, asigna story points y gestiona sprints en segundos.
                </p>
              </div>
              <div className="text-xs text-brand-ink font-medium flex items-center gap-1">
                <span>Vista interactiva</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Pillar 2: Agente de Voz */}
            <div className="bg-surface border border-line rounded-2xl p-6 hover:border-brand transition-all flex flex-col justify-between group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-brand-soft border border-brand-line flex items-center justify-center text-brand-ink mb-4 group-hover:scale-110 transition-transform">
                  <Mic className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-ink mb-2">
                  Agente con Entrada por Voz
                </h3>
                <p className="text-xs text-ink-3 leading-relaxed mb-4">
                  Habla en lenguaje natural para asignar tareas, marcarlas como completadas o agendar la daily sin tocar el mouse.
                </p>
              </div>
              <div className="text-xs text-brand-ink font-medium flex items-center gap-1">
                <span>Web Speech API en vivo</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Pillar 3: Disponibilidad & Stack */}
            <div className="bg-surface border border-line rounded-2xl p-6 hover:border-brand transition-all flex flex-col justify-between group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-brand-soft border border-brand-line flex items-center justify-center text-brand-ink mb-4 group-hover:scale-110 transition-transform">
                  <Users className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-ink mb-2">
                  Disponibilidad & Tecnologías
                </h3>
                <p className="text-xs text-ink-3 leading-relaxed mb-4">
                  Registra horarios reales de disponibilidad y habilidades tecnológicas de cada programador. Previene sobrecargas.
                </p>
              </div>
              <div className="text-xs text-brand-ink font-medium flex items-center gap-1">
                <span>Balance de carga inteligente</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Pillar 4: Audio a Requerimientos */}
            <div className="bg-surface border border-line rounded-2xl p-6 hover:border-brand transition-all flex flex-col justify-between group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-brand-soft border border-brand-line flex items-center justify-center text-brand-ink mb-4 group-hover:scale-110 transition-transform">
                  <Layers className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-ink mb-2">
                  Audios a Requerimientos
                </h3>
                <p className="text-xs text-ink-3 leading-relaxed mb-4">
                  Pega o graba audios de clientes y reuniones. Extráelos en User Stories y expórtalos al backlog con un solo clic.
                </p>
              </div>
              <div className="text-xs text-brand-ink font-medium flex items-center gap-1">
                <span>Extracción instantánea</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
        </section>

        {/* Comparison Callout: Con Burocracia vs Con HiloSPM */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="rounded-2xl bg-gradient-to-r from-brand-soft to-brand-soft border border-brand-line p-6 sm:p-10">
            <h3 className="text-xl sm:text-2xl font-bold text-ink mb-6 text-center">
              Dile adiós a la burocracia de los softwares tradicionales
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="space-y-3 bg-danger-soft border border-danger-line p-5 rounded-xl">
                <p className="font-semibold text-danger">❌ La burocracia habitual</p>
                <p className="text-xs text-ink-2">• Llenar 12 campos obligatorios solo para reportar un bug.</p>
                <p className="text-xs text-ink-2">• Dailies de 45 minutos donde nadie recuerda qué hizo ayer.</p>
                <p className="text-xs text-ink-2">• Hojas de cálculo desactualizadas para saber quién sabe qué tecnología.</p>
                <p className="text-xs text-ink-2">• Audios de WhatsApp de clientes perdidos en chats personales.</p>
              </div>

              <div className="space-y-3 bg-brand-soft border border-brand p-5 rounded-xl">
                <p className="font-semibold text-brand-ink">✅ Con HiloSPM</p>
                <p className="text-xs text-ink">• Creas tareas por voz en 3 segundos mientras compilas.</p>
                <p className="text-xs text-ink">• Dailies automáticas y agendadas con enlace listo.</p>
                <p className="text-xs text-ink">• Matriz visual de stack tecnológico y carga horaria en tiempo real.</p>
                <p className="text-xs text-ink">• Conversión directa de audios a User Stories en el Kanban.</p>
              </div>
            </div>

            <div className="mt-8 text-center">
              <button
                onClick={onStart}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-on-brand bg-brand hover:bg-brand-hover rounded-xl transition-all shadow-md "
              >
                <span>Probar la experiencia interactiva</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="border-t border-line py-8 bg-canvas">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-4">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-brand-ink" />
            <span className="font-semibold text-ink-3">HiloSPM</span>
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
