'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { DekoNav } from '@/components/DekoNav';
import { Lock } from 'lucide-react';

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = createClient();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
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
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nueva contraseña (mín. 6 caracteres)"
              className="w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
            />
            <input
              type="password"
              required
              minLength={6}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirmar contraseña"
              className="w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
            />
            {error && <p className="text-xs text-[#BD9945]">{error}</p>}
            {done && (
              <p className="text-xs text-[#6ABD45]">
                Contraseña actualizada. Redirigiendo a tu cuenta...
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#6ABD45] py-2.5 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-50"
            >
              {loading ? 'Guardando...' : 'Guardar nueva contraseña'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
