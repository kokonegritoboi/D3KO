import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { AdminStaffLinkGenerator } from '@/components/AdminStaffLinkGenerator';
import { Crown, GitBranch, ShieldAlert, Users } from 'lucide-react';

export default async function SuperAdminPage() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin');

  const { data: me } = await supabase
    .from('miembros')
    .select('id, nombre, email, es_super_admin')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (!me?.es_super_admin) redirect('/panel');

  const [
    { data: evento },
    { data: sesiones },
    { data: staffList },
    { data: links },
    { data: miembrosTree },
  ] = await Promise.all([
    supabase
      .from('eventos')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('sesiones_dispositivo')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('staff')
      .select('id, nombre, rol, activo, porcentaje_reparto')
      .order('created_at', { ascending: false }),
    supabase
      .from('staff_links')
      .select('id, token, rol_asignado, etiqueta, usado, revocado, otorga_super_admin, expira_at')
      .order('created_at', { ascending: false })
      .limit(15),
    supabase
      .from('miembros')
      .select('id, nombre, email, instagram, rol, es_super_admin, asistencias_reales_count, invitado_por_id')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  const miembrosMap = new Map((miembrosTree || []).map((m) => [m.id, m]));

  async function actualizarEvento(formData: FormData) {
    'use server';
    const sb = await createServerSupabase();
    const id = String(formData.get('id') || '');
    if (!id) return;

    const rawStream = String(formData.get('eko_stream_url') || '').trim();
    const estado = String(formData.get('estado') || 'ACTIVO');

    await sb
      .from('eventos')
      .update({
        nombre: String(formData.get('nombre') || ''),
        sede: String(formData.get('sede') || ''),
        precio_boleto_mxn: Number(formData.get('precio_boleto_mxn') || 0),
        aforo_maximo: Number(formData.get('aforo_maximo') || 120),
        max_invitaciones_por_miembro: Number(formData.get('max_invitaciones_por_miembro') || 2),
        asistencias_para_miembro: Number(formData.get('asistencias_para_miembro') || 2),
        eko_stream_url: rawStream || null,
        eko_minutos_por_ticket: Math.max(1, Number(formData.get('eko_minutos_por_ticket') || 15)),
        estado: ['ACTIVO', 'BORRADOR', 'FINALIZADO'].includes(estado) ? estado : 'ACTIVO',
      })
      .eq('id', id);

    revalidatePath('/admin');
    revalidatePath('/');
  }

  async function cambiarRolMiembro(formData: FormData) {
    'use server';
    const sb = await createServerSupabase();
    const miembroId = String(formData.get('miembro_id') || '');
    const nuevoRol = String(formData.get('nuevo_rol') || '') === 'MIEMBRO' ? 'MIEMBRO' : 'INVITADO';
    if (!miembroId) return;

    await sb
      .from('miembros')
      .update({ rol: nuevoRol, updated_at: new Date().toISOString() })
      .eq('id', miembroId);

    revalidatePath('/admin');
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      <header className="deko-card deko-bracket flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <div className="flex items-center gap-2 text-[#C9F72D]">
            <Crown className="h-4 w-4" />
            <span className="text-[10px] font-bold tracking-[0.2em]">[ ADMINISTRADOR SUPREMO ]</span>
          </div>
          <h1 className="disp mt-1 text-2xl">CONTROL MAESTRO D3KO</h1>
        </div>
        <Link
          href="/panel"
          className="rounded-xl border border-[#067432] px-4 py-2 text-[11px] font-semibold tracking-wider hover:border-[#6ABD45] hover:text-[#6ABD45]"
        >
          IR A APP OPERATIVA STAFF
        </Link>
      </header>

      {evento && (
        <section className="deko-card p-5 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#6ABD45]">
            Evento activo · Nombre, precios, estado y audio EKO
          </h2>
          <form action={actualizarEvento} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={evento.id} />
            <div>
              <label className="mb-1 block text-[10px] uppercase text-[#EBF1FF]/60">
                Nombre del evento
              </label>
              <input
                name="nombre"
                defaultValue={evento.nombre}
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase text-[#EBF1FF]/60">Sede</label>
              <input
                name="sede"
                defaultValue={evento.sede}
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase text-[#EBF1FF]/60">
                Precio boleto (MXN)
              </label>
              <input
                type="number"
                step="0.01"
                name="precio_boleto_mxn"
                defaultValue={evento.precio_boleto_mxn ?? 150}
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase text-[#EBF1FF]/60">
                Estado del evento (cambia EKO ↔ VAS en móvil)
              </label>
              <select
                name="estado"
                defaultValue={evento.estado}
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
              >
                <option value="ACTIVO">ACTIVO (Modo Fiesta + EKO)</option>
                <option value="FINALIZADO">FINALIZADO (Modo sin evento + VAS)</option>
                <option value="BORRADOR">BORRADOR</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase text-[#EBF1FF]/60">
                Aforo máximo
              </label>
              <input
                type="number"
                name="aforo_maximo"
                defaultValue={evento.aforo_maximo}
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase text-[#EBF1FF]/60">
                Máx. invitaciones por miembro
              </label>
              <input
                type="number"
                name="max_invitaciones_por_miembro"
                defaultValue={evento.max_invitaciones_por_miembro}
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase text-[#EBF1FF]/60">
                Asistencias para subir a Miembro
              </label>
              <input
                type="number"
                name="asistencias_para_miembro"
                defaultValue={evento.asistencias_para_miembro}
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase text-[#C9F72D]">
                Minutos EKO por 1 ticket de ruleta
              </label>
              <input
                type="number"
                min={1}
                name="eko_minutos_por_ticket"
                defaultValue={evento.eko_minutos_por_ticket ?? 15}
                className="w-full rounded-xl border border-[#C9F72D]/35 bg-black px-3 py-2 text-xs outline-none focus:border-[#C9F72D]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[10px] uppercase text-[#C9F72D]">
                URL Stream de Audio EKO (MP3/AAC/Icecast)
              </label>
              <input
                name="eko_stream_url"
                defaultValue={evento.eko_stream_url || ''}
                placeholder="https://... (vacío = tono de prueba)"
                className="w-full rounded-xl border border-[#C9F72D]/35 bg-black px-3 py-2 text-xs outline-none focus:border-[#C9F72D]"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="rounded-xl bg-[#6ABD45] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-black"
              >
                Guardar cambios del evento
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        <div className="deko-card p-5 space-y-3 border-[#C9F72D]/30">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#C9F72D]">
              Cabina DJ en vivo (EKO)
            </h2>
            <span className="rounded-full border border-[#C9F72D]/40 bg-[#C9F72D]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#C9F72D]">
              AUDIO DIRECTO
            </span>
          </div>
          <p className="text-xs text-[#EBF1FF]/70">
            Comparte este enlace con el DJ para transmitir lo que suena en su computadora o interfaz directo a todos los oyentes de EKO.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              href="/dj/emitir"
              className="deko-btn-primary px-4 py-2 text-xs font-bold uppercase tracking-wider"
            >
              Abrir /dj/emitir
            </Link>
            <span className="rounded-lg border border-white/10 bg-black/60 px-3 py-2 font-mono text-[11px] text-[#EBF1FF]/70">
              /dj/emitir
            </span>
          </div>
        </div>

        <div className="deko-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#6ABD45]">
              Accesos QR de Mesas (Pedir)
            </h2>
            <span className="font-mono text-[10px] text-[#EBF1FF]/50">/?mesa=M-01</span>
          </div>
          <p className="text-xs text-[#EBF1FF]/70">
            Cada mesa tiene su propia liga para QR físico. Al escanearla, todos los pedidos del invitado quedan amarrados a esa mesa.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {['M-01', 'M-02', 'M-03', 'M-04'].map((mesa) => (
              <Link
                key={mesa}
                href={`/?mesa=${mesa}`}
                className="flex flex-col items-center justify-center rounded-xl border border-[#067432]/60 bg-black/60 p-2.5 text-center transition hover:border-[#C9F72D] hover:bg-[#067432]/20"
              >
                <span className="font-mono text-sm font-bold text-[#EBF1FF]">{mesa}</span>
                <span className="text-[10px] text-[#6ABD45]">Probar QR</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="deko-card overflow-x-auto p-5 space-y-3">
        <div className="flex items-center gap-2 text-[#6ABD45]">
          <GitBranch className="h-4 w-4" />
          <h2 className="text-sm font-bold uppercase tracking-wider">
            Árbol de invitaciones y roles ({miembrosTree?.length || 0})
          </h2>
        </div>

        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#067432]/60 text-[10px] uppercase text-[#EBF1FF]/60">
              <th className="py-2 pr-3">Usuario</th>
              <th className="py-2 pr-3">Invitado por</th>
              <th className="py-2 pr-3">Asistencias</th>
              <th className="py-2 pr-3">Rol</th>
              <th className="py-2">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {(miembrosTree || []).map((m) => {
              const host = m.invitado_por_id ? miembrosMap.get(m.invitado_por_id) : null;
              return (
                <tr key={m.id}>
                  <td className="py-2 pr-3">
                    <p className="font-semibold">{m.nombre}</p>
                    <p className="text-[10px] text-[#EBF1FF]/55">{m.instagram || m.email}</p>
                  </td>
                  <td className="py-2 pr-3 text-[11px] text-[#EBF1FF]/75">
                    {host
                      ? `${host.nombre}${host.instagram ? ` (${host.instagram})` : ''}`
                      : 'Fundador / Directo'}
                  </td>
                  <td className="py-2 pr-3 font-mono">{m.asistencias_reales_count}</td>
                  <td className="py-2 pr-3">
                    <span
                      className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                        m.es_super_admin
                          ? 'border-[#C9F72D]/60 text-[#C9F72D]'
                          : m.rol === 'MIEMBRO'
                          ? 'border-[#6ABD45]/60 text-[#6ABD45]'
                          : 'border-white/25 text-[#EBF1FF]/70'
                      }`}
                    >
                      {m.es_super_admin ? 'SUPER ADMIN' : m.rol}
                    </span>
                  </td>
                  <td className="py-2">
                    {!m.es_super_admin && (
                      <form action={cambiarRolMiembro}>
                        <input type="hidden" name="miembro_id" value={m.id} />
                        <input
                          type="hidden"
                          name="nuevo_rol"
                          value={m.rol === 'MIEMBRO' ? 'INVITADO' : 'MIEMBRO'}
                        />
                        <button
                          type="submit"
                          className="rounded-lg border border-white/20 px-2.5 py-1 text-[10px] font-semibold hover:bg-white/10"
                        >
                          {m.rol === 'MIEMBRO' ? 'Bajar a Invitado' : 'Subir a Miembro'}
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="deko-card p-5 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#C9F72D]">
            Alta privada de Staff (enlaces de 1 uso)
          </h2>
          {evento ? (
            <AdminStaffLinkGenerator eventoId={evento.id} />
          ) : (
            <p className="text-xs text-[#EBF1FF]/60">Crea primero un evento activo.</p>
          )}
        </div>

        <div className="deko-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-[#6ABD45]">
            <Users className="h-4 w-4" />
            <h2 className="text-sm font-bold uppercase tracking-wider">Equipo y enlaces</h2>
          </div>

          <div className="space-y-2">
            <p className="text-[10px] uppercase tracking-wider text-[#EBF1FF]/50">
              Staff registrado ({staffList?.length || 0})
            </p>
            <ul className="divide-y divide-white/10 text-xs">
              {(staffList || []).map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2">
                  <span>{s.nombre}</span>
                  <span className="rounded-lg border border-[#6ABD45]/50 px-2 py-0.5 text-[10px] text-[#6ABD45]">
                    {s.rol}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            <p className="text-[10px] uppercase tracking-wider text-[#EBF1FF]/50">
              Enlaces recientes
            </p>
            <ul className="divide-y divide-white/10 text-[11px]">
              {(links || []).map((l) => (
                <li key={l.id} className="py-2 space-y-0.5">
                  <div className="flex justify-between">
                    <span className="font-semibold">
                      {l.etiqueta || l.rol_asignado}
                      {l.otorga_super_admin ? ' · SUPER ADMIN' : ''}
                    </span>
                    <span className={l.usado || l.revocado ? 'text-[#EBF1FF]/40' : 'text-[#6ABD45]'}>
                      {l.revocado ? 'Revocado' : l.usado ? 'Usado' : 'Activo'}
                    </span>
                  </div>
                  <p className="break-all font-mono text-[10px] text-[#EBF1FF]/50">
                    /staff/registro/{l.token}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="deko-card overflow-x-auto p-5 space-y-3">
        <div className="flex items-center gap-2 text-[#BD9945]">
          <ShieldAlert className="h-4 w-4" />
          <h2 className="text-sm font-bold uppercase tracking-wider">
            Bitácora de sesiones, IP y alertas multidispositivo
          </h2>
        </div>

        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#067432]/60 text-[10px] uppercase text-[#EBF1FF]/60">
              <th className="py-2 pr-3">Fecha</th>
              <th className="py-2 pr-3">Correo</th>
              <th className="py-2 pr-3">Método</th>
              <th className="py-2 pr-3">IP</th>
              <th className="py-2">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {(sesiones || []).map((s) => (
              <tr key={s.id} className={s.alerta_multidispositivo ? 'bg-[#BD9945]/15' : ''}>
                <td className="whitespace-nowrap py-2 pr-3 text-[11px]">
                  {new Date(s.created_at).toLocaleString('es-MX')}
                </td>
                <td className="py-2 pr-3">{s.email || '—'}</td>
                <td className="py-2 pr-3 font-mono text-[11px]">{s.metodo_auth}</td>
                <td className="py-2 pr-3 font-mono text-[11px]">{s.ip_address}</td>
                <td className="py-2">
                  {s.alerta_multidispositivo ? (
                    <span className="font-semibold text-[#BD9945]">
                      ALERTA: {s.alerta_motivo}
                    </span>
                  ) : (
                    <span className="text-[#6ABD45]">OK</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
