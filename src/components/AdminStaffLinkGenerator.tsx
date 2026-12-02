'use client';

import { useState } from 'react';
import { Copy, Check, Link2 } from 'lucide-react';

const ROLES = ['PUERTA', 'BARRA', 'MESERO', 'DJ', 'CAJA', 'ADMIN'] as const;

export function AdminStaffLinkGenerator({ eventoId }: { eventoId: string }) {
  const [rol, setRol] = useState<(typeof ROLES)[number]>('PUERTA');
  const [etiqueta, setEtiqueta] = useState('');
  const [horas, setHoras] = useState(24);
  const [otorgaSuperAdmin, setOtorgaSuperAdmin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setGeneratedUrl(null);
    try {
      const res = await fetch('/api/staff/invitaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evento_id: eventoId,
          rol_asignado: rol,
          etiqueta,
          horas_validez: horas,
          otorga_super_admin: otorgaSuperAdmin,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'No se pudo generar el enlace');
      setGeneratedUrl(json.url);
      setEtiqueta('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error generando enlace');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!generatedUrl) return;
    await navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleGenerate} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[10px] uppercase tracking-wider text-[#EBF1FF]/60">
              Rol operativo
            </label>
            <select
              value={rol}
              onChange={(e) => setRol(e.target.value as (typeof ROLES)[number])}
              className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] uppercase tracking-wider text-[#EBF1FF]/60">
              Validez (horas)
            </label>
            <input
              type="number"
              min={1}
              max={168}
              value={horas}
              onChange={(e) => setHoras(Number(e.target.value))}
              className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
            />
          </div>
        </div>

        <input
          type="text"
          value={etiqueta}
          onChange={(e) => setEtiqueta(e.target.value)}
          placeholder="Nota interna (ej. Barra principal — Ochoa)"
          className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
        />

        <label className="flex items-center gap-2 text-xs text-[#EBF1FF]/80">
          <input
            type="checkbox"
            checked={otorgaSuperAdmin}
            onChange={(e) => setOtorgaSuperAdmin(e.target.checked)}
            className="accent-[#C9F72D]"
          />
          <span>Otorgar permisos de Administrador Supremo (puede editar precios y evento)</span>
        </label>

        {error && <p className="text-xs text-[#BD9945]">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9F72D] py-2.5 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-50"
        >
          <Link2 className="h-4 w-4" />
          {loading ? 'Generando...' : 'Generar enlace de un solo uso'}
        </button>
      </form>

      {generatedUrl && (
        <div className="rounded-xl border border-[#6ABD45]/50 bg-[#6ABD45]/10 p-3 space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#6ABD45]">
            Enlace listo para compartir
          </p>
          <p className="break-all font-mono text-[11px] text-[#EBF1FF]">{generatedUrl}</p>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6ABD45] px-3 py-1.5 text-[11px] font-bold text-black"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copiado' : 'Copiar enlace'}
          </button>
        </div>
      )}
    </div>
  );
}
