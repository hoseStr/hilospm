import { ExtractionResult, ExtractedRequirement } from '../types';
import { defaultDefinitionOfDone } from './planning';

type Template = Omit<ExtractedRequirement, 'definitionOfDone'>;

/**
 * Plantillas de respaldo para cuando el servidor no tiene GEMINI_API_KEY.
 * Elige la plantilla por palabras clave; no analiza el texto de verdad.
 */
export function extractRequirementsLocally(transcript: string): ExtractionResult {
  const lower = transcript.toLowerCase();

  let projectTitle = 'Módulo Ágil de Facturación & Cumplimiento';
  let techStack = ['PostgreSQL', 'Node.js / TypeScript', 'PDFKit', 'XML Signer'];
  let requirements: Template[] = [
    {
      id: 'req-1',
      title: 'Emisión de Factura Electrónica en PDF y XML',
      userStory: 'Como comprador, quiero descargar mi factura en formato PDF y XML firmado para poder reportar mis gastos contables.',
      acceptanceCriteria: [
        'Dado que el pago fue aprobado, el sistema genera el XML conforme a las especificaciones fiscales.',
        'Dado que el XML es válido, se compila la representación gráfica en PDF con código QR.',
        'Se envía una copia al correo electrónico registrado del cliente.',
      ],
      suggestedPoints: 5,
      area: 'Backend',
      tags: ['Node.js', 'PDFKit', 'Nodemailer'],
    },
    {
      id: 'req-2',
      title: 'Cálculo Dinámico de Impuestos (IVA 19%) y Validación de NIT',
      userStory: 'Como administrador financiero, quiero que el sistema valide el NIT del comprador y calcule el 19% de IVA para evitar discrepancias contables.',
      acceptanceCriteria: [
        'Dado un número de documento, el algoritmo verifica el dígito de verificación.',
        'Se desglosa subtotal, valor de impuestos y total final con redondeo exacto.',
      ],
      suggestedPoints: 3,
      area: 'Backend',
      tags: ['TypeScript', 'Jest'],
    },
    {
      id: 'req-3',
      title: 'Historial de Transacciones con Estados de Emisión',
      userStory: 'Como operador de soporte, quiero ver una tabla con estados "Emitida", "Anulada" y "Pendiente" para atender reclamaciones rápidamente.',
      acceptanceCriteria: [
        'Permite filtrar por rango de fechas y estado fiscal.',
        'Dispone de paginación y búsqueda por número consecutivo.',
      ],
      suggestedPoints: 3,
      area: 'Frontend',
      tags: ['React', 'Tailwind CSS'],
    },
  ];

  if (lower.includes('redis') || lower.includes('microservicio') || lower.includes('tráfico')) {
    projectTitle = 'Optimización de Alto Tráfico con Redis & Background Workers';
    techStack = ['Redis', 'Go / Node.js', 'Docker', 'BullMQ / RabbitMQ'];
    requirements = [
      {
        id: 'req-1',
        title: 'Capa de Caché en Memoria con Redis para Catálogo de Productos',
        userStory: 'Como usuario que navega la tienda, quiero que las consultas de catálogo carguen en menos de 100ms mediante caché en memoria.',
        acceptanceCriteria: [
          'Dado un request a /api/productos, si existe en Redis se retorna de inmediato con TTL de 15 min.',
          'Si el producto sufre modificación en el panel admin, se invalida la clave correspondiente en Redis.',
        ],
        suggestedPoints: 5,
        area: 'Backend',
        tags: ['Redis', 'Go', 'Docker'],
      },
      {
        id: 'req-2',
        title: 'Worker en Segundo Plano para Procesamiento Asíncrono de Imágenes',
        userStory: 'Como vendedor, quiero subir imágenes de alta resolución sin bloquear la navegación ni saturar la API principal.',
        acceptanceCriteria: [
          'La subida de archivos delega el redimensionamiento a una cola asíncrona.',
          'El estado del asset se actualiza vía websocket al terminar la compresión.',
        ],
        suggestedPoints: 5,
        area: 'Backend',
        tags: ['BullMQ', 'Sharp', 'S3'],
      },
    ];
  } else if (lower.includes('onboarding') || lower.includes('google') || lower.includes('calendario')) {
    projectTitle = 'Autenticación Social & Sincronización de Workspace';
    techStack = ['OAuth 2.0', 'Google APIs', 'React', 'TypeScript'];
    requirements = [
      {
        id: 'req-1',
        title: 'Inicio de Sesión con Google Workspace en 1 Clic',
        userStory: 'Como desarrollador, quiero ingresar con mi cuenta Google para no tener que memorizar contraseñas adicionales.',
        acceptanceCriteria: [
          'Dado un correo con dominio corporativo, se asigna rol Developer automáticamente.',
          'Si el usuario es externo, se crea en estado Viewer a la espera de autorización.',
        ],
        suggestedPoints: 3,
        area: 'Backend',
        tags: ['OAuth 2.0', 'JWT'],
      },
      {
        id: 'req-2',
        title: 'Recordatorios Automatizados de Dailies en Google Calendar',
        userStory: 'Como Scrum Master, quiero que las reuniones agendadas sincronicen recordatorios automáticos 10 minutos antes.',
        acceptanceCriteria: [
          'Genera el evento con enlace de Google Meet incorporado.',
          'Envía invitaciones a los asistentes seleccionados del squad.',
        ],
        suggestedPoints: 3,
        area: 'Backend',
        tags: ['Google Calendar API', 'Node.js'],
      },
    ];
  }

  return {
    transcript,
    projectTitle,
    summary:
      'Resultado de ejemplo generado sin IA: el servidor no tiene GEMINI_API_KEY configurada, así que se eligió la plantilla más parecida por palabras clave.',
    techStack,
    requirements: requirements.map((r) => ({ ...r, definitionOfDone: defaultDefinitionOfDone(r.area) })),
    source: 'local',
  };
}
