'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useEkoAudio } from '@/components/EkoAudioProvider';
import { DEKO_THEMES, useThemeLab } from '@/components/ThemeLabProvider';
import { dispatchSystemNotification } from '@/components/OrderReadyNotifier';
import { Bell, CheckCircle2, FlaskConical, Moon, Sun, Ticket, X, Zap } from 'lucide-react';

export function TesterLabPanel() {
  const supabase = createClient();
  const { theme, mode, setTheme, setMode } = useThemeLab();
  const { setTicketsLocal } = useEkoAudio();

  const [open, setOpen] = useState(false);
  const [notifPerm, setNotifPerm] = useState<string>('default');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPerm(Notification.permission);
    }
  }, [open]);

  const showMsg = (text: string) => {
    setMsg(text);
    window.setTimeout(() => setMsg(null), 3500);
  };

  const requestNotifPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showMsg('Este navegador no soporta notificaciones del sistema.');
      return;
    }
    const res = await Notification.requestPermission();
    setNotifPerm(res);
    if (res === 'granted') {
      await dispatchSystemNotification(
        'D3KO · Avisos activados',
        'Ahora recibirás alertas aunque salgas de la app o bloquees el cel.',
        '/'
      );
      showMsg('Permiso concedido. Envié una notificación de prueba.');
    } else {
      showMsg(`Permiso actual: ${res}. Revisa ajustes del navegador.`);
    }
  };

  const triggerInstantTest = () => {
    window.dispatchEvent(
      new CustomEvent('d3ko-test-order-ready', {
        detail: { codigo: 'BAR-TEST9', tipoEntrega: 'BARRA' },
      })
    );
    showMsg('Alerta enviada (banner + sonido + OS).');
  };

  const triggerDelayedTest = () => {
    if (countdown !== null) return;
    setCountdown(5);
    showMsg('Sal de la app o cambia de pestaña: sonará en 5 s...');
    let left = 5;
    const id = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        window.clearInterval(id);
        setCountdown(null);
        window.dispatchEvent(
          new CustomEvent('d3ko-test-order-ready', {
            detail: { codigo: 'BAR-BG005', tipoEntrega: 'BARRA' },
          })
        );
      } else {
        setCountdown(left);
      }
    }, 1000);
  };

  const giveTickets = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc('tester_dar_tickets_eko', { p_cantidad: 3 });
    setBusy(false);
    if (error) {
      showMsg(error.message);
      return;
    }
    const nextTickets = Number((data as { tickets_ruleta?: number })?.tickets_ruleta ?? 0);
    setTicketsLocal(nextTickets);
    showMsg(`+3 tickets agregados (total: ${nextTickets}).`);
  };

  const markLastOrderReady = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc('tester_marcar_ultima_orden_lista');
    setBusy(false);
    if (error) {
      showMsg(error.message);
      return;
    }
    const code = (data as { codigo_retiro?: string })?.codigo_retiro || '';
    showMsg(`Orden ${code} marcada como LISTA en Realtime.`);
  };

  const isWii = theme === 'tema-2';
  const isLight = mode === 'light';

  return (
    <>
      {/* Botón flotante discreto para abrir el Panel Tester */}
      <button
        type="button"
        data-compact="true"
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-20 right-3 z-50 md:bottom-5 md:right-5 inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-extrabold tracking-wider shadow-lg"
        style={{
          borderRadius: isWii ? 9999 : 0,
          backgroundColor: isWii ? '#0095E0' : isLight ? '#10182B' : '#C9F72D',
          color: isWii ? '#FFFFFF' : isLight ? '#F8F9F5' : '#000000',
          border: `2px solid ${isWii ? '#FFFFFF' : isLight ? '#06632B' : '#067432'}`,
        }}
        title="Abrir panel temporal de pruebas"
      >
        <FlaskConical className="h-3.5 w-3.5" />
        <span>TESTER</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/70 p-3"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[85dvh] overflow-y-auto p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            style={{
              borderRadius: isWii ? 24 : 0,
              backgroundColor: isLight ? '#F8F9F5' : isWii ? '#131F32' : '#040D07',
              color: isLight ? '#10182B' : '#EDF4FC',
              border: `2px solid ${isWii ? '#34B6F4' : isLight ? '#10182B' : '#C9F72D'}`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4" />
                <span className="text-xs font-extrabold tracking-widest uppercase">
                  PANEL TESTER (TEMPORAL)
                </span>
              </div>
              <button
                type="button"
                data-compact="true"
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 items-center justify-center border border-current/25"
                style={{ borderRadius: isWii ? 9999 : 0 }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {msg && (
              <p className="rounded border border-current/25 px-3 py-2 text-xs font-bold">
                {msg}
              </p>
            )}

            {/* 1. Temas + Modo */}
            <div className="space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-65">
                1. Diseño y Modo
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DEKO_THEMES.filter((t) => t.available).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    data-compact="true"
                    onClick={() => setTheme(t.id)}
                    className="min-h-[42px] px-3 text-xs font-extrabold border"
                    style={{
                      borderRadius: isWii ? 9999 : 0,
                      backgroundColor:
                        theme === t.id ? (isWii ? '#0095E0' : '#C9F72D') : 'transparent',
                      color:
                        theme === t.id ? (isWii ? '#FFFFFF' : '#000000') : 'inherit',
                      borderColor: 'currentColor',
                    }}
                  >
                    {t.shortLabel}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-compact="true"
                  onClick={() => setMode('light')}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 border px-3 text-xs font-bold"
                  style={{
                    borderRadius: isWii ? 9999 : 0,
                    opacity: mode === 'light' ? 1 : 0.6,
                    borderColor: 'currentColor',
                  }}
                >
                  <Sun className="h-3.5 w-3.5" />
                  Modo Claro
                </button>
                <button
                  type="button"
                  data-compact="true"
                  onClick={() => setMode('dark')}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 border px-3 text-xs font-bold"
                  style={{
                    borderRadius: isWii ? 9999 : 0,
                    opacity: mode === 'dark' ? 1 : 0.6,
                    borderColor: 'currentColor',
                  }}
                >
                  <Moon className="h-3.5 w-3.5" />
                  Modo Oscuro
                </button>
              </div>
            </div>

            {/* 2. Acciones instantáneas sin esperar */}
            <div className="space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-65">
                2. Probar sin esperar
              </p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  data-compact="true"
                  disabled={busy}
                  onClick={giveTickets}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border px-3 text-xs font-extrabold"
                  style={{ borderRadius: isWii ? 9999 : 0, borderColor: 'currentColor' }}
                >
                  <Ticket className="h-4 w-4" />
                  +3 Tickets de ruleta al instante
                </button>
                <button
                  type="button"
                  data-compact="true"
                  disabled={busy}
                  onClick={markLastOrderReady}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border px-3 text-xs font-extrabold"
                  style={{ borderRadius: isWii ? 9999 : 0, borderColor: 'currentColor' }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Marcar mi último pedido como LISTA (Realtime)
                </button>
              </div>
            </div>

            {/* 3. Notificaciones dentro y fuera de la app */}
            <div className="space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-65">
                3. Notificaciones (Permiso OS: {notifPerm})
              </p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  data-compact="true"
                  onClick={requestNotifPermission}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border px-3 text-xs font-extrabold"
                  style={{ borderRadius: isWii ? 9999 : 0, borderColor: 'currentColor' }}
                >
                  <Bell className="h-4 w-4" />
                  Activar avisos fuera de la app
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-compact="true"
                    onClick={triggerInstantTest}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1 border px-2 text-xs font-bold"
                    style={{ borderRadius: isWii ? 9999 : 0, borderColor: 'currentColor' }}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Probar ya
                  </button>
                  <button
                    type="button"
                    data-compact="true"
                    disabled={countdown !== null}
                    onClick={triggerDelayedTest}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1 border px-2 text-xs font-bold"
                    style={{ borderRadius: isWii ? 9999 : 0, borderColor: 'currentColor' }}
                  >
                    {countdown !== null ? `En ${countdown}s...` : 'Probar en 5s'}
                  </button>
                </div>
              </div>
              <p className="text-[10px] opacity-65">
                En iPhone (iOS), las notificaciones fuera del navegador requieren tocar Compartir →
                &quot;Agregar a pantalla de inicio&quot;. En Android/PC funcionan directo.
              </p>
            </div>

            {/* 4. Atajos rápidos */}
            <div className="space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-65">
                4. Ir rápido a
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { href: '/', label: 'Pedir' },
                  { href: '/eko', label: 'EKO / Ruleta' },
                  { href: '/boleto', label: 'Perfil QR' },
                  { href: '/karta', label: 'Karta' },
                  { href: '/panel', label: 'Barra' },
                  { href: '/dj/emitir', label: 'DJ Emitir' },
                ].map((lnk) => (
                  <Link
                    key={lnk.href}
                    href={lnk.href}
                    onClick={() => setOpen(false)}
                    className="border border-current/30 px-2.5 py-1.5 text-[11px] font-bold"
                    style={{ borderRadius: isWii ? 9999 : 0 }}
                  >
                    {lnk.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
