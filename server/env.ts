// Debe importarse antes que cualquier otro módulo del servidor: varios leen process.env al cargarse.
// AI Studio inyecta las variables en tiempo de ejecución; en local se leen de .env.local o .env.
import dotenv from 'dotenv';

dotenv.config({ path: ['.env.local', '.env'], quiet: true });
