'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'HUB' },
  { href: '/boleto', label: 'BOLETO' },
  { href: '/eko', label: 'EKO' },
  { href: '/pedir', label: 'PEDIR' },
  { href: '/panel', label: 'PANEL' },
];

export function DekoNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-white/15 bg-black/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="disp text-lg tracking-tight text-[#EBF1FF]">D3KO</span>
          <span className="rounded-full border border-[#6ABD45]/50 px-2 py-0.5 text-[10px] font-bold tracking-widest text-[#6ABD45]">
            MVP
          </span>
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto">
          {LINKS.map((item) => {
            const active = pathname === item.href;
            const isEko = item.href === '/eko';
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-widest transition ${
                  active
                    ? isEko
                      ? 'bg-[#C9F72D] text-black'
                      : 'bg-[#6ABD45] text-black'
                    : 'text-[#EBF1FF]/70 hover:bg-white/10 hover:text-[#EBF1FF]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
