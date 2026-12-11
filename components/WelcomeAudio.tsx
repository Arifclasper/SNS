"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type AudioMode = "off" | "voice" | "music";

function playedKey(mode: "voice" | "music"): string {
  return `sns-welcome-played-${mode}`;
}

function mutedKey(mode: "voice" | "music"): string {
  return `sns-welcome-muted-${mode}`;
}

function hasPlayed(mode: "voice" | "music"): boolean {
  try {
    return window.sessionStorage.getItem(playedKey(mode)) === "1";
  } catch {
    return false;
  }
}

function markPlayed(mode: "voice" | "music") {
  try {
    window.sessionStorage.setItem(playedKey(mode), "1");
  } catch {
    /* private mode can block storage */
  }
}

function getSpeechSynthesis(): SpeechSynthesis | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  return window.speechSynthesis;
}

type SpeechHandlers = {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
};

function speak(text: string, handlers: SpeechHandlers = {}): boolean {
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

  utterance.onstart = () => handlers.onStart?.();
  utterance.onend = () => handlers.onEnd?.();
  utterance.onerror = () => handlers.onError?.();

  synth.speak(utterance);
  return true;
}

function stopSpeaking() {
  getSpeechSynthesis()?.cancel();
}

export function WelcomeAudio({
  mode,
  text,
  musicUrl,
  volume,
  loop,
}: {
  mode: AudioMode;
  text: string;
  musicUrl: string;
  volume: number;
  loop: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const voiceRunRef = useRef(0);
  const [muted, setMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const mutedRef = useRef(false);

  const effectiveMode: "voice" | "music" | null =
    mode === "off"
      ? null
      : mode === "music"
        ? musicUrl.trim()
          ? "music"
          : text.trim()
            ? "voice"
            : null
        : text.trim()
          ? "voice"
          : null;

  const showPlayer =
    effectiveMode !== null &&
    !finished &&
    (isPlaying || muted || !hasStarted);

  useEffect(() => {
    voiceRunRef.current += 1;
    stopSpeaking();
    setIsPlaying(false);
    setFinished(false);

    if (!effectiveMode) {
      mutedRef.current = false;
      setMuted(false);
      setHasStarted(false);
      return;
    }

    setHasStarted(hasPlayed(effectiveMode));

    let stored = false;
    try {
      stored = window.localStorage.getItem(mutedKey(effectiveMode)) === "1";
    } catch {
      /* private mode can block storage */
    }
    mutedRef.current = stored;
    setMuted(stored);
  }, [effectiveMode]);

  const startVoice = useCallback(() => {
    const run = voiceRunRef.current + 1;
    voiceRunRef.current = run;

    const accepted = speak(text, {
      onStart: () => {
        if (voiceRunRef.current !== run) return;
        setIsPlaying(true);
        setHasStarted(true);
        setFinished(false);
      },
      onEnd: () => {
        if (voiceRunRef.current !== run) return;
        setIsPlaying(false);
        setFinished(true);
      },
      onError: () => {
        if (voiceRunRef.current !== run) return;
        setIsPlaying(false);
        setFinished(true);
      },
    });

    // Keep the control mounted while the utterance is queued, before onstart fires.
    if (accepted) setIsPlaying(true);
    return accepted;
  }, [text]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !effectiveMode) return;
    audio.volume = Math.max(0, Math.min(100, volume)) / 100;
    audio.loop = loop;
  }, [effectiveMode, volume, loop]);

  useEffect(() => {
    if (effectiveMode !== "music" || !showPlayer) return;

    const audio = audioRef.current;
    if (!audio) return;

    const handlePlay = () => {
      setIsPlaying(true);
      setHasStarted(true);
      setFinished(false);
    };
    const handlePause = () => {
      setIsPlaying(false);
    };
    const handleEnded = () => {
      setIsPlaying(false);
      setFinished(true);
    };

    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", handleEnded);
    if (!audio.paused) setIsPlaying(true);

    return () => {
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", handleEnded);
    };
  }, [effectiveMode, showPlayer]);

  const playMusic = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    // Keep the wrapper (and <audio>) mounted while play() is starting/resuming.
    setIsPlaying(true);
    try {
      if (audio.ended) audio.currentTime = 0;
      await audio.play();
    } catch {
      setIsPlaying(false);
      /* Autoplay may still be refused; the sound button lets the customer retry. */
    }
  }, []);

  useEffect(() => {
    if (!effectiveMode || hasPlayed(effectiveMode)) return;

    const onGesture = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-welcome-audio]")) {
        return;
      }
      if (mutedRef.current) return;

      window.removeEventListener("click", onGesture);
      window.removeEventListener("keydown", onGesture);

      if (hasPlayed(effectiveMode)) return;
      markPlayed(effectiveMode);
      if (effectiveMode === "music") {
        void playMusic();
      } else {
        startVoice();
      }
    };

    window.addEventListener("click", onGesture);
    window.addEventListener("keydown", onGesture);
    return () => {
      window.removeEventListener("click", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, [effectiveMode, startVoice, playMusic]);

  useEffect(() => {
    return () => {
      voiceRunRef.current += 1;
      stopSpeaking();
      audioRef.current?.pause();
    };
  }, []);

  const toggleMute = useCallback(() => {
    if (!effectiveMode) return;
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    try {
      window.localStorage.setItem(mutedKey(effectiveMode), next ? "1" : "0");
    } catch {
      /* private mode can block storage */
    }

    if (next) {
      voiceRunRef.current += 1;
      stopSpeaking();
      audioRef.current?.pause();
      setIsPlaying(false);
      return;
    }

    if (effectiveMode === "music") {
      markPlayed("music");
      void playMusic();
      return;
    }

    if (startVoice()) markPlayed("voice");
  }, [effectiveMode, startVoice, playMusic]);

  if (!showPlayer) return null;

  return (
    <div data-welcome-audio="true" className="fixed bottom-4 left-4 z-30 print:hidden">
      {effectiveMode === "music" && (
        <audio
          ref={audioRef}
          src={musicUrl}
          loop={loop}
          preload="none"
          className="hidden"
        />
      )}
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
