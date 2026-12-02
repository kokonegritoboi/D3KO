import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const body = await request.json();
  const eventoId = String(body?.evento_id || '');
  const etiqueta = typeof body?.etiqueta === 'string' ? body.etiqueta.trim() : null;

  if (!eventoId) {
    return NextResponse.json({ error: 'evento_id es obligatorio' }, { status: 400 });
  }

  const { data, error } = await supabase.rpc('crear_invitacion_link', {
    p_evento_id: eventoId,
    p_etiqueta: etiqueta,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const origin = new URL(request.url).origin;
  const payload = data as { id: string; codigo: string; evento_id: string; expira_at: string };

  return NextResponse.json({
    ok: true,
    invitacion: payload,
    url: `${origin}/invitacion/${payload.codigo}`,
  });
}

export async function PATCH(request: NextRequest) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const body = await request.json();
  const id = String(body?.id || '');
  if (!id) {
    return NextResponse.json({ error: 'id requerido' }, { status: 400 });
  }

  const { error } = await supabase
    .from('invitaciones_links')
    .update({ revocado: true })
    .eq('id', id)
    .eq('usado', false);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
