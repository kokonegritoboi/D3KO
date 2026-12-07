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
  Spade,
  Sun,
  User,
} from 'lucide-react';

export function DekoNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, mode, setTheme, toggleMode } = useThemeLab();
  const [collapsed, setCollapsed] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [hayEventoActivo, setHayEventoActivo] = useState(true);
  const [clockText, setClockText] = useState('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      setClockText(`${hh}:${mm}`);
    };
    updateClock();
    const id = window.setInterval(updateClock, 20000);
    return () => window.clearInterval(id);
  }, []);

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
      collapsed ? '76px' : '236px'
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

  if (pathname === '/login' || pathname === '/terminos' || pathname?.startsWith('/auth')) {
    return null;
  }

  const isWii = theme === 'tema-2';
  const isAura = theme === 'tema-3';
  const leftAction = hayEventoActivo
    ? { href: '/eko', label: isWii ? 'EKO' : 'EKO', icon: Headphones }
    : { href: '/karta', label: (isWii || isAura) ? 'Karta' : 'KARTA', icon: Spade };

  const desktopItems = [
    { href: '/', label: (isWii || isAura) ? 'Pedir' : 'PEDIR', code: '01', icon: GlassWater, show: true },
    { href: '/eko', label: (isWii || isAura) ? 'EKO Audio' : 'EKO_AUDIO', code: '02', icon: Headphones, show: hayEventoActivo },
    { href: '/karta', label: (isWii || isAura) ? 'Karta' : 'KARTA', code: '03', icon: Spade, show: true },
    { href: '/boleto', label: (isWii || isAura) ? 'Perfil QR' : 'PERFIL_QR', code: '04', icon: User, show: true },
    { href: '/panel', label: (isWii || isAura) ? 'Operación' : 'OPERACION', code: '05', icon: Shield, show: isStaff || isSuperAdmin },
    { href: '/admin', label: (isWii || isAura) ? 'Admin' : 'SYS_ADMIN', code: '06', icon: Crown, show: isSuperAdmin },
  ].filter((i) => i.show);

  const isPedirActive = pathname === '/' || pathname === '/pedir';
  const LeftIcon = leftAction.icon;

  if (isAura) {
    return (
      <>
        {/* Top bar móvil estilo Aura OS Fluid Island */}
        <header className="sticky top-2 z-40 mx-2.5 mt-2 rounded-2xl aura-island md:hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <Link href="/" className="flex items-center gap-2 shrink-0">
              <img src="/logo.svg" alt="D3KO" className="h-7 w-7 rounded-lg shrink-0" />
              <div className="leading-none">
                <span className="text-sm font-extrabold tracking-tight">D3KO</span>
                <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />
              </div>
            </Link>

            <div className="flex items-center gap-1">
              {DEKO_THEMES.filter((t) => t.available).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-compact="true"
                  onClick={() => setTheme(t.id)}
                  className={`aura-pill px-2 py-1 text-[10px] font-bold ${
                    theme === t.id ? 'aura-pill-active' : ''
                  }`}
                >
                  {t.shortLabel}
                </button>
              ))}
              <button
                type="button"
                data-compact="true"
                onClick={toggleMode}
                className="aura-pill flex h-7 w-7 items-center justify-center"
                title={mode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                aria-label="Cambiar modo claro u oscuro"
              >
                {mode === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              </button>
              {userEmail ? (
                <button
                  type="button"
                  data-compact="true"
                  onClick={handleSignOut}
                  className="aura-pill flex h-7 w-7 items-center justify-center"
                  title="Cerrar sesión"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              ) : (
                <Link href="/login" className="aura-pill aura-pill-active px-2.5 py-1 text-[10px] font-bold">
                  Entrar
                </Link>
              )}
            </div>
          </div>
        </header>

        {/* Sidebar flotante escritorio estilo Aura OS */}
        <aside
          className={`fixed left-3 top-3 bottom-3 z-40 hidden md:flex md:flex-col md:justify-between rounded-[26px] aura-island transition-all duration-300 ${
            collapsed ? 'w-[76px]' : 'w-[220px]'
          }`}
        >
          <div className="p-3 space-y-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
                <img src="/logo.svg" alt="D3KO" className="h-9 w-9 rounded-xl shrink-0" />
                {!collapsed && (
                  <div className="leading-tight">
                    <p className="text-base font-extrabold tracking-tight">D3KO</p>
                    <p className="text-[10px] font-semibold opacity-60">
                      {hayEventoActivo ? 'Aura · En vivo' : 'Aura · Karta'}
                    </p>
                  </div>
                )}
              </Link>
              <button
                type="button"
                data-compact="true"
                onClick={() => setCollapsed((v) => !v)}
                className="aura-pill flex h-7 w-7 shrink-0 items-center justify-center"
                aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
              >
                {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
              </button>
            </div>

            <nav className="space-y-1.5">
              {desktopItems.map((item) => {
                const Icon = item.icon;
                const active = item.href === '/' ? isPedirActive : Boolean(pathname?.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition-all ${
                      collapsed ? 'justify-center px-0' : ''
                    } ${
                      active
                        ? 'aura-pill-active font-extrabold'
                        : 'opacity-80 hover:opacity-100 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="p-3 space-y-2.5 border-t border-current/10">
            {!collapsed && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest opacity-60 px-1">
                  <span>Diseño</span>
                  <button
                    type="button"
                    data-compact="true"
                    onClick={toggleMode}
                    className="aura-pill inline-flex items-center gap-1 px-2 py-0.5 text-[10px]"
                  >
                    {mode === 'dark' ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}
                    <span>{mode === 'dark' ? 'Oscuro' : 'Claro'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {DEKO_THEMES.filter((t) => t.available).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      data-compact="true"
                      onClick={() => setTheme(t.id)}
                      className={`aura-pill py-1.5 text-[10px] font-bold ${
                        theme === t.id ? 'aura-pill-active' : ''
                      }`}
                    >
                      {t.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {userEmail ? (
              <button
                type="button"
                data-compact="true"
                onClick={handleSignOut}
                className={`aura-pill flex w-full items-center justify-center gap-2 py-2 text-xs font-bold ${
                  collapsed ? 'px-0' : 'px-3'
                }`}
              >
                <LogOut className="h-4 w-4 shrink-0" />
                {!collapsed && <span>Cerrar sesión</span>}
              </button>
            ) : (
              <Link
                href="/login"
                className={`aura-pill aura-pill-active flex w-full items-center justify-center gap-2 py-2 text-xs font-bold ${
                  collapsed ? 'px-0' : 'px-3'
                }`}
              >
                <LogIn className="h-4 w-4 shrink-0" />
                {!collapsed && <span>Entrar</span>}
              </Link>
            )}
          </div>
        </aside>

        {/* Dock inferior flotante móvil estilo Aura OS */}
        <nav className="fixed bottom-3 left-3 right-3 z-40 rounded-full aura-island px-2 py-1.5 md:hidden">
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { href: leftAction.href, label: leftAction.label, icon: leftAction.icon },
              { href: '/', label: 'Pedir', icon: GlassWater },
              { href: '/boleto', label: 'Perfil', icon: User },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = tab.href === '/' ? isPedirActive : Boolean(pathname?.startsWith(tab.href));
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition-all ${
                    active ? 'aura-pill-active' : 'opacity-75'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </>
    );
  }

  if (isWii) {
    return (
      <>
        {/* WII TOP BAR (Móvil) */}
        <header className="wii-chrome-top sticky top-0 z-40 md:hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2.5">
            <Link href="/" className="flex items-center gap-2 shrink-0">
              <img src="/logo.svg" alt="D3KO" className="h-7 w-7 rounded-lg shrink-0" />
              <span className="wii-logo-pill">D3KO</span>
              {clockText && (
                <span className="wii-clock text-xs font-extrabold tracking-widest opacity-70">
                  {clockText}
                </span>
              )}
            </Link>

            <div className="flex items-center gap-1.5">
              {DEKO_THEMES.filter((t) => t.available).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-compact="true"
                  onClick={() => setTheme(t.id)}
                  className={`wii-pill-btn px-2.5 py-1 text-[11px] font-bold ${
                    theme === t.id ? 'wii-pill-active' : ''
                  }`}
                >
                  {t.shortLabel}
                </button>
              ))}
              <button
                type="button"
                data-compact="true"
                onClick={toggleMode}
                className="wii-round-btn h-8 w-8"
                aria-label={mode === 'dark' ? 'Modo claro' : 'Modo oscuro'}
              >
                {mode === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              </button>
              {(isStaff || isSuperAdmin) && (
                <Link
                  href="/panel"
                  className={`wii-pill-btn px-2.5 py-1 text-[11px] font-bold ${
                    pathname.startsWith('/panel') ? 'wii-pill-active' : ''
                  }`}
                >
                  Staff
                </Link>
              )}
              {isSuperAdmin && (
                <Link
                  href="/admin"
                  className={`wii-pill-btn px-2.5 py-1 text-[11px] font-bold ${
                    pathname.startsWith('/admin') ? 'wii-pill-active' : ''
                  }`}
                >
                  Adm
                </Link>
              )}
              {userEmail ? (
                <button
                  type="button"
                  data-compact="true"
                  onClick={handleSignOut}
                  className="wii-round-btn h-8 w-8"
                  aria-label="Cerrar sesión"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              ) : (
                <Link href="/login" className="wii-pill-btn wii-pill-active px-2.5 py-1 text-[11px] font-bold">
                  Entrar
                </Link>
              )}
            </div>
          </div>
        </header>

        {/* WII CHANNEL SIDEBAR (Desktop md+) */}
        <aside
          className={`wii-chrome-side fixed left-0 top-0 z-40 hidden h-[100dvh] flex-col justify-between transition-all duration-150 md:flex ${
            collapsed ? 'w-[76px]' : 'w-[236px]'
          }`}
        >
          <div>
            <div className="flex items-center justify-between border-b-2 border-[#34B6F4]/50 px-3 py-3.5">
              <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
                <img src="/logo.svg" alt="D3KO" className="h-9 w-9 rounded-xl shrink-0 shadow-sm" />
                {!collapsed && (
                  <div className="leading-tight">
                    <p className="text-base font-extrabold tracking-tight">D3KO</p>
                    <p className="text-[11px] font-semibold opacity-65">
                      {hayEventoActivo ? 'Canal en vivo' : 'Modo Karta'}
                    </p>
                  </div>
                )}
              </Link>
              <button
                type="button"
                data-compact="true"
                onClick={() => setCollapsed((v) => !v)}
                className="wii-round-btn h-8 w-8 shrink-0"
                aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
              >
                {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
            </div>

            <nav className="p-3 space-y-2">
              {desktopItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/'
                    ? isPedirActive
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    className={`wii-channel-nav flex items-center gap-3 px-3.5 py-2.5 text-sm font-bold transition ${
                      active ? 'wii-channel-nav-active' : ''
                    } ${collapsed ? 'justify-center px-0' : ''}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span>{item.label}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="border-t-2 border-[#34B6F4]/40 p-3 space-y-2.5">
            {!collapsed && clockText && (
              <p className="wii-clock text-center text-lg font-extrabold tracking-[0.22em] opacity-60">
                {clockText}
              </p>
            )}
            <div className={`flex ${collapsed ? 'flex-col items-center' : 'items-center'} gap-1.5`}>
              {DEKO_THEMES.filter((t) => t.available).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-compact="true"
                  onClick={() => setTheme(t.id)}
                  className={`wii-pill-btn flex-1 px-2.5 py-1.5 text-xs font-bold ${
                    theme === t.id ? 'wii-pill-active' : ''
                  }`}
                >
                  {t.shortLabel}
                </button>
              ))}
              <button
                type="button"
                data-compact="true"
                onClick={toggleMode}
                className="wii-round-btn h-8 w-8 shrink-0"
                aria-label={mode === 'dark' ? 'Modo claro' : 'Modo oscuro'}
              >
                {mode === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
            </div>
            {userEmail ? (
              <button
                type="button"
                data-compact="true"
                onClick={handleSignOut}
                className="wii-pill-btn flex w-full items-center justify-center gap-2 px-3 py-2 text-xs font-bold"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                {!collapsed && <span>Cerrar sesión</span>}
              </button>
            ) : (
              <Link
                href="/login"
                className="wii-pill-btn wii-pill-active flex w-full items-center justify-center gap-2 px-3 py-2 text-xs font-bold"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                {!collapsed && <span>Iniciar sesión</span>}
              </Link>
            )}
          </div>
        </aside>

        {/* WII BOTTOM DOCK MÓVIL (estilo botones redondos Wii Menu + línea cyan) */}
        <nav className="wii-chrome-bottom fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around px-4 py-2 md:hidden">
          <Link
            href={leftAction.href}
            className={`wii-dock-orb ${pathname === leftAction.href ? 'wii-dock-orb-active' : ''}`}
          >
            <LeftIcon className="h-4 w-4" />
            <span>{leftAction.label}</span>
          </Link>

          <Link
            href="/"
            className={`wii-dock-orb wii-dock-orb-main ${isPedirActive ? 'wii-dock-orb-active' : ''}`}
            aria-label="Pedir"
          >
            <GlassWater className="h-5 w-5" />
            <span>Pedir</span>
          </Link>

          <Link
            href="/boleto"
            className={`wii-dock-orb ${pathname === '/boleto' ? 'wii-dock-orb-active' : ''}`}
          >
            <User className="h-4 w-4" />
            <span>Perfil</span>
          </Link>
        </nav>
      </>
    );
  }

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
            <img src="/logo.svg" alt="D3KO" className="h-6 w-6 shrink-0" />
            <span className="disp text-base text-[#6ABD45]">[D3KO]</span>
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
                title={`Cambiar a ${t.label}`}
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
            >
              {mode === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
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
                data-compact="true"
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
          collapsed ? 'w-[76px]' : 'w-[236px]'
        }`}
      >
        <div>
          <div className="flex items-center justify-between border-b border-[#067432] bg-[#067432] px-2.5 py-1.5 text-[10px] font-bold tracking-widest text-black">
            {!collapsed ? <span>ACCESS // D3KO_OS</span> : <span>D3</span>}
            <button
              type="button"
              data-compact="true"
              onClick={() => setCollapsed((v) => !v)}
              className="border border-black/40 bg-black/20 p-0.5 text-black hover:bg-black hover:text-[#6ABD45]"
              aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
            >
              {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
          </div>

          <div className="border-b border-[#067432]/70 px-3 py-3">
            <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
              <img src="/logo.svg" alt="D3KO" className="h-8 w-8 shrink-0 border border-[#6ABD45]" />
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
            >
              {mode === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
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
              data-compact="true"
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

      {/* BOTTOM FUNCTION-KEY DOCK MÓVIL */}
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
