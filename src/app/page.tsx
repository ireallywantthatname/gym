import { Suspense } from "react";
import { GymApp } from "@/components/gym/GymApp";

function GymAppFallback() {
  return (
    <main className="metro-stage min-h-dvh w-full bg-[var(--metro-bg)] text-[var(--metro-fg)]" />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<GymAppFallback />}>
      <GymApp />
    </Suspense>
  );
}
