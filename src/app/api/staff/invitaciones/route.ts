import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

const ROLES_VALIDOS = ['PUERTA', 'BARRA', 'MESERO', 'DJ', 'CAJA', 'ADMIN'] as const;

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const { data: miembro } = await supabase
    .from('miembros')
    .select('es_super_admin')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (!miembro?.es_super_admin) {
    return NextResponse.json({ error: 'Solo Administrador Supremo' }, { status: 403 });
  }

  const body = await request.json();
  const eventoId = String(body?.evento_id || '');
  const rolAsignado = ROLES_VALIDOS.includes(body?.rol_asignado) ? body.rol_asignado : 'PUERTA';
  const etiqueta = typeof body?.etiqueta === 'string' ? body.etiqueta.trim() : null;
  const otorgaSuperAdmin = Boolean(body?.otorga_super_admin);
  const horasValidez = Math.min(Math.max(Number(body?.horas_validez) || 24, 1), 168);

  if (!eventoId) {
    return NextResponse.json({ error: 'evento_id es obligatorio' }, { status: 400 });
  }

  const token = crypto.randomBytes(18).toString('base64url');
  const expiraAt = new Date(Date.now() + horasValidez * 3600 * 1000).toISOString();

  const { data, error } = await supabase
    .from('staff_links')
    .insert({
      token,
      evento_id: eventoId,
      rol_asignado: rolAsignado,
      etiqueta,
      creado_por: user.id,
      otorga_super_admin: otorgaSuperAdmin,
      expira_at: expiraAt,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const origin = new URL(request.url).origin;
  return NextResponse.json({
    ok: true,
    link: data,
    url: `${origin}/staff/registro/${token}`,
  });
}
