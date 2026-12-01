import type { VideoSource } from "@/lib/video";

function withAutoplay(source: VideoSource) {
  if (source.kind === "facebook") {
    return `${source.src}${source.src.includes("?") ? "&" : "?"}autoplay=true`;
  }
  const { src } = source;
  return `${src}${src.includes("?") ? "&" : "?"}autoplay=1`;
}

/**
 * Renders a product video. `autoPlay` should only be set after the visitor has
 * clicked the video, so browsers allow playback.
 */
export function VideoEmbed({
  source,
  title,
  poster,
  autoPlay = false,
}: {
  source: VideoSource;
  title: string;
  poster?: string | null;
  autoPlay?: boolean;
}) {
  if (source.kind === "file") {
    return (
      <video
        src={source.src}
        poster={poster ?? undefined}
        controls
        autoPlay={autoPlay}
        playsInline
        preload="metadata"
        className="h-full w-full bg-black object-contain"
      >
        Sorry, your browser cannot play this video.
      </video>
    );
  }

  return (
    <iframe
      src={autoPlay ? withAutoplay(source) : source.src}
      title={title}
      className="h-full w-full border-0 bg-black"
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
