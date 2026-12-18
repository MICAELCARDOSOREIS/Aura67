interface SkeletonChatProps {
  count?: number;
}

function SkeletonChatItem() {
  return (
      <article className="message skeleton grid grid-cols-[40px_minmax(0,1fr)] items-start gap-3 px-4 py-1.5">
      <div className="skeleton-avatar size-10 rounded-full bg-[#41434a]" />
      <div className="message-content">
        <div className="skeleton-meta">
          <div className="skeleton-line skeleton-line-short mb-2 h-3.5 w-2/5 rounded bg-[#41434a]" />
          <div className="skeleton-line mb-2 h-3.5 rounded bg-[#41434a]" />
        </div>
        <div className="skeleton-body">
          <div className="skeleton-line mb-2 h-3.5 rounded bg-[#41434a]" />
          <div className="skeleton-line mb-2 h-3.5 rounded bg-[#41434a]" />
          <div className="skeleton-line short mb-2 h-3.5 w-3/5 rounded bg-[#41434a]" />
        </div>
      </div>
    </article>
  );
}

export function SkeletonChat({ count = 5 }: SkeletonChatProps) {
  return (
    <div className="skeleton-chat" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <SkeletonChatItem key={i} />
      ))}
    </div>
  );
}
