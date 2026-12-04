'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { BellRing, X, ArrowRight } from 'lucide-react';

interface ReadyAlert {
  id: string;
  codigo: string;
  tipoEntrega: string;
}

function playOrderReadyChime() {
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
    [587.33, 880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.12, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.35);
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
  const [alert, setAlert] = useState<ReadyAlert | null>(null);
  const notifiedIdsRef = useRef<Set<string>>(new Set());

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
            if (
              next?.id &&
              next.estado === 'LISTA' &&
              prev?.estado !== 'LISTA' &&
              !notifiedIdsRef.current.has(next.id)
            ) {
              notifiedIdsRef.current.add(next.id);
              const codigo = next.codigo_retiro || 'TU PEDIDO';
              setAlert({
                id: next.id,
                codigo,
                tipoEntrega: next.tipo_entrega || 'BARRA',
              });
              playOrderReadyChime();

              if (
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                try {
                  new Notification('¡Tu pedido D3KO está listo!', {
                    body: `Pasa a barra a recoger tu orden ${codigo}.`,
                  });
                } catch {
                  // ignore
                }
              }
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
  }, [supabase]);

  if (!alert) return null;

  return (
    <div className="fixed left-1/2 top-4 z-[60] w-[min(94vw,440px)] -translate-x-1/2 rounded-2xl border-2 border-[#C9F72D] bg-[#04140A]/95 p-4 shadow-[0_0_32px_rgba(201,247,45,0.45)] backdrop-blur-md deko-card-pop">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#C9F72D] text-black">
            <BellRing className="h-5 w-5 animate-bounce" />
          </div>
          <div className="space-y-1">
            <p className="text-[10px] font-extrabold tracking-[0.2em] text-[#C9F72D]">
              [ ¡PEDIDO LISTO PARA RECOGER! ]
            </p>
            <p className="disp text-lg text-[#EBF1FF] leading-tight">
              Orden {alert.codigo}
            </p>
            <p className="text-xs text-[#EBF1FF]/80">
              {alert.tipoEntrega === 'MESA'
                ? 'Tu pedido ya salió de barra rumbo a tu mesa.'
                : 'Pasa directo a barra y muestra tu código de retiro.'}
            </p>
            <div className="pt-1">
              <Link
                href="/"
                onClick={() => setAlert(null)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#C9F72D] px-3.5 py-2 text-xs font-bold uppercase text-black"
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
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#EBF1FF] hover:bg-white/20"
          aria-label="Cerrar aviso"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
