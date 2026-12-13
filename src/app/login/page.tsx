'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { PasswordStrengthMeter, evaluatePassword } from '@/components/PasswordStrengthMeter';
import { Eye, EyeOff, KeyRound, ShieldCheck, Ticket } from 'lucide-react';

type Mode = 'login' | 'signup' | 'forgot';

const GOOGLE_AUTH_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '';
  const staffToken = searchParams.get('staff_token') || '';
  const inviteCode = searchParams.get('invite_code') || '';
  const urlError = searchParams.get('error');

  const supabase = createClient();

  const [mode, setMode] = useState<Mode>(inviteCode ? 'signup' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [nombre, setNombre] = useState('');
  const [instagram, setInstagram] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(urlError);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pwCheck = evaluatePassword(password);
  const passwordsMatch = !confirmPassword || password === confirmPassword;

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (nextPath) params.set('next', nextPath);
    if (staffToken) params.set('staff_token', staffToken);
    if (inviteCode) params.set('invite_code', inviteCode);

    const redirectTo = `${origin}/auth/callback${
      params.toString() ? `?${params.toString()}` : ''
    }`;

    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });

    if (oauthError) {
      setError(oauthError.message);
      setLoading(false);
    }
  }

  async function finalizeAfterEmailAuth() {
    if (staffToken) {
      const { error: rpcErr } = await supabase.rpc('canjear_staff_link', {
        p_token: staffToken,
        p_nombre: nombre || null,
      });
      if (rpcErr) throw rpcErr;
      router.push('/panel');
      router.refresh();
      return;
    }

    if (inviteCode) {
      const { error: invErr } = await supabase.rpc('canjear_invitacion', {
        p_codigo: inviteCode,
      });
      if (invErr) throw invErr;
      router.push('/boleto?invitacion=ok');
      router.refresh();
      return;
    }

    if (nextPath && nextPath.startsWith('/')) {
      router.push(nextPath);
      router.refresh();
      return;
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
        router.push('/admin');
        router.refresh();
        return;
      }
      if (staffRows && staffRows.length > 0) {
        router.push('/panel');
        router.refresh();
        return;
      }
    }
    router.push('/');
    router.refresh();
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (mode === 'signup') {
      if (!pwCheck.isValid) {
        setError(
          'Tu contraseña debe tener al menos 8 caracteres y cumplir mínimo 3 requisitos de seguridad.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }
      if (!acceptedTerms) {
        setError('Debes aceptar los Términos y Condiciones y el Aviso de Privacidad para crear tu cuenta.');
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'forgot') {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${origin}/auth/callback?flow=recovery&next=/auth/reset-password`,
        });
        if (resetErr) throw resetErr;
        setMessage('Te enviamos un enlace a tu correo para restablecer tu contraseña.');
        return;
      }

      if (mode === 'signup') {
        const cbParams = new URLSearchParams();
        if (staffToken) cbParams.set('staff_token', staffToken);
        if (inviteCode) cbParams.set('invite_code', inviteCode);

        const { data, error: signUpErr } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${origin}/auth/callback${
              cbParams.toString() ? `?${cbParams.toString()}` : ''
            }`,
            data: { nombre, instagram },
          },
        });
        if (signUpErr) throw signUpErr;

        if (data.session) {
          await fetch('/api/auth/log-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ metodo: staffToken ? 'staff_token' : 'email_password' }),
          });
          await finalizeAfterEmailAuth();
          return;
        }

        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setError('Este correo ya está registrado. Intenta iniciar sesión o recuperar tu contraseña.');
          setShowResend(true);
          return;
        }

        setShowResend(true);
        setMessage('Cuenta creada. Revisa tu correo (incluyendo Spam) para confirmar tu acceso.');
        return;
      }

      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInErr) throw signInErr;

      await fetch('/api/auth/log-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metodo: staffToken ? 'staff_token' : 'email_password' }),
      });

      await finalizeAfterEmailAuth();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  }

  async function handleResendConfirmation() {
    if (!email.trim()) {
      setError('Escribe tu correo primero para reenviar el enlace de confirmación.');
      return;
    }
    setResendLoading(true);
    setError(null);
    try {
      const cbParams = new URLSearchParams();
      if (staffToken) cbParams.set('staff_token', staffToken);
      if (inviteCode) cbParams.set('invite_code', inviteCode);
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: `${origin}/auth/callback${cbParams.toString() ? `?${cbParams.toString()}` : ''}`,
        },
      });
      if (resendErr) throw resendErr;
      setMessage('Te reenviamos el correo de confirmación. Revisa tu bandeja y carpeta de Spam.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo reenviar el correo.');
    } finally {
      setResendLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <section className="deko-card deko-bracket p-6 space-y-5">
        <header className="space-y-1">
          <div className="flex items-center gap-2 text-[#6ABD45]">
            {staffToken ? (
              <ShieldCheck className="h-4 w-4" />
            ) : inviteCode ? (
              <Ticket className="h-4 w-4" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            <img src="/logo.svg" alt="D3KO" className="h-7 w-7 shrink-0" />
            <span className="text-[10px] font-bold tracking-[0.2em]">[ D3KO // ACCESO ]</span>
          </div>
          <h1 className="disp text-2xl">
            {mode === 'login' && 'INICIAR SESIÓN'}
            {mode === 'signup' && 'CREAR PERFIL'}
            {mode === 'forgot' && 'RECUPERAR CLAVE'}
          </h1>
          {staffToken && (
            <p className="text-xs text-[#C9F72D]">
              Enlace privado de Staff detectado. Inicia sesión o regístrate para activar tu rol.
            </p>
          )}
          {inviteCode && (
            <p className="text-xs text-[#6ABD45]">
              Invitación privada detectada. Crea tu cuenta o entra para generar tu boleto QR.
            </p>
          )}
        </header>

        {mode !== 'forgot' && GOOGLE_AUTH_ENABLED && (
          <>
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full rounded-xl bg-[#EBF1FF] py-2.5 text-xs font-bold uppercase tracking-wider text-black transition hover:opacity-90 disabled:opacity-50"
            >
              Continuar con Google
            </button>
            <div className="flex items-center gap-3 text-[11px] text-[#EBF1FF]/40">
              <span className="h-px flex-1 bg-white/15" />
              <span>o con correo</span>
              <span className="h-px flex-1 bg-white/15" />
            </div>
          </>
        )}

        <form onSubmit={handleEmailSubmit} className="space-y-3">
          {mode === 'signup' && (
            <>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Tu nombre"
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
              />
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="Instagram (opcional, ej. @tuuser)"
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
              />
            </>
          )}

          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Correo electrónico"
            className="w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
          />

          {mode !== 'forgot' && (
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'signup' ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Contraseña (mín. 8 caracteres)' : 'Contraseña'}
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 pr-10 text-xs outline-none focus:border-[#6ABD45]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#EBF1FF]/55 hover:text-white"
                aria-label="Mostrar u ocultar contraseña"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          )}

          {mode === 'signup' && (
            <>
              <PasswordStrengthMeter password={password} />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirmar contraseña"
                className={`w-full rounded-xl border bg-black px-3 py-2.5 text-xs outline-none ${
                  passwordsMatch
                    ? 'border-white/20 focus:border-[#6ABD45]'
                    : 'border-[#FF4D2E] focus:border-[#FF4D2E]'
                }`}
              />
              {!passwordsMatch && (
                <p className="text-[11px] text-[#FF4D2E]">Las contraseñas no coinciden.</p>
              )}
            </>
          )}

          {mode === 'signup' && (
            <label className="flex items-start gap-2.5 pt-1 text-[11px] leading-snug text-[#EBF1FF]/80 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                required
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#6ABD45]"
              />
              <span>
                He leído y acepto los{' '}
                <Link href="/terminos" className="font-bold text-[#6ABD45] underline">
                  Términos y Condiciones y Aviso de Privacidad
                </Link>{' '}
                de D3KO.
              </span>
            </label>
          )}

          {error && <p className="text-xs text-[#BD9945]">{error}</p>}
          {message && <p className="text-xs text-[#6ABD45]">{message}</p>}

          {showResend && (
            <button
              type="button"
              onClick={handleResendConfirmation}
              disabled={resendLoading}
              className="w-full rounded-xl border border-[#6ABD45]/50 py-2 text-[11px] font-bold uppercase tracking-wider text-[#6ABD45] transition hover:bg-[#6ABD45]/10 disabled:opacity-40"
            >
              {resendLoading ? 'Reenviando...' : 'Reenviar correo de confirmación'}
            </button>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#6ABD45] py-2.5 text-xs font-bold uppercase tracking-wider text-black transition hover:opacity-90 disabled:opacity-40"
          >
            {loading
              ? 'Procesando...'
              : mode === 'login'
              ? 'Entrar'
              : mode === 'signup'
              ? 'Crear cuenta'
              : 'Enviar enlace de recuperación'}
          </button>
        </form>

        <footer className="flex flex-wrap justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-[#EBF1FF]/60">
          {mode === 'login' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setMessage(null);
                }}
                className="underline"
              >
                Crear cuenta
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError(null);
                  setMessage(null);
                }}
                className="underline"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setMessage(null);
              }}
              className="underline"
            >
              Volver a iniciar sesión
            </button>
          )}
        </footer>

        <p className="text-center text-[10px] text-[#EBF1FF]/50">
          Al continuar aceptas nuestros{' '}
          <Link href="/terminos" className="underline hover:text-[#6ABD45]">
            Términos y Condiciones y Aviso de Privacidad
          </Link>
          .
        </p>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-[#EBF1FF]/50">Cargando acceso...</div>}>
      <LoginForm />
    </Suspense>
  );
}
