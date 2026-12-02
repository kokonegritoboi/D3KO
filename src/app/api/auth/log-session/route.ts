import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { logDeviceSession, type MetodoAuth } from '@/lib/auth/session-logger';

export async function POST(request: NextRequest) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  let metodo: MetodoAuth = 'email_password';
  try {
    const body = await request.json();
    if (['google', 'email_password', 'staff_token', 'password_reset'].includes(body?.metodo)) {
      metodo = body.metodo;
    }
  } catch {
    // default email_password
  }

  const session = await logDeviceSession(supabase, request, metodo);
  return NextResponse.json({ ok: true, session });
}
