/**
 * VideoPlayer — renders an HTML5 video or a placeholder when no source is available.
 */

interface VideoPlayerProps {
  src: string | null | undefined;
  title: string;
}

export function VideoPlayer({ src, title }: VideoPlayerProps) {
  if (!src) {
    return (
      <div className="flex items-center justify-center w-full h-48 rounded-lg bg-surface-2 text-text-muted text-body-sm">
        Video content unavailable
      </div>
    );
  }

  return (
    <video controls width="100%" src={src} className="rounded-lg">
      {title}
    </video>
  );
}
