"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { HomepageAudioMode } from "@/lib/homepage-content";

const WelcomeAudio = dynamic(
  () => import("./WelcomeAudio").then((module) => module.WelcomeAudio),
  { ssr: false },
);

type IdleWindow = Window & {
  requestIdleCallback?: (
    callback: () => void,
    options?: { timeout: number },
  ) => number;
  cancelIdleCallback?: (handle: number) => void;
};

/**
 * Keeps the welcome-audio client bundle out of the first paint. The component
 * mounts after the browser is idle (or shortly after load on Safari), so the
 * homepage's LCP and main thread stay free.
 */
export function DeferredWelcomeAudio(props: {
  mode: HomepageAudioMode;
  text: string;
  musicUrl: string;
  volume: number;
  loop: boolean;
}) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const idleWindow = window as IdleWindow;
    let timeout: number | null = null;
    let idleHandle: number | null = null;

    const enable = () => setReady(true);

    if (typeof idleWindow.requestIdleCallback === "function") {
      idleHandle = idleWindow.requestIdleCallback(enable, { timeout: 2500 });
    } else {
      timeout = window.setTimeout(enable, 1800);
    }

    return () => {
      if (idleHandle !== null && typeof idleWindow.cancelIdleCallback === "function") {
        idleWindow.cancelIdleCallback(idleHandle);
      }
      if (timeout !== null) window.clearTimeout(timeout);
    };
  }, []);

  if (!ready) return null;

  return <WelcomeAudio {...props} />;
}
