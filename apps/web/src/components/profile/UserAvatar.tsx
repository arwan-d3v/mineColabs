'use client';

interface UserAvatarProps {
  fullName?: string | null;
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
};

function getInitials(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean) return 'MC';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({
  fullName,
  avatarUrl,
  size = 'sm',
  className = '',
}: UserAvatarProps) {
  const sizeCls = SIZE_CLASSES[size];

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={fullName || 'User profile photo'}
        className={`${sizeCls} shrink-0 rounded-full border border-mc-border-strong object-cover shadow-sm ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={fullName || 'User avatar'}
      className={`${sizeCls} tactile-btn-primary flex shrink-0 select-none items-center justify-center rounded-full font-bold tracking-tight ${className}`}
    >
      {getInitials(fullName)}
    </div>
  );
}
