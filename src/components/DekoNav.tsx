'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const BASE_LINKS = [
  { href: '/', label: 'HUB' },
  { href: '/boleto', label: 'BOLETO' },
  { href: '/eko', label: 'EKO' },
  { href: '/pedir', label: 'PEDIR' },
  { href: '/panel', label: 'PANEL' },
];

export function DekoNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      setUserEmail(user.email || null);
      const { data } = await supabase
        .from('miembros')
        .select('es_super_admin')
        .eq('auth_user_id', user.id)
        .maybeSingle();
      setIsSuperAdmin(Boolean(data?.es_super_admin));
    });
  }, [pathname]);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUserEmail(null);
    setIsSuperAdmin(false);
    router.push('/login');
    router.refresh();
  }

  const links = isSuperAdmin
    ? [...BASE_LINKS, { href: '/admin', label: 'ADMIN' }]
    : BASE_LINKS;

  return (
    <header className="sticky top-0 z-40 border-b border-white/15 bg-black/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="disp text-lg tracking-tight text-[#EBF1FF]">D3KO</span>
          <span className="rounded-full border border-[#6ABD45]/50 px-2 py-0.5 text-[10px] font-bold tracking-widest text-[#6ABD45]">
            MVP
          </span>
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto">
          {links.map((item) => {
            const active = pathname === item.href;
            const isEko = item.href === '/eko';
            const isAdmin = item.href === '/admin';
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-widest transition ${
                  active
                    ? isEko || isAdmin
                      ? 'bg-[#C9F72D] text-black'
                      : 'bg-[#6ABD45] text-black'
                    : 'text-[#EBF1FF]/70 hover:bg-white/10 hover:text-[#EBF1FF]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          {userEmail ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-full border border-white/20 px-3 py-1.5 text-[11px] font-semibold tracking-widest text-[#EBF1FF]/70 hover:bg-white/10 hover:text-[#EBF1FF]"
            >
              SALIR
            </button>
          ) : (
            <Link
              href="/login"
              className={`rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-widest transition ${
                pathname === '/login'
                  ? 'bg-[#6ABD45] text-black'
                  : 'border border-[#6ABD45]/50 text-[#6ABD45] hover:bg-[#6ABD45]/10'
              }`}
            >
              ENTRAR
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
