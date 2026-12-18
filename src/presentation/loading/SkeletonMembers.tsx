interface SkeletonMembersProps {
  count?: number;
}

function SkeletonMemberItem() {
  return (
    <div className="skeleton-member mt-3 flex items-center gap-2.5">
      <div className="skeleton-avatar skeleton-member-avatar size-[34px] rounded-full bg-[#41434a]" />
      <div className="skeleton-member-name h-3.5 w-1/2 rounded bg-[#41434a]" />
    </div>
  );
}

export function SkeletonMembers({ count = 8 }: SkeletonMembersProps) {
  return (
    <div className="skeleton-members w-[220px] overflow-auto bg-surface p-5 px-3.5">
      {Array.from({ length: count }, (_, i) => (
        <SkeletonMemberItem key={i} />
      ))}
    </div>
  );
}
