import { SessionConsole } from '@/components/session/SessionConsole';

interface SessionPageProps {
  params: Promise<{ inviteCode: string }>;
}

export default async function SessionPage({ params }: SessionPageProps) {
  const { inviteCode } = await params;
  return <SessionConsole inviteCode={decodeURIComponent(inviteCode)} />;
}
