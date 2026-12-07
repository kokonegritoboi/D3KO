'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useEkoAudio } from '@/components/EkoAudioProvider';
import { DEKO_THEMES, useThemeLab } from '@/components/ThemeLabProvider';
import { dispatchSystemNotification } from '@/components/OrderReadyNotifier';
import {
  Bell,
  CheckCircle2,
  FlaskConical,
  Moon,
  Music2,
  RefreshCw,
  Square,
  Sun,
  Ticket,
  Upload,
  X,
  Zap,
} from 'lucide-react';

function readAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
      URL.revokeObjectURL(url);
      resolve(d);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    audio.src = url;
  });
}

export function TesterLabPanel() {
  const supabase = createClient();
  const pathname = usePathname();
  const { theme, mode, setTheme, setMode } = useThemeLab();
  const {
    setTicketsLocal,
    loopState,
    startSyncedLoop,
    stopSyncedLoop,
    resyncLoopNow,
  } = useEkoAudio();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [canUseTester, setCanUseTester] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    async function checkRole() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        if (alive) setCanUseTester(false);
        return;
      }
      const [{ data: miembro }, { data: staffRows }] = await Promise.all([
        supabase
          .from('miembros')
          .select('es_super_admin')
          .eq('auth_user_id', user.id)
          .maybeSingle(),
        supabase
          .from('staff')
          .select('id')
          .eq('auth_user_id', user.id)
          .eq('activo', true)
          .limit(1),
      ]);
      const allowed = Boolean(miembro?.es_super_admin) || Boolean(staffRows && staffRows.length > 0);
      if (alive) setCanUseTester(allowed);
    }
    checkRole();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      checkRole();
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [supabase]);
  const [notifPerm, setNotifPerm] = useState<string>('default');
  const [busy, setBusy] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPerm(Notification.permission);
    }
  }, [open]);

  const showMsg = (text: string) => {
    setMsg(text);
    window.setTimeout(() => setMsg(null), 4000);
  };

  const handleUploadLoopTrack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingAudio(true);
    try {
      const durationSec = await readAudioDuration(file);
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `eko-loop/${Date.now()}-${safeName}`;

      const { error: upErr } = await supabase.storage
        .from('eko-comercial')
        .upload(path, file, {
          cacheControl: '3600',
          upsert: true,
          contentType: file.type || 'audio/mpeg',
        });

      if (upErr) throw new Error(upErr.message);

      const { data: pub } = supabase.storage.from('eko-comercial').getPublicUrl(path);
      await startSyncedLoop(pub.publicUrl, file.name, durationSec);
      showMsg(`Loop sincronizado activo: ${file.name}`);
    } catch (err: unknown) {
      showMsg(err instanceof Error ? err.message : 'No se pudo subir el audio.');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleResumeLastLoop = async () => {
    if (!loopState?.track_url) return;
    setUploadingAudio(true);
    try {
      await startSyncedLoop(
        loopState.track_url,
        loopState.track_name || 'Pista en loop',
        loopState.duration_sec
      );
      showMsg(`Loop reactivado para todos: ${loopState.track_name || 'Pista'}`);
    } catch (err: unknown) {
      showMsg(err instanceof Error ? err.message : 'Error al reactivar loop.');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleStopLoop = async () => {
    setUploadingAudio(true);
    try {
      await stopSyncedLoop();
      showMsg('Loop detenido. EKO volvió a escuchar al DJ en vivo.');
    } catch (err: unknown) {
      showMsg(err instanceof Error ? err.message : 'Error al detener loop.');
    } finally {
      setUploadingAudio(false);
    }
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

  if (!canUseTester || pathname === '/login' || pathname === '/terminos' || pathname?.startsWith('/auth')) {
    return null;
  }

  const isWii = theme === 'tema-2';
  const isAura = theme === 'tema-3';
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
          borderRadius: (isWii || isAura) ? 9999 : 0,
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
              borderRadius: (isWii || isAura) ? 24 : 0,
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
                style={{ borderRadius: (isWii || isAura) ? 9999 : 0 }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {msg && (
              <p className="rounded border border-current/25 px-3 py-2 text-xs font-bold">
                {msg}
              </p>
            )}

            {/* 1. Audio en loop sincronizado (Respaldo Demo) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-65">
                  1. Canción en Loop Sincronizado (NTP)
                </p>
                {loopState?.active && (
                  <span className="inline-flex items-center gap-1 border border-[#6ABD45] px-1.5 py-0.5 text-[9px] font-extrabold text-[#6ABD45]">
                    ● EN LOOP
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg"
                onChange={handleUploadLoopTrack}
                className="hidden"
              />

              <button
                type="button"
                data-compact="true"
                disabled={uploadingAudio}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border px-3 text-xs font-extrabold"
                style={{
                  borderRadius: (isWii || isAura) ? 9999 : 0,
                  backgroundColor: isWii ? '#0095E0' : '#C9F72D',
                  color: isWii ? '#FFFFFF' : '#000000',
                  borderColor: 'currentColor',
                }}
              >
                <Upload className="h-4 w-4" />
                {uploadingAudio
                  ? 'Subiendo y sincronizando...'
                  : 'Subir canción y activar loop sync'}
              </button>

              {loopState?.track_name && (
                <div className="border border-current/25 px-3 py-2 text-[11px] space-y-2">
                  <div className="flex items-center gap-1.5 font-bold truncate">
                    <Music2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{loopState.track_name}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {loopState.active ? (
                      <>
                        <button
                          type="button"
                          data-compact="true"
                          disabled={uploadingAudio}
                          onClick={() => {
                            resyncLoopNow();
                            showMsg('Audio re-sincronizado al reloj NTP.');
                          }}
                          className="inline-flex min-h-[36px] items-center justify-center gap-1 border border-current/40 px-2 text-[11px] font-bold"
                          style={{ borderRadius: (isWii || isAura) ? 9999 : 0 }}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Re-sync
                        </button>
                        <button
                          type="button"
                          data-compact="true"
                          disabled={uploadingAudio}
                          onClick={handleStopLoop}
                          className="inline-flex min-h-[36px] items-center justify-center gap-1 border border-red-400/70 px-2 text-[11px] font-bold text-red-400"
                          style={{ borderRadius: (isWii || isAura) ? 9999 : 0 }}
                        >
                          <Square className="h-3 w-3" />
                          Detener loop
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        data-compact="true"
                        disabled={uploadingAudio}
                        onClick={handleResumeLastLoop}
                        className="col-span-2 inline-flex min-h-[36px] items-center justify-center gap-1.5 border border-current/40 px-2 text-[11px] font-bold"
                        style={{ borderRadius: (isWii || isAura) ? 9999 : 0 }}
                      >
                        <Music2 className="h-3.5 w-3.5" />
                        Reactivar esta canción en loop
                      </button>
                    )}
                  </div>
                </div>
              )}

              <p className="text-[10px] opacity-65">
                Todos los celulares en /eko escucharán esta pista repetida en loop al mismo segundo
                exacto (NTP). Si el casteo del DJ falla, esto garantiza la demo.
              </p>
            </div>

            {/* 2. Temas + Modo */}
            <div className="space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-65">
                2. Diseño y Modo
              </p>
              <div className="grid grid-cols-3 gap-2">
                {DEKO_THEMES.filter((t) => t.available).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    data-compact="true"
                    onClick={() => setTheme(t.id)}
                    className="min-h-[42px] px-3 text-xs font-extrabold border"
                    style={{
                      borderRadius: (isWii || isAura) ? 9999 : 0,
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
                    borderRadius: (isWii || isAura) ? 9999 : 0,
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
                    borderRadius: (isWii || isAura) ? 9999 : 0,
                    opacity: mode === 'dark' ? 1 : 0.6,
                    borderColor: 'currentColor',
                  }}
                >
                  <Moon className="h-3.5 w-3.5" />
                  Modo Oscuro
                </button>
              </div>
            </div>

            {/* 3. Acciones instantáneas sin esperar */}
            <div className="space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-65">
                3. Probar sin esperar
              </p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  data-compact="true"
                  disabled={busy}
                  onClick={giveTickets}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border px-3 text-xs font-extrabold"
                  style={{ borderRadius: (isWii || isAura) ? 9999 : 0, borderColor: 'currentColor' }}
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
                  style={{ borderRadius: (isWii || isAura) ? 9999 : 0, borderColor: 'currentColor' }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Marcar mi último pedido como LISTA (Realtime)
                </button>
              </div>
            </div>

            {/* 4. Notificaciones dentro y fuera de la app */}
            <div className="space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-65">
                4. Notificaciones (Permiso OS: {notifPerm})
              </p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  data-compact="true"
                  onClick={requestNotifPermission}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border px-3 text-xs font-extrabold"
                  style={{ borderRadius: (isWii || isAura) ? 9999 : 0, borderColor: 'currentColor' }}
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
                    style={{ borderRadius: (isWii || isAura) ? 9999 : 0, borderColor: 'currentColor' }}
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
                    style={{ borderRadius: (isWii || isAura) ? 9999 : 0, borderColor: 'currentColor' }}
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

            {/* 5. Atajos rápidos */}
            <div className="space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-widest opacity-65">
                5. Ir rápido a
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
                    style={{ borderRadius: (isWii || isAura) ? 9999 : 0 }}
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
