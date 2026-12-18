interface SkeletonMusicProps {
  count?: number;
}

function SkeletonMusicItem() {
  return (
    <div className="skeleton-music flex w-full items-start gap-2.5">
      <div className="skeleton-music-thumbnail h-[90px] w-40 flex-none rounded-md bg-[#41434a]" />
      <div className="skeleton-music-info flex min-w-0 flex-1 flex-col gap-1">
        <div className="skeleton-line skeleton-line-medium mb-2 h-3.5 w-3/5 rounded bg-[#41434a]" />
        <div className="skeleton-line skeleton-line-short mb-2 h-3.5 w-2/5 rounded bg-[#41434a]" />
      </div>
    </div>
  );
}

export function SkeletonMusic({ count = 3 }: SkeletonMusicProps) {
  return (
    <div className="skeleton-musics">
      {Array.from({ length: count }, (_, i) => (
        <SkeletonMusicItem key={i} />
      ))}
    </div>
  );
}
