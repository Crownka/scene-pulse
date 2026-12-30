export function gmRoom(sessionId: string): string {
  return `session:${sessionId}:gm`;
}

export function playersRoom(sessionId: string): string {
  return `session:${sessionId}:players`;
}
