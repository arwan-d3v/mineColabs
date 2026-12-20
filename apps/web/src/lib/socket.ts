import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './api';

const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, '') || 'http://localhost:4000';

export function createRealtimeSocket(): Socket | null {
  if (!getAccessToken()) return null;

  return io(`${WS_BASE}/realtime`, {
    // Dynamic callback ensures reconnects always use the freshly rotated access token
    auth: (cb) => {
      cb({ token: getAccessToken() || '' });
    },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1500,
    reconnectionAttempts: Infinity,
  });
}
