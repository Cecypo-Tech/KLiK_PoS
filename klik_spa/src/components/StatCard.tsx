import type { ReactNode } from "react";

/** One figure at the top of a page: what it is, then the figure and a short note beside it. */
export default function StatCard({ icon, label, value, note }: {
  icon?: ReactNode;
  label: string;
  value: ReactNode;
  note?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex items-center gap-2">
        {icon}
        <p className="min-w-0 text-sm text-gray-600 [overflow-wrap:anywhere] dark:text-gray-300">{label}</p>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-base font-bold tabular-nums text-gray-900 dark:text-white lg:text-lg">{value}</span>
        {note && <span className="text-xs text-gray-500 dark:text-gray-400">{note}</span>}
      </div>
    </div>
  );
}
