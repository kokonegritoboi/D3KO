'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { DEKO_THEMES, useThemeLab } from '@/components/ThemeLabProvider';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  GlassWater,
  Headphones,
  LogIn,
  LogOut,
  Moon,
  Shield,
  Sun,
  Spade,
  User,
} from 'lucide-react';

export function DekoNav() {
  const pathname = usePathname();
  const { theme, mode, setTheme, toggleMode } = useThemeLab();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [hayEventoActivo, setHayEventoActivo] = useState(true);

  useEffect(() => {
    const supabase = createClient();

    supabase
      .from('eventos')
      .select('id')
      .eq('estado', 'ACTIVO')
      .limit(1)
      .then(({ data }) => {
        setHayEventoActivo(Boolean(data && data.length > 0));
      });

    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) {
        setUserEmail(null);
        setIsSuperAdmin(false);
        setIsStaff(false);
        return;
      }
      setUserEmail(user.email || null);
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
      setIsSuperAdmin(Boolean(miembro?.es_super_admin));
      setIsStaff(Boolean(staffRows && staffRows.length > 0));
    });
  }, [pathname]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--deko-sidebar-w',
      collapsed ? '72px' : '232px'
    );
  }, [collapsed]);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUserEmail(null);
    setIsSuperAdmin(false);
    setIsStaff(false);
    router.push('/login');
    router.refresh();
  }

  const leftAction = hayEventoActivo
    ? { href: '/eko', label: 'EKO', icon: Headphones }
    : { href: '/karta', label: 'KARTA', icon: Spade };

  const desktopItems = [
    { href: '/', label: 'PEDIR', code: '01', icon: GlassWater, show: true },
    { href: '/eko', label: 'EKO_AUDIO', code: '02', icon: Headphones, show: hayEventoActivo },
    { href: '/karta', label: 'KARTA', code: '03', icon: Spade, show: true },
    { href: '/boleto', label: 'PERFIL_QR', code: '04', icon: User, show: true },
    { href: '/panel', label: 'OPERACION', code: '05', icon: Shield, show: isStaff || isSuperAdmin },
    { href: '/admin', label: 'SYS_ADMIN', code: '06', icon: Crown, show: isSuperAdmin },
  ].filter((i) => i.show);

  const isPedirActive = pathname === '/' || pathname === '/pedir';
  const LeftIcon = leftAction.icon;

  return (
    <>
      {/* TOP BAR TERMINAL (Móvil) */}
      <header className="sticky top-0 z-40 border-b-2 border-[#067432] bg-[#020804]/95 md:hidden">
        <div className="flex items-center justify-between bg-[#067432] px-3 py-1 text-[10px] font-bold tracking-widest text-black">
          <span>D3KO_OS // TERMINAL_V2.4</span>
          <span>{hayEventoActivo ? 'SYS:LIVE' : 'SYS:KARTA'}</span>
        </div>
        <div className="flex items-center justify-between px-3 py-2">
          <Link href="/" className="flex items-center gap-2">
            <span className="disp text-base text-[#6ABD45]">[D3KO]</span>
            <span className="border border-[#067432] bg-[#067432]/20 px-1.5 py-0.5 text-[9px] font-bold tracking-widest text-[#C9F72D]">
              {hayEventoActivo ? '■ ON_AIR' : '■ IDLE'}
            </span>
          </Link>
          <div className="flex items-center gap-1.5">
            {DEKO_THEMES.filter((t) => t.available).map((t) => (
              <button
                key={t.id}
                type="button"
                data-compact="true"
                onClick={() => setTheme(t.id)}
                className={`border px-2 py-1 text-[10px] font-bold tracking-wider ${
                  theme === t.id
                    ? 'border-[#C9F72D] bg-[#C9F72D] text-black'
                    : 'border-[#067432] text-[#EBF1FF]/80'
                }`}
                title={`Cambiar a ${t.label} (${t.subtitle})`}
              >
                {t.shortLabel}
              </button>
            ))}
            <button
              type="button"
              data-compact="true"
              onClick={toggleMode}
              className="border border-[#067432] p-1.5 text-[#EBF1FF]/85"
              aria-label={mode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={mode === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            >
              {mode === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            {(isStaff || isSuperAdmin) && (
              <Link
                href="/panel"
                className={`border px-2 py-1 text-[10px] font-bold tracking-wider ${
                  pathname.startsWith('/panel')
                    ? 'border-[#6ABD45] bg-[#6ABD45] text-black'
                    : 'border-[#067432] text-[#6ABD45]'
                }`}
              >
                [STAFF]
              </Link>
            )}
            {isSuperAdmin && (
              <Link
                href="/admin"
                className={`border px-2 py-1 text-[10px] font-bold tracking-wider ${
                  pathname.startsWith('/admin')
                    ? 'border-[#C9F72D] bg-[#C9F72D] text-black'
                    : 'border-[#C9F72D]/60 text-[#C9F72D]'
                }`}
              >
                [ADM]
              </Link>
            )}
            {userEmail ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="border border-[#067432] px-2 py-1 text-[10px] font-bold text-[#EBF1FF]/80 hover:border-[#BD9945] hover:text-[#BD9945]"
                aria-label="Cerrar sesión"
              >
                [X]
              </button>
            ) : (
              <Link
                href="/login"
                className="border border-[#6ABD45] bg-[#6ABD45]/15 px-2 py-1 text-[10px] font-bold text-[#6ABD45]"
              >
                [LOGIN]
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* SIDEBAR TERMINAL IZQUIERDA (Desktop y Tablet md+) */}
      <aside
        className={`fixed left-0 top-0 z-40 hidden h-[100dvh] flex-col justify-between border-r-2 border-[#067432] bg-[#020804]/98 transition-all duration-150 md:flex ${
          collapsed ? 'w-[72px]' : 'w-[232px]'
        }`}
      >
        <div>
          {/* Barra superior invertida estilo mainframe */}
          <div className="flex items-center justify-between border-b border-[#067432] bg-[#067432] px-2.5 py-1.5 text-[10px] font-bold tracking-widest text-black">
            {!collapsed ? <span>ACCESS // D3KO_OS</span> : <span>D3</span>}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="border border-black/40 bg-black/20 p-0.5 text-black hover:bg-black hover:text-[#6ABD45]"
              aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
            >
              {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
          </div>

          {/* Identidad + telemetría */}
          <div className="border-b border-[#067432]/70 px-3 py-3">
            <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#6ABD45] bg-[#067432]/20 text-xs font-bold text-[#6ABD45]">
                D3
              </span>
              {!collapsed && (
                <div className="leading-tight">
                  <p className="disp text-sm text-[#EBF1FF]">
                    D3KO<span className="deko-cursor" />
                  </p>
                  <p className="text-[9px] tracking-widest text-[#6ABD45]">
                    {hayEventoActivo ? 'STATUS: EVENTO_OK' : 'STATUS: MODO_KARTA'}
                  </p>
                </div>
              )}
            </Link>
          </div>

          {/* Índice de módulos */}
          <nav className="p-2 space-y-1">
            {!collapsed && (
              <p className="px-2 py-1 text-[9px] font-bold tracking-widest text-[#6ABD45]/70">
                --- INDEX_MODULES ---
              </p>
            )}
            {desktopItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/'
                  ? isPedirActive
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const isAcid = item.href === '/eko' || item.href === '/karta' || item.href === '/admin';
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={`flex items-center gap-2.5 border px-2.5 py-2 text-[11px] font-bold tracking-widest transition ${
                    active
                      ? isAcid
                        ? 'border-[#C9F72D] bg-[#C9F72D] text-black'
                        : 'border-[#6ABD45] bg-[#6ABD45] text-black'
                      : 'border-[#067432]/40 bg-[#030B06] text-[#EBF1FF]/80 hover:border-[#6ABD45] hover:bg-[#067432]/25 hover:text-[#C9F72D]'
                  } ${collapsed ? 'justify-center px-0' : ''}`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && (
                    <span className="flex flex-1 items-center justify-between">
                      <span>{active ? `> ${item.label}` : item.label}</span>
                      <span className={`text-[9px] ${active ? 'text-black/70' : 'text-[#6ABD45]/60'}`}>
                        {item.code}
                      </span>
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-[#067432] p-2 space-y-2">
          {/* Selector de Tema + Modo Claro/Oscuro */}
          <div className={`flex ${collapsed ? 'flex-col' : 'items-center'} gap-1.5`}>
            {DEKO_THEMES.filter((t) => t.available).map((t) => (
              <button
                key={t.id}
                type="button"
                data-compact="true"
                onClick={() => setTheme(t.id)}
                className={`flex-1 border px-2 py-1.5 text-[10px] font-bold tracking-wider transition ${
                  theme === t.id
                    ? 'border-[#C9F72D] bg-[#C9F72D] text-black'
                    : 'border-[#067432]/60 bg-[#030B06] text-[#EBF1FF]/80 hover:border-[#6ABD45]'
                }`}
                title={`${t.label} · ${t.subtitle}`}
              >
                {t.shortLabel}
              </button>
            ))}
            <button
              type="button"
              data-compact="true"
              onClick={toggleMode}
              className="flex items-center justify-center border border-[#067432]/60 bg-[#030B06] p-1.5 text-[#EBF1FF]/85 hover:border-[#C9F72D]"
              aria-label={mode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={mode === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            >
              {mode === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
          {!collapsed && userEmail && (
            <p className="mb-1.5 truncate px-1 text-[9px] tracking-wider text-[#6ABD45]/70">
              USR: {userEmail}
            </p>
          )}
          {userEmail ? (
            <button
              type="button"
              onClick={handleSignOut}
              className={`flex w-full items-center gap-2.5 border border-[#067432] bg-[#030B06] px-2.5 py-2 text-[11px] font-bold tracking-widest text-[#EBF1FF]/80 hover:border-[#BD9945] hover:bg-[#BD9945]/15 hover:text-[#BD9945] ${
                collapsed ? 'justify-center px-0' : ''
              }`}
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>[LOGOUT]</span>}
            </button>
          ) : (
            <Link
              href="/login"
              className={`flex w-full items-center gap-2.5 border border-[#6ABD45] bg-[#6ABD45]/15 px-2.5 py-2 text-[11px] font-bold tracking-widest text-[#6ABD45] hover:bg-[#6ABD45] hover:text-black ${
                collapsed ? 'justify-center px-0' : ''
              }`}
            >
              <LogIn className="h-4 w-4 shrink-0" />
              {!collapsed && <span>[LOGIN]</span>}
            </Link>
          )}
        </div>
      </aside>

      {/* BOTTOM FUNCTION-KEY DOCK MÓVIL (estilo teclas CRT inferiores: EKO/KARTA | PEDIR | PERFIL) */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-3 border-t-2 border-[#067432] bg-[#020804]/98 md:hidden">
        <Link
          href={leftAction.href}
          className={`flex flex-col items-center justify-center gap-1 border-r border-[#067432]/70 py-2.5 text-[10px] font-bold tracking-widest transition ${
            pathname === leftAction.href
              ? 'bg-[#C9F72D] text-black'
              : 'text-[#6ABD45] hover:bg-[#067432]/20'
          }`}
        >
          <LeftIcon className="h-4 w-4" />
          <span>[{leftAction.label}]</span>
        </Link>

        <Link
          href="/"
          className={`flex flex-col items-center justify-center gap-1 border-r border-[#067432]/70 py-2.5 text-[10px] font-bold tracking-widest transition ${
            isPedirActive
              ? 'bg-[#6ABD45] text-black'
              : 'bg-[#067432]/30 text-[#EBF1FF] hover:bg-[#6ABD45]/25'
          }`}
          aria-label="Pedir"
        >
          <GlassWater className="h-4 w-4" />
          <span>[PEDIR]</span>
        </Link>

        <Link
          href="/boleto"
          className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-bold tracking-widest transition ${
            pathname === '/boleto'
              ? 'bg-[#6ABD45] text-black'
              : 'text-[#6ABD45] hover:bg-[#067432]/20'
          }`}
        >
          <User className="h-4 w-4" />
          <span>[PERFIL]</span>
        </Link>
      </nav>
    </>
  );
}
