import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './api';

const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, '') || 'http://localhost:4000';

export function createRealtimeSocket(): Socket | null {
  const token = getAccessToken();
  if (!token) return null;

  return io(`${WS_BASE}/realtime`, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1500,
    reconnectionAttempts: Infinity,
  });
}
