import type { Metadata, Viewport } from 'next';
import { Antonio, Montserrat } from 'next/font/google';
import './globals.css';

const antonio = Antonio({
  subsets: ['latin'],
  weight: ['700'],
  variable: '--font-antonio',
});

const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-montserrat',
});

export const viewport: Viewport = {
  themeColor: '#061F33',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'Joaca Rugby Clube - App do Jogador',
  description:
    'App oficial de acompanhamento de atletas, treinos, performance e saúde do Joaca Rugby Clube — Florianópolis/SC',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Joaca Rugby',
  },
  icons: {
    icon: '/icon.png',
    apple: '/icon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${antonio.variable} ${montserrat.variable}`}>
      <body className="bg-[#ECEFF3] text-[#0A253A] font-sans antialiased min-h-screen flex flex-col">
        <div className="flex-1">{children}</div>
      </body>
    </html>
  );
}