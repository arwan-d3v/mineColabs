'use client';

import dynamic from 'next/dynamic';
import type { NetworkMapLayer, NetworkMapProps } from './NetworkMapClient';

const NetworkMapClient = dynamic(() => import('./NetworkMapClient'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[380px] w-full items-center justify-center rounded-panel border border-cyan-500/25 bg-[#09121c] text-xs font-medium text-cyan-200/80">
      Initializing Site Network Map...
    </div>
  ),
});

export type { NetworkMapLayer, NetworkMapProps };

export function NetworkMap(props: NetworkMapProps) {
  return <NetworkMapClient {...props} />;
}
