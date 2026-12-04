import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { PerfilQrClient } from '@/components/PerfilQrClient';
import {
  BoletoInvitacionesClient,
  type InvitacionLinkItem,
} from '@/components/BoletoInvitacionesClient';

export default async function BoletoPage() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/boleto');

  const [{ data: miembro }, { data: evento }] = await Promise.all([
    supabase
      .from('miembros')
      .select('id, nombre, email, instagram, rol, es_super_admin, asistencias_reales_count, invitado_por_id, qr_bg_url')
      .eq('auth_user_id', user.id)
      .maybeSingle(),
    supabase
      .from('eventos')
      .select('*')
      .eq('estado', 'ACTIVO')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!miembro) redirect('/login');

  const [{ data: boleto }, { data: host }, { data: rawLinks }] = await Promise.all([
    evento
      ? supabase
          .from('boletos')
          .select('id, folio, qr_token, estado_pago, estado_acceso, precio_pagado')
          .eq('evento_id', evento.id)
          .eq('miembro_id', miembro.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    miembro.invitado_por_id
      ? supabase
          .from('miembros')
          .select('nombre, instagram')
          .eq('id', miembro.invitado_por_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    evento
      ? supabase
          .from('invitaciones_links')
          .select('id, codigo, etiqueta, usado, revocado, usado_at, usado_por_miembro_id')
          .eq('evento_id', evento.id)
          .eq('invitado_por_id', miembro.id)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const usedIds = (rawLinks || [])
    .map((l) => l.usado_por_miembro_id)
    .filter((x): x is string => Boolean(x));

  const { data: invitadosNames } =
    usedIds.length > 0
      ? await supabase.from('miembros').select('id, nombre').in('id', usedIds)
      : { data: [] };

  const nameMap = new Map((invitadosNames || []).map((m) => [m.id, m.nombre]));
  const initialLinks: InvitacionLinkItem[] = (rawLinks || []).map((l) => ({
    id: l.id,
    codigo: l.codigo,
    etiqueta: l.etiqueta,
    usado: l.usado,
    revocado: l.revocado,
    usado_at: l.usado_at,
    invitado_nombre: l.usado_por_miembro_id ? nameMap.get(l.usado_por_miembro_id) || null : null,
  }));

  const metaAsistencias = evento?.asistencias_para_miembro ?? 2;
  const asistencias = miembro.asistencias_reales_count ?? 0;
  const progreso = Math.min(100, Math.round((asistencias / Math.max(1, metaAsistencias)) * 100));
  const puedeInvitar = miembro.rol === 'MIEMBRO' || Boolean(miembro.es_super_admin);

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 space-y-6">
      <section className="deko-card deko-bracket p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-2">
              <span className="rounded border border-[#6ABD45]/60 bg-[#6ABD45]/10 px-2.5 py-0.5 text-[10px] font-bold tracking-widest text-[#6ABD45]">
                {miembro.rol}
              </span>
              {miembro.es_super_admin && (
                <span className="rounded border border-[#C9F72D]/60 bg-[#C9F72D]/10 px-2.5 py-0.5 text-[10px] font-bold tracking-widest text-[#C9F72D]">
                  SUPER ADMIN
                </span>
              )}
            </div>
            <h1 className="disp pt-1 text-2xl sm:text-3xl">{miembro.nombre}</h1>
            <p className="text-xs text-[#EBF1FF]/65">{miembro.instagram || miembro.email}</p>
            {host && (
              <p className="text-[11px] text-[#EBF1FF]/55">
                Invitado por: <strong className="text-[#EBF1FF]">{host.nombre}</strong>
                {host.instagram ? ` (${host.instagram})` : ''}
              </p>
            )}
          </div>

          {boleto ? (
            <PerfilQrClient
              authUserId={user.id}
              miembroId={miembro.id}
              qrToken={boleto.qr_token}
              folio={boleto.folio}
              estadoAcceso={boleto.estado_acceso}
              estadoPago={boleto.estado_pago}
              initialQrBgUrl={miembro.qr_bg_url ?? null}
            />
          ) : (
            <div className="rounded-xl border border-[#067432] bg-black p-4 text-center text-xs text-[#EBF1FF]/60">
              Sin boleto asignado aún para{' '}
              <strong className="text-[#EBF1FF]">{evento?.nombre || 'el evento activo'}</strong>.
            </div>
          )}
        </div>

        <div className="mt-6 border-t border-[#067432]/40 pt-4">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#EBF1FF]/70">
              Asistencias reales para rango MIEMBRO ({asistencias}/{metaAsistencias})
            </span>
            <span className="font-bold text-[#6ABD45]">{progreso}%</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-[#6ABD45]" style={{ width: `${progreso}%` }} />
          </div>
        </div>
      </section>

      {evento && (
        <BoletoInvitacionesClient
          eventoId={evento.id}
          maxInvitaciones={evento.max_invitaciones_por_miembro}
          esSuperAdmin={Boolean(miembro.es_super_admin)}
          puedeInvitar={puedeInvitar}
          initialLinks={initialLinks}
        />
      )}
    </main>
  );
}
