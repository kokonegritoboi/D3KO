import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { logDeviceSession } from '@/lib/auth/session-logger';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') || '';
  const staffToken = searchParams.get('staff_token');
  const inviteCode = searchParams.get('invite_code');
  const flow = searchParams.get('flow');

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=codigo_faltante`);
  }

  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(error.message)}`
    );
  }

  if (flow === 'recovery' || next === '/auth/reset-password') {
    await logDeviceSession(supabase, request, 'password_reset');
    return NextResponse.redirect(`${origin}/auth/reset-password`);
  }

  if (staffToken) {
    const { error: tokenError } = await supabase.rpc('canjear_staff_link', {
      p_token: staffToken,
    });
    await logDeviceSession(supabase, request, 'staff_token');
    if (tokenError) {
      return NextResponse.redirect(
        `${origin}/staff/registro/${encodeURIComponent(staffToken)}?error=${encodeURIComponent(
          tokenError.message
        )}`
      );
    }
    return NextResponse.redirect(`${origin}/panel`);
  }

  await logDeviceSession(supabase, request, 'google');

  if (inviteCode) {
    const { error: invErr } = await supabase.rpc('canjear_invitacion', {
      p_codigo: inviteCode,
    });
    if (invErr) {
      return NextResponse.redirect(
        `${origin}/invitacion/${encodeURIComponent(inviteCode)}?error=${encodeURIComponent(
          invErr.message
        )}`
      );
    }
    return NextResponse.redirect(`${origin}/boleto?invitacion=ok`);
  }

  if (next && next.startsWith('/') && !next.startsWith('//')) {
    return NextResponse.redirect(`${origin}${next}`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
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

    if (miembro?.es_super_admin) {
      return NextResponse.redirect(`${origin}/admin`);
    }
    if (staffRows && staffRows.length > 0) {
      return NextResponse.redirect(`${origin}/panel`);
    }
  }

  return NextResponse.redirect(`${origin}/boleto`);
}
