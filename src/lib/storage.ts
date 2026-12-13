import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

/** Cambia este número si cambia la forma de los datos guardados: se descartan los antiguos. */
const SCHEMA_VERSION = 3; // v3: los datos viven en el servidor; aquí solo el proyecto seleccionado.
const PREFIX = `hilospm:v${SCHEMA_VERSION}:`;

// Limpia lo que guardaban versiones anteriores (tareas, miembros, sesión simulada...).
try {
  Object.keys(window.localStorage)
    .filter((k) => k.startsWith('hilospm:') && !k.startsWith(PREFIX))
    .forEach((k) => window.localStorage.removeItem(k));
} catch {
  // almacenamiento bloqueado: nada que limpiar
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/**
 * useState que se guarda en localStorage, así los datos sobreviven a una recarga.
 * Si el navegador bloquea el almacenamiento, funciona como un useState normal.
 */
export function usePersistentState<T>(key: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() =>
    read(key, typeof initial === 'function' ? (initial as () => T)() : initial)
  );
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Cuota llena o almacenamiento bloqueado: seguimos en memoria.
    }
  }, [key, value]);

  return [value, setValue];
}

/** Exporta todos los datos de la app como un archivo JSON descargable. */
export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
