"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const WelcomeAudio = dynamic(
  () => import("./WelcomeAudio").then((m) => m.WelcomeAudio),
  { ssr: false },
);

const VisitorTracker = dynamic(
  () => import("./VisitorTracker").then((m) => m.VisitorTracker),
  { ssr: false },
);

type DeferredWidgetsProps = {
  mode: "off" | "voice" | "music";
  text: string;
  musicUrl: string;
  volume: number;
  loop: boolean;
};

export function DeferredWidgets({
  mode,
  text,
  musicUrl,
  volume,
  loop,
}: DeferredWidgetsProps) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let idleId: number | null = null;
    let timeoutId: number | null = null;

    const enable = () => {
      if (!cancelled) setReady(true);
    };

    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(enable, { timeout: 1800 });
    } else {
      // Older browsers (notably Safari before 17) lack requestIdleCallback.
      timeoutId = window.setTimeout(enable, 1200);
    }

    return () => {
      cancelled = true;
      if (idleId !== null && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, []);

  if (!ready) return null;

  return (
    <>
      <WelcomeAudio
        mode={mode}
        text={text}
        musicUrl={musicUrl}
        volume={volume}
        loop={loop}
      />
      <VisitorTracker />
    </>
  );
}
