'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { DekoNav } from '@/components/DekoNav';
import { ShieldCheck } from 'lucide-react';

export default function StaffRegistroPage() {
  const params = useParams<{ token: string }>();
  const [nombre, setNombre] = useState('');
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [registrado, setRegistrado] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim() || !usuario.trim() || password.length < 6) return;
    setRegistrado(true);
  }

  return (
    <div className="min-h-screen bg-black text-[#EBF1FF]">
      <DekoNav />
      <main className="mx-auto max-w-md px-4 py-12">
        <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6">
          <div className="flex items-center gap-2 text-[#6ABD45]">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-[10px] font-bold tracking-[0.2em]">ALTA PRIVADA DE STAFF</span>
          </div>
          <h1 className="disp mt-2 text-2xl">CREAR PERFIL OPERATIVO</h1>
          <p className="mt-1 text-[11px] text-[#EBF1FF]/60">
            Enlace asignado: <span className="text-[#6ABD45]">{params.token}</span>
          </p>

          {registrado ? (
            <div className="mt-6 rounded-xl border border-[#6ABD45]/50 bg-[#6ABD45]/10 p-4 text-xs text-[#6ABD45]">
              Perfil creado como <strong>STAFF</strong>. Ya puedes entrar al Panel operativo.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-3">
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Tu nombre"
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
              />
              <input
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                placeholder="Usuario o correo"
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Contraseña (mín. 6 caracteres)"
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-[#6ABD45] py-2.5 text-xs font-bold uppercase tracking-wider text-black"
              >
                Activar cuenta staff
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
