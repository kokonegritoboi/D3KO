import type { Metadata } from 'next';
import './globals.css';
import { EkoAudioProvider } from '@/components/EkoAudioProvider';
import { ThemeLabProvider } from '@/components/ThemeLabProvider';
import { DekoNav } from '@/components/DekoNav';
import { OrderReadyNotifier } from '@/components/OrderReadyNotifier';
import { TesterLabPanel } from '@/components/TesterLabPanel';

export const metadata: Metadata = {
  title: 'D3KO — Club Privado, Barra & EKO',
  description: 'Pedidos desde tu celular, boletos QR, operación por rol, módulo EKO y juego de cartas KARTA.',
  manifest: '/manifest.json',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" data-theme="tema-1" data-mode="dark">
      <body className="min-h-[100dvh] bg-black text-[#EBF1FF] antialiased">
        <ThemeLabProvider>
        <EkoAudioProvider>
          <DekoNav />
          <OrderReadyNotifier />
          <TesterLabPanel />
          <div className="min-h-[100dvh] pb-24 transition-all duration-200 md:pb-8 md:pl-[var(--deko-sidebar-w,228px)]">
            {children}
          </div>
        </EkoAudioProvider>
        </ThemeLabProvider>
      </body>
    </html>
  );
}
