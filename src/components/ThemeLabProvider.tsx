'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export type DekoThemeId = 'tema-1' | 'tema-2' | 'tema-3';

export interface ThemeMeta {
  id: DekoThemeId;
  label: string;
  subtitle: string;
  available: boolean;
}

export const DEKO_THEMES: ThemeMeta[] = [
  {
    id: 'tema-1',
    label: 'TEMA 1',
    subtitle: 'DITHER HALFTONE × WIN95',
    available: true,
  },
  {
    id: 'tema-2',
    label: 'TEMA 2',
    subtitle: 'PRÓXIMAMENTE',
    available: false,
  },
  {
    id: 'tema-3',
    label: 'TEMA 3',
    subtitle: 'PRÓXIMAMENTE',
    available: false,
  },
];

interface ThemeLabContextValue {
  theme: DekoThemeId;
  setTheme: (next: DekoThemeId) => void;
  trackInteraction: (eventType: string, targetLabel?: string) => void;
}

const ThemeLabContext = createContext<ThemeLabContextValue>({
  theme: 'tema-1',
  setTheme: () => {},
  trackInteraction: () => {},
});

export function useThemeLab() {
  return useContext(ThemeLabContext);
}

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'ssr';
  try {
    const existing = window.sessionStorage.getItem('d3ko-fieldtest-sid');
    if (existing) return existing;
    const sid = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem('d3ko-fieldtest-sid', sid);
    return sid;
  } catch {
    return `s_${Date.now().toString(36)}`;
  }
}

export function ThemeLabProvider({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const pathname = usePathname() || '/';
  const [theme, setThemeState] = useState<DekoThemeId>('tema-1');
  const userIdRef = useRef<string | null>(null);
  const lastClickAtRef = useRef<number>(0);

  // Carga tema activo (URL ?tema= o localStorage; por defecto tema-1)
  useEffect(() => {
    let initial: DekoThemeId = 'tema-1';
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get('tema') as DekoThemeId | null;
      const saved = window.localStorage.getItem('d3ko-active-theme') as DekoThemeId | null;
      const candidate = fromUrl || saved;
      if (candidate && DEKO_THEMES.some((t) => t.id === candidate && t.available)) {
        initial = candidate;
      }
    } catch {
      // ignore
    }
    setThemeState(initial);
    document.documentElement.setAttribute('data-theme', initial);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      userIdRef.current = data.user?.id ?? null;
    });
  }, [supabase]);

  const setTheme = useCallback((next: DekoThemeId) => {
    if (!DEKO_THEMES.some((t) => t.id === next && t.available)) return;
    setThemeState(next);
    document.documentElement.setAttribute('data-theme', next);
    try {
      window.localStorage.setItem('d3ko-active-theme', next);
    } catch {
      // ignore
    }
  }, []);

  const trackInteraction = useCallback(
    (eventType: string, targetLabel?: string) => {
      const sessionId = getOrCreateSessionId();
      supabase
        .from('theme_interactions')
        .insert({
          theme_id: theme,
          event_type: eventType,
          path: pathname,
          target_label: targetLabel ? targetLabel.slice(0, 64) : null,
          session_id: sessionId,
          auth_user_id: userIdRef.current,
        })
        .then(() => {});
    },
    [supabase, theme, pathname]
  );

  // Registra vistas de pantalla por tema automáticamente
  useEffect(() => {
    trackInteraction('page_view', pathname);
  }, [pathname, theme, trackInteraction]);

  // Registra clics en botones y enlaces para medir interacciones reales por tema
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const now = Date.now();
      if (now - lastClickAtRef.current < 250) return;
      const el = (e.target as HTMLElement | null)?.closest('button, a, [role="button"]');
      if (!el) return;
      lastClickAtRef.current = now;
      const label = (el.getAttribute('aria-label') || el.textContent || el.tagName)
        .replace(/\s+/g, ' ')
        .trim();
      trackInteraction('click', label || el.tagName);
    };

    document.addEventListener('click', onClick, { passive: true });
    return () => document.removeEventListener('click', onClick);
  }, [trackInteraction]);

  return (
    <ThemeLabContext.Provider value={{ theme, setTheme, trackInteraction }}>
      {children}
    </ThemeLabContext.Provider>
  );
}
