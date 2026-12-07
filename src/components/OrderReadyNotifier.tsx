'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useThemeLab } from '@/components/ThemeLabProvider';
import { BellRing, X, ArrowRight } from 'lucide-react';

interface ReadyAlert {
  id: string;
  codigo: string;
  tipoEntrega: string;
}

export async function dispatchSystemNotification(title: string, body: string, url = '/') {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/logo.svg',
          badge: '/logo.svg',
          tag: `d3ko-order-${Date.now()}`,
          requireInteraction: true,
          data: { url },
        });
        return true;
      }
    }
  } catch {
    // fallback below
  }

  try {
    const n = new Notification(title, { body, icon: '/logo.svg' });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

function playOrderReadyChime(isWii: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if ('vibrate' in navigator) {
      navigator.vibrate([220, 90, 220, 90, 300]);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = isWii ? [587.33, 880, 1174.66] : [523.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isWii ? 'sine' : 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(isWii ? 0.11 : 0.06, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.36);
    });
    window.setTimeout(() => ctx.close().catch(() => {}), 900);
  } catch {
    // ignore
  }
}

export function OrderReadyNotifier() {
  const supabase = createClient();
  const { theme, mode } = useThemeLab();
  const [alert, setAlert] = useState<ReadyAlert | null>(null);
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const isWii = theme === 'tema-2';
  const isAura = theme === 'tema-3';
  const isLight = mode === 'light';

  // Registra el Service Worker para notificaciones reales fuera de la app (Android/Desktop/iOS PWA)
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  const triggerReadyAlert = useCallback(
    (id: string, codigo: string, tipoEntrega: string, force = false) => {
      if (!force && notifiedIdsRef.current.has(id)) return;
      notifiedIdsRef.current.add(id);

      setAlert({ id, codigo, tipoEntrega });
      playOrderReadyChime(isWii);

      const body =
        tipoEntrega === 'MESA'
          ? `Tu orden ${codigo} ya salió de barra rumbo a tu mesa.`
          : `Tu orden ${codigo} está lista. Pasa a barra con tu código.`;
      dispatchSystemNotification('¡Tu pedido D3KO está listo!', body, '/');
    },
    [isWii]
  );

  // Escucha eventos del panel Tester temporal
  useEffect(() => {
    const onTestEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ codigo?: string; tipoEntrega?: string }>).detail;
      triggerReadyAlert(
        `test-${Date.now()}`,
        detail?.codigo || 'BAR-TEST1',
        detail?.tipoEntrega || 'BARRA',
        true
      );
    };
    window.addEventListener('d3ko-test-order-ready', onTestEvent);
    return () => window.removeEventListener('d3ko-test-order-ready', onTestEvent);
  }, [triggerReadyAlert]);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let active = true;

    async function setup() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !active) return;

      channel = supabase
        .channel(`user-order-ready-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'ordenes',
            filter: `auth_user_id=eq.${user.id}`,
          },
          (payload) => {
            const next = payload.new as {
              id?: string;
              estado?: string;
              codigo_retiro?: string;
              tipo_entrega?: string;
            };
            const prev = payload.old as { estado?: string };
            if (next?.id && next.estado === 'LISTA' && prev?.estado !== 'LISTA') {
              triggerReadyAlert(
                next.id,
                next.codigo_retiro || 'TU PEDIDO',
                next.tipo_entrega || 'BARRA'
              );
            }
          }
        )
        .subscribe();
    }

    setup();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [supabase, triggerReadyAlert]);

  if (!alert) return null;

  // Estilos 100% acordes al tema y modo activo (Terminal Oscuro/Claro y Wii Claro/Oscuro)
  const containerStyle: React.CSSProperties = isAura
    ? isLight
      ? {
          borderRadius: 24,
          background:
            'radial-gradient(120% 90% at 0% 0%, rgba(16,185,129,0.18), transparent 60%), rgba(255,255,255,0.92)',
          border: '1px solid rgba(15, 23, 42, 0.12)',
          color: '#0E1117',
          boxShadow: '0 18px 42px rgba(15, 23, 42, 0.14)',
          backdropFilter: 'blur(20px)',
        }
      : {
          borderRadius: 24,
          background:
            'radial-gradient(120% 90% at 0% 0%, rgba(16,185,129,0.28), transparent 60%), radial-gradient(90% 90% at 100% 100%, rgba(34,211,238,0.22), transparent 60%), rgba(11,13,18,0.92)',
          border: '1px solid rgba(52, 211, 153, 0.45)',
          color: '#F4F7FB',
          boxShadow: '0 20px 48px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255,255,255,0.18)',
          backdropFilter: 'blur(20px)',
        }
    : isWii
    ? isLight
      ? {
          borderRadius: 24,
          background: 'linear-gradient(180deg, #FFFFFF 0%, #EAF4FD 100%)',
          border: '3px solid #34B6F4',
          color: '#2B3645',
          boxShadow: '0 12px 32px rgba(0, 149, 224, 0.28), inset 0 2px 0 #FFFFFF',
        }
      : {
          borderRadius: 24,
          background: 'linear-gradient(180deg, #1B2D45 0%, #0F1B2C 100%)',
          border: '3px solid #38BDF8',
          color: '#EDF4FC',
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.65), 0 0 0 3px rgba(56, 189, 248, 0.2)',
        }
    : isLight
      ? {
          borderRadius: 0,
          backgroundColor: '#F8F9F5',
          border: '2px solid #10182B',
          borderTop: '5px solid #06632B',
          color: '#10182B',
          boxShadow: '5px 5px 0px #10182B',
        }
      : {
          borderRadius: 0,
          backgroundColor: '#041208',
          border: '2px solid #C9F72D',
          borderTop: '5px solid #C9F72D',
          color: '#EBF1FF',
          boxShadow: '5px 5px 0px #067432',
        };

  const badgeBg = isAura ? '#10B981' : isWii ? '#0095E0' : isLight ? '#10182B' : '#C9F72D';
  const badgeColor = isAura ? '#03070A' : isWii ? '#FFFFFF' : isLight ? '#F8F9F5' : '#000000';
  const accentColor = isAura ? (isLight ? '#047857' : '#34D399') : isWii ? (isLight ? '#0082C8' : '#38BDF8') : isLight ? '#06632B' : '#C9F72D';

  return (
    <div
      className="fixed left-1/2 top-4 z-[70] w-[min(94vw,440px)] -translate-x-1/2 p-4 deko-card-pop"
      style={containerStyle}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center"
            style={{
              backgroundColor: badgeBg,
              color: badgeColor,
              borderRadius: (isWii || isAura) ? 9999 : 0,
            }}
          >
            <BellRing className="h-5 w-5 animate-bounce" />
          </div>
          <div className="space-y-1">
            <p
              className="text-[10px] font-extrabold tracking-[0.18em] uppercase"
              style={{ color: accentColor }}
            >
              {(isWii || isAura) ? '¡Pedido listo para recoger!' : '[ ¡PEDIDO LISTO PARA RECOGER! ]'}
            </p>
            <p className="disp text-lg leading-tight font-extrabold">
              Orden {alert.codigo}
            </p>
            <p className="text-xs opacity-80">
              {alert.tipoEntrega === 'MESA'
                ? 'Tu pedido ya salió de barra rumbo a tu mesa.'
                : 'Pasa directo a barra y muestra tu código de retiro.'}
            </p>
            <div className="pt-1.5">
              <Link
                href="/"
                onClick={() => setAlert(null)}
                className="inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs font-extrabold uppercase"
                style={{
                  backgroundColor: badgeBg,
                  color: badgeColor,
                  borderRadius: (isWii || isAura) ? 9999 : 0,
                }}
              >
                Ver mi código
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
        <button
          type="button"
          data-compact="true"
          onClick={() => setAlert(null)}
          className="flex h-9 w-9 shrink-0 items-center justify-center border border-current/25 opacity-80 hover:opacity-100"
          style={{ borderRadius: isWii ? 9999 : 0 }}
          aria-label="Cerrar aviso"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
