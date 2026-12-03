'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  GlassWater,
  Headphones,
  LogIn,
  LogOut,
  Shield,
  Spade,
  User,
} from 'lucide-react';

export function DekoNav() {
  const pathname = usePathname();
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
      collapsed ? '76px' : '228px'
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
    ? { href: '/eko', label: 'EKO', icon: Headphones, accent: '#C9F72D' }
    : { href: '/karta', label: 'KARTA', icon: Spade, accent: '#C9F72D' };

  const desktopItems = [
    { href: '/', label: 'PEDIR', icon: GlassWater, show: true },
    { href: '/eko', label: 'EKO', icon: Headphones, show: hayEventoActivo },
    { href: '/karta', label: 'KARTA', icon: Spade, show: true },
    { href: '/boleto', label: 'PERFIL', icon: User, show: true },
    { href: '/panel', label: 'OPERACIÓN', icon: Shield, show: isStaff || isSuperAdmin },
    { href: '/admin', label: 'CONTROL', icon: Crown, show: isSuperAdmin },
  ].filter((i) => i.show);

  const isPedirActive = pathname === '/' || pathname === '/pedir';
  const LeftIcon = leftAction.icon;

  return (
    <>
      {/* TOP COMPACT BAR (Móvil: solo marca + acceso rápido Staff/Admin/Login) */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-[#067432]/60 bg-black/95 px-4 py-3 backdrop-blur md:hidden">
        <Link href="/" className="flex items-center gap-2">
          <span className="disp text-lg tracking-tight text-[#EBF1FF]">D3KO</span>
          <span className="rounded border border-[#067432] bg-[#067432]/20 px-1.5 py-0.5 text-[9px] font-bold tracking-widest text-[#6ABD45]">
            {hayEventoActivo ? 'LIVE' : 'OFF'}
          </span>
        </Link>
        <div className="flex items-center gap-2">
          {(isStaff || isSuperAdmin) && (
            <Link
              href="/panel"
              className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold tracking-wider ${
                pathname.startsWith('/panel')
                  ? 'border-[#6ABD45] bg-[#6ABD45] text-black'
                  : 'border-[#067432] text-[#6ABD45]'
              }`}
            >
              STAFF
            </Link>
          )}
          {isSuperAdmin && (
            <Link
              href="/admin"
              className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold tracking-wider ${
                pathname.startsWith('/admin')
                  ? 'border-[#C9F72D] bg-[#C9F72D] text-black'
                  : 'border-[#C9F72D]/50 text-[#C9F72D]'
              }`}
            >
              ADMIN
            </Link>
          )}
          {userEmail ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-lg border border-white/20 p-1.5 text-[#EBF1FF]/70"
              aria-label="Cerrar sesión"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          ) : (
            <Link
              href="/login"
              className="rounded-lg border border-[#6ABD45]/60 px-2.5 py-1 text-[10px] font-bold text-[#6ABD45]"
            >
              ENTRAR
            </Link>
          )}
        </div>
      </header>

      {/* SIDEBAR DESPLEGABLE IZQUIERDA (Desktop y Tablet md+) */}
      <aside
        className={`fixed left-0 top-0 z-40 hidden h-[100dvh] flex-col justify-between border-r border-[#067432]/70 bg-[#050806]/95 p-3 backdrop-blur transition-all duration-200 md:flex ${
          collapsed ? 'w-[76px]' : 'w-[228px]'
        }`}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#067432]/50 pb-3">
            <Link href="/" className="flex items-center gap-2 overflow-hidden">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#6ABD45] bg-[#6ABD45]/15 disp text-xs text-[#6ABD45]">
                D3
              </span>
              {!collapsed && (
                <div className="leading-tight">
                  <p className="disp text-base text-[#EBF1FF]">D3KO</p>
                  <p className="text-[9px] tracking-widest text-[#6ABD45]">
                    {hayEventoActivo ? 'EVENTO ACTIVO' : 'MODO KARTA'}
                  </p>
                </div>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="rounded-lg border border-[#067432]/70 p-1.5 text-[#EBF1FF]/70 hover:border-[#6ABD45] hover:text-[#6ABD45]"
              aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>

          <nav className="space-y-1.5">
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
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-[11px] font-bold tracking-widest transition ${
                    active
                      ? isAcid
                        ? 'border-[#C9F72D] bg-[#C9F72D] text-black'
                        : 'border-[#6ABD45] bg-[#6ABD45] text-black'
                      : 'border-transparent text-[#EBF1FF]/75 hover:border-[#067432] hover:bg-white/[0.04] hover:text-[#EBF1FF]'
                  } ${collapsed ? 'justify-center px-0' : ''}`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{item.label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-[#067432]/50 pt-3">
          {userEmail ? (
            <button
              type="button"
              onClick={handleSignOut}
              className={`flex w-full items-center gap-3 rounded-xl border border-white/15 px-3 py-2.5 text-[11px] font-bold tracking-wider text-[#EBF1FF]/70 hover:border-[#BD9945] hover:text-[#BD9945] ${
                collapsed ? 'justify-center px-0' : ''
              }`}
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>SALIR</span>}
            </button>
          ) : (
            <Link
              href="/login"
              className={`flex w-full items-center gap-3 rounded-xl border border-[#6ABD45]/60 px-3 py-2.5 text-[11px] font-bold tracking-wider text-[#6ABD45] hover:bg-[#6ABD45]/10 ${
                collapsed ? 'justify-center px-0' : ''
              }`}
            >
              <LogIn className="h-4 w-4 shrink-0" />
              {!collapsed && <span>ENTRAR</span>}
            </Link>
          )}
        </div>
      </aside>

      {/* BOTTOM NAV MÓVIL (Izq: EKO o KARTA | Centro destacado: PEDIR | Der: PERFIL) */}
      <nav className="fixed bottom-3 left-1/2 z-40 flex w-[calc(100%-24px)] max-w-sm -translate-x-1/2 items-center justify-around rounded-full border border-[#067432] bg-[#070A08]/95 px-3 py-2 shadow-2xl backdrop-blur md:hidden">
        <Link
          href={leftAction.href}
          className={`flex flex-col items-center gap-0.5 rounded-full px-4 py-1.5 text-[10px] font-bold tracking-widest transition ${
            pathname === leftAction.href
              ? 'bg-[#C9F72D]/15 text-[#C9F72D]'
              : 'text-[#EBF1FF]/65'
          }`}
        >
          <LeftIcon className="h-5 w-5" />
          <span>{leftAction.label}</span>
        </Link>

        {/* Botón central elevado: PEDIR */}
        <Link
          href="/"
          className={`-mt-6 flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-black shadow-lg transition active:scale-95 ${
            isPedirActive
              ? 'bg-[#6ABD45] text-black ring-2 ring-[#6ABD45]/60'
              : 'bg-[#EBF1FF] text-black'
          }`}
          aria-label="Pedir"
        >
          <GlassWater className="h-5 w-5" />
          <span className="mt-0.5 text-[8px] font-black tracking-widest">PEDIR</span>
        </Link>

        <Link
          href="/boleto"
          className={`flex flex-col items-center gap-0.5 rounded-full px-4 py-1.5 text-[10px] font-bold tracking-widest transition ${
            pathname === '/boleto'
              ? 'bg-[#6ABD45]/15 text-[#6ABD45]'
              : 'text-[#EBF1FF]/65'
          }`}
        >
          <User className="h-5 w-5" />
          <span>PERFIL</span>
        </Link>
      </nav>
    </>
  );
}
