import { useCallback, useEffect, useState } from 'react';

/** Preferencia de tema: claro, oscuro o la del sistema operativo. */
export type ThemePreference = 'claro' | 'oscuro' | 'sistema';

// Fuera del prefijo de storage.ts, que borra las claves de versiones antiguas.
const KEY = 'hilospm-tema';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

function readPreference(): ThemePreference {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'claro' || v === 'oscuro' || v === 'sistema' ? v : 'sistema';
  } catch {
    return 'sistema';
  }
}

function apply(pref: ThemePreference) {
  const dark = pref === 'oscuro' || (pref === 'sistema' && media().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

/** Tema actual y cómo cambiarlo. Con "sistema" sigue los cambios del sistema operativo en vivo. */
export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(readPreference);

  useEffect(() => {
    apply(preference);
    if (preference !== 'sistema') return;
    const mq = media();
    const onChange = () => apply('sistema');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  const setTheme = useCallback((pref: ThemePreference) => {
    try {
      window.localStorage.setItem(KEY, pref);
    } catch {
      // almacenamiento bloqueado: el cambio dura hasta recargar
    }
    setPreference(pref);
  }, []);

  return { preference, setTheme };
}
