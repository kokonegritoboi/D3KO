import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { Ticket, UserCheck } from 'lucide-react';

export default async function InvitacionCodigoPage({
  params,
  searchParams,
}: {
  params: Promise<{ codigo: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { codigo } = await params;
  const { error: queryError } = await searchParams;
  const supabase = await createServerSupabase();

  const { data: preview } = await supabase.rpc('obtener_preview_invitacion', {
    p_codigo: codigo,
  });

  const info = preview as {
    valida: boolean;
    motivo?: string;
    evento_nombre?: string;
    evento_sede?: string;
    evento_fecha?: string;
    precio_boleto_mxn?: number;
    host_nombre?: string;
    host_instagram?: string | null;
  } | null;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && info?.valida && !queryError) {
    const { error: redeemErr } = await supabase.rpc('canjear_invitacion', {
      p_codigo: codigo,
    });

    if (!redeemErr) {
      redirect('/boleto?invitacion=ok');
    }

    return (
      <main className="mx-auto max-w-md px-4 py-10">
        <section className="deko-card border-[#BD9945]/60 p-6 space-y-4">
          <p className="text-[10px] font-bold tracking-[0.2em] text-[#BD9945]">[ INVITACIÓN ]</p>
          <h1 className="disp text-2xl">NO SE PUDO CANJEAR</h1>
          <p className="text-xs text-[#EBF1FF]/75">{redeemErr.message}</p>
          <Link
            href="/boleto"
            className="inline-block rounded-xl bg-[#EBF1FF] px-4 py-2 text-xs font-bold text-black"
          >
            Ir a mi perfil
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <section className="deko-card deko-bracket p-6 space-y-5">
        <div className="flex items-center gap-2 text-[#6ABD45]">
          <Ticket className="h-5 w-5" />
          <span className="text-[10px] font-bold tracking-[0.2em]">[ INVITACIÓN PRIVADA ]</span>
        </div>

        {!info?.valida ? (
          <>
            <h1 className="disp text-2xl">ENLACE NO DISPONIBLE</h1>
            <p className="text-xs text-[#EBF1FF]/70">
              {info?.motivo || 'Este enlace de invitación no existe o ya expiró.'}
            </p>
            <Link
              href="/"
              className="inline-block rounded-xl bg-[#EBF1FF] px-4 py-2 text-xs font-bold text-black"
            >
              Volver al inicio
            </Link>
          </>
        ) : (
          <>
            <div>
              <h1 className="disp text-2xl">{info.evento_nombre}</h1>
              <p className="mt-1 text-xs text-[#EBF1FF]/65">
                {info.evento_sede}
                {info.evento_fecha
                  ? ` · ${new Date(info.evento_fecha).toLocaleDateString('es-MX', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}`
                  : ''}
              </p>
            </div>

            <div className="rounded-xl border border-[#6ABD45]/40 bg-[#6ABD45]/10 p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-widest text-[#6ABD45]">
                <UserCheck className="h-3.5 w-3.5" />
                INVITADO POR
              </div>
              <p className="text-sm font-bold">{info.host_nombre}</p>
              {info.host_instagram && (
                <p className="text-xs text-[#EBF1FF]/70">{info.host_instagram}</p>
              )}
            </div>

            <p className="text-xs text-[#EBF1FF]/70">
              Este enlace es único y personal. Al iniciar sesión o crear tu cuenta quedarás
              vinculado automáticamente a tu anfitrión y se generará tu boleto QR.
            </p>

            {queryError && <p className="text-xs text-[#BD9945]">{queryError}</p>}

            <Link
              href={`/login?invite_code=${encodeURIComponent(codigo)}`}
              className="block w-full rounded-xl bg-[#6ABD45] py-3 text-center text-xs font-bold uppercase tracking-wider text-black"
            >
              Aceptar invitación y entrar
            </Link>
          </>
        )}
      </section>
    </main>
  );
}
