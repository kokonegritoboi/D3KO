'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export type DekoThemeId = 'tema-1' | 'tema-2' | 'tema-3';
export type ColorMode = 'dark' | 'light';

export interface ThemeMeta {
  id: DekoThemeId;
  shortLabel: string;
  label: string;
  subtitle: string;
  defaultMode: ColorMode;
  available: boolean;
}

export const DEKO_THEMES: ThemeMeta[] = [
  {
    id: 'tema-1',
    shortLabel: 'Terminal',
    label: 'TERMINAL',
    subtitle: 'DITHER × WIN95',
    defaultMode: 'dark',
    available: true,
  },
  {
    id: 'tema-2',
    shortLabel: 'Wii',
    label: 'WII',
    subtitle: 'CONSOLA WII',
    defaultMode: 'light',
    available: true,
  },
  {
    id: 'tema-3',
    shortLabel: 'Aura',
    label: 'AURA OS',
    subtitle: 'CHROMATIC GLASS',
    defaultMode: 'dark',
    available: true,
  },
];

interface ThemeLabContextValue {
  theme: DekoThemeId;
  mode: ColorMode;
  setTheme: (next: DekoThemeId) => void;
  setMode: (next: ColorMode) => void;
  toggleMode: () => void;
  trackInteraction: (eventType: string, targetLabel?: string) => void;
}

const ThemeLabContext = createContext<ThemeLabContextValue>({
  theme: 'tema-1',
  mode: 'dark',
  setTheme: () => {},
  setMode: () => {},
  toggleMode: () => {},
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
  const [mode, setModeState] = useState<ColorMode>('dark');
  const userIdRef = useRef<string | null>(null);
  const lastClickAtRef = useRef<number>(0);

  useEffect(() => {
    let initialTheme: DekoThemeId = 'tema-1';
    let initialMode: ColorMode = 'dark';
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get('tema') as DekoThemeId | null;
      const savedTheme = window.localStorage.getItem('d3ko-active-theme') as DekoThemeId | null;
      const candidate = fromUrl || savedTheme;
      const matched = DEKO_THEMES.find((t) => t.id === candidate && t.available);
      if (matched) {
        initialTheme = matched.id;
        initialMode = matched.defaultMode;
      }

      const modeUrl = params.get('modo') as ColorMode | null;
      const savedMode = window.localStorage.getItem(`d3ko-mode-${initialTheme}`) as ColorMode | null;
      if (modeUrl === 'light' || modeUrl === 'dark') {
        initialMode = modeUrl;
      } else if (savedMode === 'light' || savedMode === 'dark') {
        initialMode = savedMode;
      }
    } catch {
      // ignore
    }
    setThemeState(initialTheme);
    setModeState(initialMode);
    document.documentElement.setAttribute('data-theme', initialTheme);
    document.documentElement.setAttribute('data-mode', initialMode);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-mode', mode);
  }, [theme, mode]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      userIdRef.current = data.user?.id ?? null;
    });
  }, [supabase]);

  const setTheme = useCallback((next: DekoThemeId) => {
    const meta = DEKO_THEMES.find((t) => t.id === next && t.available);
    if (!meta) return;
    setThemeState(next);
    let nextMode: ColorMode = meta.defaultMode;
    try {
      window.localStorage.setItem('d3ko-active-theme', next);
      const savedForTheme = window.localStorage.getItem(`d3ko-mode-${next}`) as ColorMode | null;
      if (savedForTheme === 'light' || savedForTheme === 'dark') {
        nextMode = savedForTheme;
      }
    } catch {
      // ignore
    }
    setModeState(nextMode);
    document.documentElement.setAttribute('data-theme', next);
    document.documentElement.setAttribute('data-mode', nextMode);
  }, []);

  const setMode = useCallback(
    (next: ColorMode) => {
      setModeState(next);
      document.documentElement.setAttribute('data-mode', next);
      try {
        window.localStorage.setItem(`d3ko-mode-${theme}`, next);
      } catch {
        // ignore
      }
    },
    [theme]
  );

  const toggleMode = useCallback(() => {
    setMode(mode === 'dark' ? 'light' : 'dark');
  }, [mode, setMode]);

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

  useEffect(() => {
    trackInteraction('page_view', pathname);
  }, [pathname, theme, trackInteraction]);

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
    <ThemeLabContext.Provider value={{ theme, mode, setTheme, setMode, toggleMode, trackInteraction }}>
      {children}
    </ThemeLabContext.Provider>
  );
}
