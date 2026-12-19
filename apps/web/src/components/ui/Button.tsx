'use client';

import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'success' | 'danger';
export type ButtonSize = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'tactile-btn-primary font-semibold',
  secondary: 'tactile-btn-secondary font-medium',
  ghost:
    'border border-transparent bg-transparent text-mc-text-secondary hover:bg-mc-hover hover:text-mc-text transition-colors',
  success:
    'border border-status-success-border bg-status-success text-white shadow-sm hover:brightness-105 active:translate-y-[1px] font-semibold transition',
  danger:
    'border border-status-critical-border bg-status-critical-bg text-status-critical hover:brightness-95 active:translate-y-[1px] font-semibold transition',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2 text-sm gap-2',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center rounded-ctrl disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    />
  );
}
