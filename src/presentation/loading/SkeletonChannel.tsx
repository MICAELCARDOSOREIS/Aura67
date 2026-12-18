interface SkeletonChannelProps {
  count?: number;
}

function SkeletonChannelItem() {
  return (
    <button
      type="button"
      className="skeleton-channel flex min-h-9 w-full items-center gap-2 rounded-md px-[9px] py-1 text-muted"
      disabled
      aria-busy="true"
    >
      <div className="skeleton-channel-icon size-5 rounded bg-[#41434a]" />
      <span className="skeleton-channel-name h-3.5 w-3/5 rounded bg-[#41434a]" />
    </button>
  );
}

export function SkeletonChannel({ count = 6 }: SkeletonChannelProps) {
  return (
    <div className="skeleton-channels" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <SkeletonChannelItem key={i} />
      ))}
    </div>
  );
}
