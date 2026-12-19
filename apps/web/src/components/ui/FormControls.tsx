'use client';

import React from 'react';

export function FieldLabel({
  children,
  htmlFor,
  className = '',
}: {
  children: React.ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={`mb-1.5 block text-xs font-semibold text-mc-text-secondary ${className}`}
    >
      {children}
    </label>
  );
}

export function TextInput({
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`tactile-input w-full rounded-ctrl px-3 py-2 text-sm placeholder:text-mc-text-secondary/70 disabled:opacity-60 ${className}`}
      {...props}
    />
  );
}

export function SelectInput({
  className = '',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`tactile-input w-full rounded-ctrl px-3 py-2 text-sm disabled:opacity-60 ${className}`}
      {...props}
    />
  );
}

export function TextAreaInput({
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`tactile-input w-full rounded-ctrl px-3 py-2 text-sm placeholder:text-mc-text-secondary/70 disabled:opacity-60 ${className}`}
      {...props}
    />
  );
}
