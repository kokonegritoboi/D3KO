import type { Metadata } from 'next';
import './globals.css';
import { EkoAudioProvider } from '@/components/EkoAudioProvider';

export const metadata: Metadata = {
  title: 'D3KO — Club Privado & EKO',
  description: 'Acceso por invitación, boletos QR, operación de barra/mesas y módulo EKO sin pantallas.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-black text-[#EBF1FF] antialiased">
        <EkoAudioProvider>{children}</EkoAudioProvider>
      </body>
    </html>
  );
}
