'use client';

import { type ReactNode } from 'react';

interface SkeletonProps {
  className?: string;
  /** Number of skeleton lines (for text placeholders) */
  lines?: number;
  /** Render a custom skeleton shape */
  children?: ReactNode;
}

/** Pulse-animated skeleton placeholder for loading states */
export function Skeleton({ className = '', lines, children }: SkeletonProps) {
  if (children) {
    return (
      <div className={`animate-pulse rounded-md bg-studio-border/50 ${className}`}>
        {children}
      </div>
    );
  }

  if (lines) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: lines }).map((_, i) => (
          <div
            key={i}
            className={`animate-pulse rounded-md bg-studio-border/50 h-4 ${className}`}
            style={{ width: `${100 - (i % 3) * 15}%` }}
          />
        ))}
      </div>
    );
  }

  return <div className={`animate-pulse rounded-md bg-studio-border/50 h-16 ${className}`} />;
}

/** Card-level skeleton for panel loading states */
export function SkeletonCard() {
  return (
    <div className="rounded-lg border border-studio-border p-4 space-y-3">
      <Skeleton className="h-6 w-1/3" />
      <Skeleton lines={3} />
      <div className="flex gap-2 pt-2">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-20" />
      </div>
    </div>
  );
}

/** Asset grid skeleton */
export function SkeletonAssetGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="aspect-square rounded-lg" />
      ))}
    </div>
  );
}
