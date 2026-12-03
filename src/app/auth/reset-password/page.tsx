'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { DekoNav } from '@/components/DekoNav';
import { PasswordStrengthMeter, evaluatePassword } from '@/components/PasswordStrengthMeter';
import { Eye, EyeOff, Lock } from 'lucide-react';

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = createClient();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const pwCheck = evaluatePassword(password);
  const matches = !confirm || password === confirm;

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!pwCheck.isValid) {
      setError('Tu nueva contraseña debe tener mínimo 8 caracteres y al menos 3 requisitos.');
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);
    const { error: updateErr } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (updateErr) {
      setError(updateErr.message);
      return;
    }

    setDone(true);
    setTimeout(() => {
      router.push('/boleto');
      router.refresh();
    }, 1200);
  }

  return (
    <div className="min-h-screen bg-black text-[#EBF1FF]">
      <DekoNav />
      <main className="mx-auto max-w-md px-4 py-12">
        <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#6ABD45]">
            <Lock className="h-4 w-4" />
            <span className="text-[10px] font-bold tracking-[0.2em]">D3KO // SEGURIDAD</span>
          </div>
          <h1 className="disp text-2xl">NUEVA CONTRASEÑA</h1>

          <form onSubmit={handleUpdate} className="space-y-3">
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nueva contraseña (mín. 8 caracteres)"
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 pr-10 text-xs outline-none focus:border-[#6ABD45]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#EBF1FF]/55 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <PasswordStrengthMeter password={password} />

            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirmar contraseña"
              className={`w-full rounded-xl border bg-black px-3 py-2.5 text-xs outline-none ${
                matches
                  ? 'border-white/20 focus:border-[#6ABD45]'
                  : 'border-[#FF4D2E] focus:border-[#FF4D2E]'
              }`}
            />
            {!matches && <p className="text-[11px] text-[#FF4D2E]">Las contraseñas no coinciden.</p>}
            {error && <p className="text-xs text-[#BD9945]">{error}</p>}
            {done && (
              <p className="text-xs text-[#6ABD45]">
                Contraseña actualizada. Redirigiendo a tu cuenta...
              </p>
            )}
            <button
              type="submit"
              disabled={loading || !pwCheck.isValid || password !== confirm}
              className="w-full rounded-xl bg-[#6ABD45] py-2.5 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-40"
            >
              {loading ? 'Guardando...' : 'Guardar nueva contraseña'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
