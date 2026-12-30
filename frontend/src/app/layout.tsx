import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Scene Pulse — Consola Colaborativa de RPG Narrativo',
  description:
    'Consola tática em tempo real para mesas de RPG narrativas: ritmo de cena, relógios SVG, Fog of Information e fluxo Markdown-First.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt" className="dark">
      <body className="min-h-screen bg-obsidian text-slate-100 antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
        {children}
      </body>
    </html>
  );
}
