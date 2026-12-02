import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { DekoNav } from '@/components/DekoNav';
import { ShieldCheck } from 'lucide-react';

export default async function StaffRegistroTokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const { error: queryError } = await searchParams;
  const supabase = await createServerSupabase();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && !queryError) {
    const { error: rpcError } = await supabase.rpc('canjear_staff_link', {
      p_token: token,
    });

    if (!rpcError) {
      redirect('/panel');
    }

    return (
      <div className="min-h-screen bg-black text-[#EBF1FF]">
        <DekoNav />
        <main className="mx-auto max-w-md px-4 py-12">
          <section className="rounded-2xl border border-[#BD9945]/60 bg-white/[0.03] p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#BD9945]">
              <ShieldCheck className="h-5 w-5" />
              <span className="text-[10px] font-bold tracking-[0.2em]">ALTA PRIVADA DE STAFF</span>
            </div>
            <h1 className="disp text-2xl">ENLACE NO DISPONIBLE</h1>
            <p className="text-xs text-[#EBF1FF]/70">{rpcError.message}</p>
            <Link
              href="/"
              className="inline-block rounded-xl bg-[#EBF1FF] px-4 py-2 text-xs font-bold text-black"
            >
              Volver al inicio
            </Link>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-[#EBF1FF]">
      <DekoNav />
      <main className="mx-auto max-w-md px-4 py-12">
        <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#C9F72D]">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-[10px] font-bold tracking-[0.2em]">ALTA PRIVADA DE STAFF</span>
          </div>
          <h1 className="disp text-2xl">ACTIVA TU ACCESO OPERATIVO</h1>
          <p className="text-xs text-[#EBF1FF]/70">
            Este enlace es de un solo uso y te dará acceso a la app operativa de staff de D3KO.
            Inicia sesión con Google o crea tu cuenta con correo y contraseña para activarlo.
          </p>
          {queryError && <p className="text-xs text-[#BD9945]">{queryError}</p>}
          <Link
            href={`/login?staff_token=${encodeURIComponent(token)}`}
            className="block w-full rounded-xl bg-[#6ABD45] py-2.5 text-center text-xs font-bold uppercase tracking-wider text-black"
          >
            Continuar y activar mi cuenta de Staff
          </Link>
        </section>
      </main>
    </div>
  );
}
