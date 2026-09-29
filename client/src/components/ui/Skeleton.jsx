export function Skeleton({ className = '' }) {
  return (
    <div className={`animate-pulse bg-[#1E2A42]/60 rounded-xl ${className}`} />
  );
}

export function KpiSkeleton() {
  return (
    <div className="bg-[#141B2E] border border-[#1E2A42] rounded-2xl p-4 animate-pulse flex flex-col justify-between h-28">
      <div className="w-20 h-3 bg-[#1E2A42] rounded-md" />
      <div className="w-32 h-6 bg-[#1E2A42] rounded-md my-2" />
      <div className="w-24 h-3 bg-[#1E2A42] rounded-md" />
    </div>
  );
}

export function TableRowSkeleton({ cols = 6 }) {
  return (
    <tr className="border-b border-[#1E2A42]/60 animate-pulse">
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="h-4 bg-[#1E2A42]/60 rounded-md w-full" />
        </td>
      ))}
    </tr>
  );
}
