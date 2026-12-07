import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export const metadata = {
  title: 'Términos y Condiciones · D3KO',
  description: 'Términos y Condiciones de Uso y Aviso de Privacidad de D3KO y su Módulo EKO.',
};

export default function TerminosPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/login"
          className="inline-flex items-center gap-2 border border-current/25 px-3 py-2 text-xs font-bold hover:opacity-80"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver al acceso
        </Link>
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="D3KO" className="h-6 w-6 rounded-md" />
          <span className="text-xs font-extrabold tracking-widest uppercase opacity-75">D3KO LEGAL</span>
        </div>
      </div>

      <section className="deko-card p-6 sm:p-8 space-y-6">
        <header className="space-y-2 border-b border-current/15 pb-4">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#6ABD45]">
            <ShieldCheck className="h-4 w-4" />
            <span>Documento Legal · Vigencia 2026</span>
          </div>
          <h1 className="disp text-2xl sm:text-3xl font-extrabold">
            Términos y Condiciones y Aviso de Privacidad
          </h1>
          <p className="text-xs opacity-70">
            Última actualización: diciembre de 2026 · Plataforma Web Progresiva D3KO y Módulo EKO (México).
          </p>
        </header>

        <article className="space-y-5 text-xs sm:text-sm leading-relaxed opacity-90">
          <div className="space-y-1.5">
            <h2 className="text-sm font-extrabold uppercase tracking-wider">1. Aceptación y acceso obligatorio</h2>
            <p>
              El acceso y uso de la plataforma <strong>D3KO</strong> (incluyendo el módulo de audio sincronizado{' '}
              <strong>EKO</strong>, pedidos digitales en barra, boletos QR dinámicos y el juego social{' '}
              <strong>KARTA</strong>) requiere contar con una cuenta registrada e iniciar sesión. Al crear una cuenta
              o ingresar a la aplicación, aceptas estos Términos y Condiciones y nuestro Aviso de Privacidad.
            </p>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-sm font-extrabold uppercase tracking-wider">2. Requisitos de edad y eventos</h2>
            <p>
              Los eventos presenciales con venta o consumo de bebidas alcohólicas están dirigidos exclusivamente a
              personas mayores de <strong>18 años</strong> con identificación oficial vigente en puerta. D3KO y los
              foros aliados se reservan el derecho de admisión y de verificar la identidad del titular del boleto QR.
            </p>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-sm font-extrabold uppercase tracking-wider">3. Módulo EKO, Modo Enfoque y beneficios</h2>
            <p>
              El Módulo EKO transmite audio sincronizado al dispositivo del asistente y registra el tiempo de
              permanencia activa dentro de la pantalla de la aplicación (Modo Enfoque). Salir a otras aplicaciones o
              cambiar de pestaña pausa la reproducción y congela el contador sin penalización económica. Los beneficios
              obtenidos en la ruleta (como pases <strong>Sin Fila</strong>, descuentos o cortesías) son personales,
              intransferibles, válidos únicamente durante el evento activo y sujetos al inventario disponible en barra.
            </p>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-sm font-extrabold uppercase tracking-wider">4. Uso responsable de audio y dispositivo</h2>
            <p>
              Cada usuario es responsable del cuidado de su teléfono, batería, conectividad y del nivel de volumen de
              sus audífonos. Se recomienda mantener un volumen moderado para evitar fatiga o daño auditivo. D3KO no se
              hace responsable por fallas de red ajenas a la plataforma ni por extravío de dispositivos personales en el
              recinto.
            </p>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-sm font-extrabold uppercase tracking-wider">5. Pedidos en barra y conducta</h2>
            <p>
              Los pedidos realizados desde la app se procesan en tiempo real y se entregan al presentar el código de
              retiro asignado. Queda prohibido intentar manipular códigos QR, falsificar beneficios, interferir con la
              transmisión de audio o realizar pedidos fraudulentos, lo cual podrá derivar en la suspensión inmediata de
              la cuenta.
            </p>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-sm font-extrabold uppercase tracking-wider">
              6. Aviso de Privacidad (LFPDPPP — México)
            </h2>
            <p>
              En cumplimiento con la <em>Ley Federal de Protección de Datos Personales en Posesión de los Particulares</em>{' '}
              (LFPDPPP), te informamos que los datos personales recabados (nombre, correo electrónico, usuario opcional
              de Instagram, fotografía opcional para boleto QR y registros operativos de acceso, pedidos y tiempo en
              pista) se utilizan exclusivamente para: (i) autenticar tu cuenta y emitir boletos QR, (ii) procesar tus
              pedidos y beneficios en barra, (iii) operar el audio sincronizado EKO y notificaciones del evento, y (iv)
              evaluar métricas agregadas de usabilidad e interfaz.
            </p>
            <p>
              No vendemos ni cedemos tus datos personales a terceros ajenos a la operación del evento. Puedes ejercer tus
              derechos de Acceso, Rectificación, Cancelación u Oposición (<strong>ARCO</strong>) o solicitar la
              eliminación de tu cuenta contactando al equipo organizador de D3KO en el evento o por los canales
              oficiales del organizador.
            </p>
          </div>
        </article>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-current/15 pt-4">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 bg-[#6ABD45] px-4 py-2.5 text-xs font-extrabold uppercase text-black"
          >
            Entendido, ir a iniciar sesión
          </Link>
          <span className="text-[11px] opacity-60">D3KO · Ecosistema Digital de Eventos</span>
        </footer>
      </section>
    </main>
  );
}
