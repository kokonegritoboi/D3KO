import Link from 'next/link';
import { ExternalLink, Spade } from 'lucide-react';

export default function VasPage() {
  return (
    <main className="mx-auto flex h-[calc(100dvh-120px)] max-w-5xl flex-col px-4 py-4 md:h-[calc(100dvh-32px)]">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#067432] bg-[#070A08] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C9F72D] bg-[#C9F72D]/15 text-[#C9F72D]">
            <Spade className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[9px] font-bold tracking-[0.22em] text-[#C9F72D]">
              [ D3KO // JUEGO DE CARTAS ]
            </p>
            <h1 className="disp text-lg leading-none">VAS</h1>
          </div>
        </div>
        <Link
          href="https://kokonegritoboi.github.io/vas/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#067432] px-3 py-1.5 text-[10px] font-bold tracking-wider text-[#EBF1FF]/80 hover:border-[#C9F72D] hover:text-[#C9F72D]"
        >
          PANTALLA COMPLETA
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </header>

      <div className="relative flex-1 overflow-hidden rounded-2xl border border-[#067432] bg-black">
        <iframe
          src="https://kokonegritoboi.github.io/vas/"
          title="VAS — Juego de cartas D3KO"
          className="h-full w-full border-0"
          allow="clipboard-write"
        />
      </div>
    </main>
  );
}
