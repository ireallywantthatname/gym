"use client";

import type { CSSProperties } from "react";

interface MetroProgressBarProps {
  active: boolean;
}

const DOTS = [0, 1, 2, 3, 4] as const;

export function MetroProgressBar({ active }: MetroProgressBarProps) {
  if (!active) {
    return null;
  }

  return (
    <div
      role="progressbar"
      aria-label="loading workouts"
      aria-busy="true"
      className="pointer-events-none fixed top-0 right-0 left-0 z-50 h-1 overflow-hidden"
    >
      {DOTS.map((dot) => (
        <span
          key={dot}
          style={{ "--dot-i": dot } as CSSProperties}
          className="metro-progress-dot absolute top-0 left-0 h-1 w-1 bg-[var(--metro-accent)]"
        />
      ))}
    </div>
  );
}
