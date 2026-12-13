/** Transcripciones de ejemplo para probar el levantamiento de requerimientos. Los datos demo viven en server/seed.ts. */
export const SAMPLE_AUDIO_NOTES = [
  {
    id: 'sample-audio-1',
    title: 'Audio cliente: Módulo de Facturación y Comprobantes Electrónicos',
    duration: '01:42 min',
    audioSimulatedUrl: 'audio-facturacion.mp3',
    transcript: 'Hola equipo, les resumo lo que habló gerencia hoy: necesitamos urgente el módulo para emitir facturas electrónicas en formato PDF y XML. El cliente debe poder ingresar su NIT o cédula, calcular el IVA del 19% automáticamente, enviar copia al correo del comprador y almacenar el histórico en una tabla con estados "Emitida", "Anulada" y "Pendiente DIAN". Los reportes mensuales en Excel son para la fase 2 pero la emisión debe estar lista en el próximo sprint.',
  },
  {
    id: 'sample-audio-2',
    title: 'Audio CTO: Migración a Microservicios y Caché con Redis',
    duration: '02:15 min',
    audioSimulatedUrl: 'audio-redis-cache.mp3',
    transcript: 'Revisamos los picos de tráfico del fin de semana y la base de datos se saturó con las búsquedas frecuentes de productos. Necesitamos implementar una capa de caché con Redis para las consultas de catálogo con un TTL de 15 minutos, e invalidar la caché cada vez que el panel administrativo actualice el stock. Además, necesitamos un worker en segundo plano para procesar imágenes pesadas sin bloquear el hilo principal de Node.',
  },
  {
    id: 'sample-audio-3',
    title: 'Audio Lead: Onboarding de Desarrolladores y Autenticación con Google',
    duration: '00:58 min',
    audioSimulatedUrl: 'audio-onboarding.mp3',
    transcript: 'Para reducir la fricción de entrada de nuevos programadores y clientes, queremos que puedan iniciar sesión con Google Workspace en un solo clic. Si el correo pertenece al dominio corporativo, se le asigna rol Developer automáticamente con acceso a los repositorios, y si es externo queda en rol Viewer hasta aprobación.',
  },
];
