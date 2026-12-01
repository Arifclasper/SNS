"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const PLAYED_KEY = "sns-welcome-played";
const MUTED_KEY = "sns-welcome-muted";

function getSpeechSynthesis(): SpeechSynthesis | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  return window.speechSynthesis;
}

function hasPlayed(): boolean {
  try {
    return window.sessionStorage.getItem(PLAYED_KEY) === "1";
  } catch {
    return false;
  }
}

function markPlayed() {
  try {
    window.sessionStorage.setItem(PLAYED_KEY, "1");
  } catch {
    /* private mode can block storage */
  }
}

function speak(text: string): boolean {
  const synth = getSpeechSynthesis();
  const message = text.trim();
  if (!synth || !message || typeof SpeechSynthesisUtterance === "undefined") {
    return false;
  }

  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.lang = "en-US";
  utterance.rate = 0.95;
  utterance.pitch = 1.05;

  const voices = synth.getVoices();
  const voice =
    voices.find((item) => /^en[-_]us$/i.test(item.lang ?? "")) ??
    voices.find((item) => /^en([-_]|$)/i.test(item.lang ?? ""));
  if (voice) utterance.voice = voice;

  synth.speak(utterance);
  return true;
}

function stopSpeaking() {
  getSpeechSynthesis()?.cancel();
}

export function WelcomeAudio({ enabled, text }: { enabled: boolean; text: string }) {
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);

  useEffect(() => {
    let stored = false;
    try {
      stored = window.localStorage.getItem(MUTED_KEY) === "1";
    } catch {
      /* private mode can block storage */
    }
    mutedRef.current = stored;
    setMuted(stored);
  }, []);

  useEffect(() => {
    if (!enabled || hasPlayed()) return;

    const onGesture = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-welcome-audio]")) {
        return;
      }
      if (mutedRef.current) return;

      window.removeEventListener("click", onGesture);
      window.removeEventListener("keydown", onGesture);

      if (hasPlayed()) return;
      markPlayed();
      speak(text);
    };

    window.addEventListener("click", onGesture);
    window.addEventListener("keydown", onGesture);
    return () => {
      window.removeEventListener("click", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, [enabled, text]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    try {
      window.localStorage.setItem(MUTED_KEY, next ? "1" : "0");
    } catch {
      /* private mode can block storage */
    }

    if (next) {
      stopSpeaking();
      return;
    }

    if (speak(text)) markPlayed();
  }, [text]);

  if (!enabled) return null;

  return (
    <div data-welcome-audio="true" className="fixed bottom-4 left-4 z-30 print:hidden">
      <button
        type="button"
        onClick={toggleMute}
        aria-label={muted ? "Unmute welcome message" : "Mute welcome message"}
        aria-pressed={muted}
        title={muted ? "Unmute welcome message" : "Mute welcome message"}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface/95 text-ink shadow-[0_8px_24px_-12px_rgba(14,17,22,0.4)] backdrop-blur transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-11 sm:w-11"
      >
        {muted ? (
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M11 5 6.5 8.5H4a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h2.5L11 19V5Z" />
            <path d="m16 9 5 5" />
            <path d="m21 9-5 5" />
          </svg>
        ) : (
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M11 5 6.5 8.5H4a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h2.5L11 19V5Z" />
            <path d="M15 8.5a5 5 0 0 1 0 7" />
            <path d="M17.8 6a9 9 0 0 1 0 12" />
          </svg>
        )}
      </button>
    </div>
  );
}
