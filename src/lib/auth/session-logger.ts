import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';

export type MetodoAuth = 'google' | 'email_password' | 'staff_token' | 'password_reset';

export function extractClientMeta(request: NextRequest) {
  const forwarded = request.headers.get('x-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  const cfIp = request.headers.get('cf-connecting-ip');

  const ip =
    forwarded?.split(',')[0]?.trim() ||
    realIp?.trim() ||
    cfIp?.trim() ||
    'unknown';

  const userAgent = request.headers.get('user-agent') || 'unknown';
  // El hash de dispositivo se basa solo en el dispositivo/navegador normalizado,
  // no en la IP, para evitar falsos positivos al cambiar entre Wi-Fi y datos móviles.
  const normalizedUa = userAgent.toLowerCase().replace(/\s+/g, ' ').trim();
  const dispositivoHash = crypto
    .createHash('sha256')
    .update(normalizedUa)
    .digest('hex');

  return { ip, userAgent, dispositivoHash };
}

export async function logDeviceSession(
  supabase: SupabaseClient,
  request: NextRequest,
  metodoAuth: MetodoAuth
) {
  const { ip, userAgent, dispositivoHash } = extractClientMeta(request);

  const { data, error } = await supabase.rpc('registrar_sesion_dispositivo', {
    p_ip: ip,
    p_user_agent: userAgent,
    p_dispositivo_hash: dispositivoHash,
    p_metodo_auth: metodoAuth,
  });

  if (error) {
    console.error('[D3KO] Error registrando sesión/IP:', error.message);
    return null;
  }

  return data as {
    session_id: string;
    alerta_multidispositivo: boolean;
    alerta_motivo: string | null;
  };
}
