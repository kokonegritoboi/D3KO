'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Check, QrCode, Link2, Ban, UserPlus } from 'lucide-react';
import { QrCodeBox } from '@/components/QrCodeBox';

export interface InvitacionLinkItem {
  id: string;
  codigo: string;
  etiqueta: string | null;
  usado: boolean;
  revocado: boolean;
  usado_at: string | null;
  invitado_nombre?: string | null;
}

export function BoletoInvitacionesClient({
  eventoId,
  maxInvitaciones,
  esSuperAdmin,
  puedeInvitar,
  initialLinks,
}: {
  eventoId: string;
  maxInvitaciones: number;
  esSuperAdmin: boolean;
  puedeInvitar: boolean;
  initialLinks: InvitacionLinkItem[];
}) {
  const router = useRouter();
  const [links, setLinks] = useState<InvitacionLinkItem[]>(initialLinks);
  const [etiqueta, setEtiqueta] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openQrId, setOpenQrId] = useState<string | null>(null);

  const activas = links.filter((l) => !l.revocado).length;
  const cupoRestante = esSuperAdmin ? 999 : Math.max(0, maxInvitaciones - activas);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://d3ko-app.vercel.app';

  async function generarLink(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/invitaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ evento_id: eventoId, etiqueta }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'No se pudo crear la invitación');

      const nuevo: InvitacionLinkItem = {
        id: json.invitacion.id,
        codigo: json.invitacion.codigo,
        etiqueta: etiqueta.trim() || null,
        usado: false,
        revocado: false,
        usado_at: null,
      };
      setLinks((prev) => [nuevo, ...prev]);
      setOpenQrId(nuevo.id);
      setEtiqueta('');
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error generando invitación');
    } finally {
      setLoading(false);
    }
  }

  async function copiar(id: string, codigo: string) {
    await navigator.clipboard.writeText(`${origin}/invitacion/${codigo}`);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  async function revocar(id: string) {
    const res = await fetch('/api/invitaciones', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setLinks((prev) => prev.map((l) => (l.id === id ? { ...l, revocado: true } : l)));
      router.refresh();
    }
  }

  if (!puedeInvitar) {
    return (
      <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6 space-y-2">
        <div className="flex items-center gap-2 text-[#BD9945]">
          <UserPlus className="h-5 w-5" />
          <h2 className="disp text-lg">INVITACIONES BLOQUEADAS</h2>
        </div>
        <p className="text-xs text-[#EBF1FF]/70">
          Solo los <strong>MIEMBROS</strong> y Administradores Supremos pueden generar enlaces de
          invitación. Completa tus asistencias reales en puerta para subir automáticamente a rango{' '}
          <strong>MIEMBRO</strong>.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-[#6ABD45]" />
          <h2 className="disp text-lg">TUS INVITACIONES (ENLACE + QR)</h2>
        </div>
        <span className="rounded-full border border-[#BD9945]/50 px-3 py-1 text-[11px] font-semibold text-[#BD9945]">
          {esSuperAdmin
            ? `Super Admin · ${activas} generadas`
            : `Cupo disponible: ${cupoRestante} / ${maxInvitaciones}`}
        </span>
      </div>

      <form onSubmit={generarLink} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={etiqueta}
          onChange={(e) => setEtiqueta(e.target.value)}
          placeholder="¿Para quién es? (opcional, ej. Carlos / @carlitos)"
          className="flex-1 rounded-xl border border-white/20 bg-black px-3 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
        />
        <button
          type="submit"
          disabled={loading || (!esSuperAdmin && cupoRestante <= 0)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6ABD45] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-35"
        >
          <Link2 className="h-4 w-4" />
          {loading ? 'Generando...' : 'Generar enlace + QR'}
        </button>
      </form>

      {error && <p className="text-xs text-[#BD9945]">{error}</p>}

      <div className="space-y-3">
        {links.length === 0 ? (
          <p className="text-xs text-[#EBF1FF]/50">
            Aún no has generado enlaces de invitación para este evento.
          </p>
        ) : (
          links.map((l) => {
            const inviteUrl = `${origin}/invitacion/${l.codigo}`;
            const isOpen = openQrId === l.id;
            return (
              <div
                key={l.id}
                className="rounded-xl border border-white/10 bg-black/50 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold">
                      {l.invitado_nombre
                        ? `Canjeado por ${l.invitado_nombre}`
                        : l.etiqueta || `Invitación #${l.codigo.slice(0, 6)}`}
                    </p>
                    <p className="break-all font-mono text-[10px] text-[#EBF1FF]/50">{inviteUrl}</p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                      l.revocado
                        ? 'border-white/20 text-[#EBF1FF]/40'
                        : l.usado
                        ? 'border-[#6ABD45]/60 text-[#6ABD45]'
                        : 'border-[#C9F72D]/60 text-[#C9F72D]'
                    }`}
                  >
                    {l.revocado ? 'REVOCADO' : l.usado ? 'CANJEADO' : 'DISPONIBLE'}
                  </span>
                </div>

                {!l.usado && !l.revocado && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => copiar(l.id, l.codigo)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#EBF1FF] px-3 py-1.5 text-[11px] font-bold text-black"
                    >
                      {copiedId === l.id ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === l.id ? 'Copiado' : 'Copiar enlace'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setOpenQrId(isOpen ? null : l.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9F72D]/60 px-3 py-1.5 text-[11px] font-bold text-[#C9F72D]"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      {isOpen ? 'Ocultar QR' : 'Ver QR'}
                    </button>

                    <button
                      type="button"
                      onClick={() => revocar(l.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-[11px] text-[#EBF1FF]/70 hover:text-white"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Revocar
                    </button>
                  </div>
                )}

                {isOpen && !l.usado && !l.revocado && (
                  <div className="pt-2">
                    <QrCodeBox value={inviteUrl} size={168} label={`INV · ${l.codigo.slice(0, 8)}`} shareable />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
