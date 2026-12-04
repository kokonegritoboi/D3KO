import type { Metadata } from 'next';
import './globals.css';
import { EkoAudioProvider } from '@/components/EkoAudioProvider';
import { DekoNav } from '@/components/DekoNav';
import { OrderReadyNotifier } from '@/components/OrderReadyNotifier';

export const metadata: Metadata = {
  title: 'D3KO — Club Privado, Barra & EKO',
  description: 'Pedidos desde tu celular, boletos QR, operación por rol, módulo EKO y juego de cartas KARTA.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-[100dvh] bg-black text-[#EBF1FF] antialiased">
        <EkoAudioProvider>
          <DekoNav />
          <OrderReadyNotifier />
          <div className="min-h-[100dvh] pb-24 transition-all duration-200 md:pb-8 md:pl-[var(--deko-sidebar-w,228px)]">
            {children}
          </div>
        </EkoAudioProvider>
      </body>
    </html>
  );
}
