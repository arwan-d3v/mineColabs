'use client';

import dynamic from 'next/dynamic';
import { useDevice } from '@/lib/device-context';
import type { ShellViewProps } from './DesktopShell';

const DesktopShell = dynamic(() => import('./DesktopShell'), { ssr: true });
const MobileShell = dynamic(() => import('./MobileShell'), { ssr: false });

export function AppShell(props: ShellViewProps) {
  const { isMobileLayout, isHydrated } = useDevice();

  // Split rendering: separate Mobile (PWA / APK) shell tree from Desktop shell tree
  if (isHydrated && isMobileLayout) {
    return <MobileShell {...props} />;
  }

  return <DesktopShell {...props} />;
}
