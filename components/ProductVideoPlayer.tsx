"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { VideoSource } from "@/lib/video";
import { SmartImage } from "./SmartImage";
import { VideoEmbed } from "./VideoEmbed";

/**
 * `useLayoutEffect` runs inside the click task, which is what browsers require
 * before they allow unmuted playback. The isomorphic wrapper keeps server
 * rendering quiet.
 */
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/* ------------------------------ youtube api ------------------------------ */

type YouTubePlayer = {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  destroy: () => void;
};

type YouTubeApi = {
  Player: new (
    element: HTMLElement,
    options: Record<string, unknown>,
  ) => YouTubePlayer;
};

type YouTubeWindow = Window & {
  YT?: YouTubeApi;
  onYouTubeIframeAPIReady?: () => void;
};

let youtubeApiPromise: Promise<YouTubeApi> | null = null;

function loadYouTubeApi(): Promise<YouTubeApi> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("No browser window."));
  }

  const host = window as YouTubeWindow;
  if (host.YT) return Promise.resolve(host.YT);
  if (youtubeApiPromise) return youtubeApiPromise;

  youtubeApiPromise = new Promise<YouTubeApi>((resolve, reject) => {
    const previous = host.onYouTubeIframeAPIReady;
    host.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (host.YT) resolve(host.YT);
      else reject(new Error("YouTube player API is unavailable."));
    };

    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      youtubeApiPromise = null;
      reject(new Error("YouTube player API could not load."));
    };
    document.head.appendChild(script);
  });

  return youtubeApiPromise;
}

/* --------------------------------- helpers -------------------------------- */

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

const iconButton =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 focus-visible:bg-white/15";

function PlayIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.53.85l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

function VolumeIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      {muted ? (
        <>
          <path d="m16 9 5 6" />
          <path d="m21 9-5 6" />
        </>
      ) : (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18 6a8.5 8.5 0 0 1 0 12" />
        </>
      )}
    </svg>
  );
}

function FullscreenIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {active ? (
        <>
          <path d="M9 4v5H4" />
          <path d="M15 4v5h5" />
          <path d="M9 20v-5H4" />
          <path d="M15 20v-5h5" />
        </>
      ) : (
        <>
          <path d="M4 9V4h5" />
          <path d="M20 9V4h-5" />
          <path d="M4 15v5h5" />
          <path d="M20 15v5h-5" />
        </>
      )}
    </svg>
  );
}

/* -------------------------------- component ------------------------------- */

export function ProductVideoPlayer({
  source,
  title,
  poster,
  autoPlay = true,
  autoStart = true,
  onClose,
  onEnded,
}: {
  source: VideoSource;
  title: string;
  poster?: string | null;
  autoPlay?: boolean;
  autoStart?: boolean;
  onClose?: () => void;
  onEnded?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const youtubeHostRef = useRef<HTMLDivElement>(null);
  const youtubePlayerRef = useRef<YouTubePlayer | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const volumeRef = useRef(1);
  const mutedRef = useRef(false);
  /** True only when the customer muted on purpose — never for autoplay policy. */
  const userMutedRef = useRef(false);
  const onEndedRef = useRef(onEnded);
  const lastYouTubeTimeRef = useRef(0);
  const endedNotifiedRef = useRef(false);

  const [started, setStarted] = useState(autoStart);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  const customControls = source.kind === "file" || source.kind === "youtube";

  /* A new link should start from the poster again, with sound on. */
  useEffect(() => {
    setStarted(autoStart);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setBuffering(false);
    setError(false);
    setMuted(false);
    setVolume(1);
    mutedRef.current = false;
    userMutedRef.current = false;
    volumeRef.current = 1;
    lastYouTubeTimeRef.current = 0;
    endedNotifiedRef.current = false;
  }, [source.src, autoStart]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  /*
   * Auto-hide the controls while a native video is playing. (An iframe
   * swallows mouse events, so hiding them for YouTube would make the controls
   * impossible to bring back.)
   */
  const canAutoHide = source.kind === "file";

  useEffect(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    if (!playing || !canAutoHide) {
      setControlsVisible(true);
      return;
    }
    hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 2500);
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [playing, canAutoHide]);

  function revealControls() {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    if (playing && canAutoHide) {
      hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 2500);
    }
  }

  /* Track fullscreen changes from the browser or the button. */
  useEffect(() => {
    const onChange = () => {
      setFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  /* Native video events. Layout effect so unmuted play() stays inside the
     click gesture — required for autoplay with sound on iOS/Android. */
  useIsomorphicLayoutEffect(() => {
    if (!started || source.kind !== "file") return;
    const video = videoRef.current;
    if (!video) return;

    const sync = () => {
      setCurrentTime(video.currentTime);
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      setMuted(video.muted);
      setVolume(video.volume);
    };
    const onPlay = () => {
      setPlaying(true);
      setError(false);
    };
    const onPause = () => setPlaying(false);
    const handleEnded = () => {
      setPlaying(false);
      setControlsVisible(true);
      onEndedRef.current?.();
    };
    const onWaiting = () => setBuffering(true);
    const onPlaying = () => {
      setBuffering(false);
      setPlaying(true);
    };
    const onError = () => {
      setError(true);
      setBuffering(false);
      setPlaying(false);
    };

    video.addEventListener("timeupdate", sync);
    video.addEventListener("loadedmetadata", sync);
    video.addEventListener("volumechange", sync);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("error", onError);

    // Sound is on by default at the device's current level; the customer can
    // mute with the speaker button. No poster fallback — it must start playing.
    video.muted = userMutedRef.current || volumeRef.current === 0;
    video.volume = volumeRef.current;
    if (autoPlay) void video.play().catch(() => setPlaying(false));

    return () => {
      video.removeEventListener("timeupdate", sync);
      video.removeEventListener("loadedmetadata", sync);
      video.removeEventListener("volumechange", sync);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("error", onError);
    };
  }, [started, source.kind, source.src, autoPlay]);

  /* YouTube IFrame API player. */
  useEffect(() => {
    if (!started || source.kind !== "youtube" || !source.id) return;

    let cancelled = false;
    let timer: number | undefined;
    let player: YouTubePlayer | null = null;

    lastYouTubeTimeRef.current = 0;
    endedNotifiedRef.current = false;
    setBuffering(true);

    const sync = () => {
      if (!player || cancelled) return;
      try {
        const nextTime = player.getCurrentTime() || 0;
        const nextDuration = player.getDuration() || 0;
        const previousTime = lastYouTubeTimeRef.current;

        // Shorts auto-loop without ever reporting the "ended" state, so treat
        // a jump from the end back to the start as the end of the video.
        if (
          !endedNotifiedRef.current &&
          nextDuration > 0 &&
          previousTime > 1 &&
          previousTime > nextDuration - 2 &&
          nextTime < 1
        ) {
          endedNotifiedRef.current = true;
          lastYouTubeTimeRef.current = nextTime;
          onEndedRef.current?.();
          return;
        }

        lastYouTubeTimeRef.current = nextTime;
        setCurrentTime(nextTime);
        if (nextDuration > 0) setDuration(nextDuration);
        setMuted(player.isMuted());
      } catch {
        /* the player is not ready yet */
      }
    };

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !youtubeHostRef.current) return;

        player = new YT.Player(youtubeHostRef.current, {
          videoId: source.id,
          host: "https://www.youtube-nocookie.com",
          playerVars: {
            autoplay: autoPlay ? 1 : 0,
            mute: 0,
            controls: 0,
            disablekb: 1,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled || !player) return;
              player.setVolume(Math.round(volumeRef.current * 100));
              // YouTube autoplays muted under browser policy; force sound on
              // unless the customer muted it, then start immediately.
              if (userMutedRef.current || volumeRef.current === 0) {
                player.mute();
              } else {
                player.unMute();
                setMuted(false);
              }
              if (autoPlay) {
                try {
                  player.playVideo();
                } catch {
                  /* player not ready */
                }
              }
              sync();
            },
            onStateChange: (event: { data: number }) => {
              if (cancelled) return;
              if (event.data === 1) {
                // The iframe can start muted even after onReady. Only respect a
                // mute the customer actually chose.
                if (!userMutedRef.current && volumeRef.current > 0) {
                  try {
                    player?.unMute();
                    player?.setVolume(Math.round(volumeRef.current * 100));
                    setMuted(false);
                  } catch {
                    /* player not ready */
                  }
                }
                setPlaying(true);
                setBuffering(false);
              } else if (event.data === 2) {
                setPlaying(false);
                setBuffering(false);
              } else if (event.data === 0) {
                setPlaying(false);
                setBuffering(false);
                setControlsVisible(true);
                if (!endedNotifiedRef.current) {
                  endedNotifiedRef.current = true;
                  onEndedRef.current?.();
                }
              } else if (event.data === 3) {
                setBuffering(true);
              }
            },
            onError: () => {
              if (cancelled) return;
              setError(true);
              setBuffering(false);
              setPlaying(false);
            },
          },
        });

        youtubePlayerRef.current = player;
        timer = window.setInterval(sync, 300);
      })
      .catch(() => {
        if (cancelled) return;
        setError(true);
        setBuffering(false);
      });

    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      youtubePlayerRef.current = null;
      try {
        player?.destroy();
      } catch {
        /* the iframe may already be gone */
      }
    };
  }, [started, source.kind, source.id, autoPlay]);

  const togglePlay = useCallback(() => {
    if (source.kind === "file") {
      const video = videoRef.current;
      if (!video) return;
      if (video.paused) {
        // If the browser muted it for autoplay, restore sound on this click.
        if (video.muted && !userMutedRef.current && volumeRef.current > 0) {
          video.muted = false;
          setMuted(false);
        }
        void video.play().catch(() => setError(true));
      } else {
        video.pause();
      }
      return;
    }

    if (source.kind === "youtube") {
      const player = youtubePlayerRef.current;
      if (!player) return;
      if (playing) {
        player.pauseVideo();
      } else {
        if (muted && !userMutedRef.current && volumeRef.current > 0) {
          player.unMute();
          player.setVolume(Math.round(volumeRef.current * 100));
          setMuted(false);
        }
        player.playVideo();
      }
    }
  }, [source.kind, playing, muted]);

  const seek = useCallback(
    (next: number) => {
      if (source.kind === "file") {
        const video = videoRef.current;
        if (!video) return;
        video.currentTime = next;
      } else if (source.kind === "youtube") {
        youtubePlayerRef.current?.seekTo(next, true);
        lastYouTubeTimeRef.current = next;
      }
      setCurrentTime(next);
    },
    [source.kind],
  );

  const toggleMute = useCallback(() => {
    if (source.kind === "file") {
      const video = videoRef.current;
      if (!video) return;
      video.muted = !video.muted;
      userMutedRef.current = video.muted;
      setMuted(video.muted);
      return;
    }

    if (source.kind === "youtube") {
      const player = youtubePlayerRef.current;
      if (!player) return;
      if (muted) {
        player.unMute();
        userMutedRef.current = false;
        setMuted(false);
      } else {
        player.mute();
        userMutedRef.current = true;
        setMuted(true);
      }
    }
  }, [source.kind, muted]);

  function changeVolume(next: number) {
    setVolume(next);
    setMuted(next === 0);
    userMutedRef.current = next === 0;

    if (source.kind === "file" && videoRef.current) {
      videoRef.current.volume = next;
      videoRef.current.muted = next === 0;
    } else if (source.kind === "youtube") {
      youtubePlayerRef.current?.setVolume(Math.round(next * 100));
      if (next > 0) youtubePlayerRef.current?.unMute();
    }
  }

  function toggleFullscreen() {
    const node = containerRef.current;
    if (!node) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void node.requestFullscreen?.().catch(() => undefined);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, input, a, select, textarea")) return;

    if (!started) {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        setStarted(true);
      }
      return;
    }

    if (!customControls) return;

    const key = event.key.toLowerCase();
    if (key === " " || key === "k") {
      event.preventDefault();
      togglePlay();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      seek(Math.max(0, currentTime - 5));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      seek(Math.min(duration || currentTime + 5, currentTime + 5));
    } else if (key === "m") {
      event.preventDefault();
      toggleMute();
    } else if (key === "f") {
      event.preventDefault();
      toggleFullscreen();
    } else if (key === "escape" && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onMouseMove={revealControls}
      onPointerDown={revealControls}
      onKeyDown={handleKeyDown}
      className="relative h-full w-full overflow-hidden bg-black outline-none"
      aria-label={`${title} player`}
    >
      {!started ? (
        <>
          {poster ? (
            <SmartImage
              src={poster}
              alt=""
              decorative
              sizes="(min-width:1024px) 45vw, 100vw"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-ink via-[#3a1b2b] to-[#7a2447]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-black/25" />

          <button
            type="button"
            onClick={() => setStarted(true)}
            className="group absolute inset-0 flex items-center justify-center"
            aria-label={`Play ${title}`}
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-strong shadow-[0_12px_34px_-12px_rgba(14,17,22,0.65)] transition-transform duration-200 group-hover:scale-105">
              <PlayIcon size={24} />
            </span>
          </button>
        </>
      ) : error ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-strong px-6 text-center text-white">
          <p className="text-[13px] text-white/80">This video could not be played.</p>
          <a
            href={source.src}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-white/30 px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-white/10"
          >
            Open video in a new tab ↗
          </a>
        </div>
      ) : (
        <>
          {source.kind === "file" && (
            <video
              ref={videoRef}
              src={source.src}
              poster={poster ?? undefined}
              playsInline
              preload="metadata"
              className="h-full w-full bg-black object-contain"
            >
              Sorry, your browser cannot play this video.
            </video>
          )}

          {source.kind === "youtube" && (
            <div className="absolute inset-0">
              <div ref={youtubeHostRef} className="h-full w-full" />
            </div>
          )}

          {(source.kind === "drive" ||
            source.kind === "vimeo" ||
            source.kind === "facebook") && (
            <VideoEmbed
              source={source}
              title={title}
              poster={poster}
              autoPlay={autoPlay}
            />
          )}

          {buffering && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="h-10 w-10 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            </div>
          )}

          {customControls && (
            <div
              className={`absolute inset-x-0 bottom-0 transition-opacity duration-200 ${
                controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            >
              <div className="bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3 pb-2 pt-10 sm:px-4">
                <input
                  type="range"
                  min={0}
                  max={duration || 0}
                  step={0.1}
                  value={Math.min(currentTime, duration || 0)}
                  onChange={(event) => seek(Number(event.target.value))}
                  className="h-1 w-full cursor-pointer accent-brand"
                  aria-label="Seek video"
                />

                <div className="mt-1 flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className={iconButton}
                    aria-label={playing ? "Pause video" : "Play video"}
                  >
                    {playing ? <PauseIcon /> : <PlayIcon />}
                  </button>

                  <span className="text-[11px] tabular-nums text-white/80" aria-live="off">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>

                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={toggleMute}
                      className={iconButton}
                      aria-label={muted ? "Unmute video" : "Mute video"}
                    >
                      <VolumeIcon muted={muted} />
                    </button>

                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={muted ? 0 : volume}
                      onChange={(event) => changeVolume(Number(event.target.value))}
                      className="hidden h-1 w-16 cursor-pointer accent-brand sm:block"
                      aria-label="Volume"
                    />

                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      className={iconButton}
                      aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
                    >
                      <FullscreenIcon active={fullscreen} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[18px] leading-none text-strong shadow-sm transition-colors hover:bg-white"
          aria-label="Close video"
        >
          ×
        </button>
      )}
    </div>
  );
}
