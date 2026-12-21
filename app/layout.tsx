import type { Metadata, Viewport } from 'next';
import { Antonio, Montserrat } from 'next/font/google';
import './globals.css';
import { EscudoJoaca } from '../components/EscudoJoaca';
import Link from 'next/link';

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
  themeColor: '#011c2e',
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
      <body className="bg-[#01263E] text-[#E1E0D5] font-sans antialiased min-h-screen flex flex-col">
        {/* Barra Institucional Oficial do Joaca Rugby Clube */}
        <div className="bg-[#011c2e] border-b border-[#0B5A86]/60 px-4 py-2.5 print:hidden">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <Link href="/" className="flex items-center gap-3 group">
              <EscudoJoaca className="w-9 h-10 shrink-0 transition-transform group-hover:scale-105" />
              <div>
                <span className="block font-display text-lg tracking-wider uppercase text-white leading-none">
                  JOACA RUGBY CLUBE
                </span>
                <span className="block text-[11px] text-[#93CEEB] font-medium tracking-wide mt-0.5">
                  Florianópolis • SC
                </span>
              </div>
            </Link>

            <span className="hidden sm:inline-block text-[11px] uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#0B5A86]/40 text-[#93CEEB] border border-[#93CEEB]/30 font-semibold">
              App do Jogador & Comissão
            </span>
          </div>
        </div>

        <main className="flex-1">{children}</main>

        {/* Rodapé Institucional */}
        <footer className="border-t border-[#0B5A86]/40 py-4 px-4 text-center text-[11px] text-[#93CEEB]/70 print:hidden">
          Joaca Rugby Clube • CNPJ 12.196.918/0001-37 • Toca da Coruja — Florianópolis/SC
        </footer>
      </body>
    </html>
  );
}