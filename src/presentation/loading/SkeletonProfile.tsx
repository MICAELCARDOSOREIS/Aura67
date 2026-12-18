interface SkeletonProfileProps {
  count?: number;
}

function SkeletonProfileItem() {
  return (
    <div className="skeleton-profile mt-3 flex items-center gap-2.5">
      <div className="skeleton-avatar skeleton-profile-avatar size-[34px] rounded-full bg-[#41434a]" />
      <div className="skeleton-profile-info min-w-0 flex-1">
        <div className="skeleton-line skeleton-line-medium mb-2 h-3.5 w-3/5 rounded bg-[#41434a]" />
        <div className="skeleton-line skeleton-line-short mb-2 h-3.5 w-2/5 rounded bg-[#41434a]" />
      </div>
    </div>
  );
}

export function SkeletonProfile({ count = 3 }: SkeletonProfileProps) {
  return (
    <div className="skeleton-profiles">
      {Array.from({ length: count }, (_, i) => (
        <SkeletonProfileItem key={i} />
      ))}
    </div>
  );
}
