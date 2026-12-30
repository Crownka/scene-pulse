import { Suspense } from 'react';
import { LobbyClient } from '@/components/LobbyClient';

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-obsidian text-sm text-slate-400">
          A carregar Scene Pulse...
        </div>
      }
    >
      <LobbyClient />
    </Suspense>
  );
}
