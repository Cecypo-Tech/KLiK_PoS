const TONES = {
  green: "bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400",
  yellow: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400",
  orange: "bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-400",
  red: "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400",
  purple: "bg-purple-100 text-purple-800 dark:bg-purple-900/20 dark:text-purple-400",
  blue: "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400",
  gray: "bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-400",
};

/** Every status with a colour of its own; the rest (Draft, Held, Open, Not Reported) are gray. */
const STATUS_TONE: Record<string, keyof typeof TONES> = {
  paid: "green",
  completed: "green",
  unpaid: "yellow",
  "partly paid": "orange",
  refunded: "orange",
  overdue: "red",
  cancelled: "red",
  return: "purple",
  // Held orders and quotes
  "approval pending": "yellow",
  "needs approval": "red",
  "price approved": "green",
  "partially ordered": "green",
  ordered: "green",
  expired: "red",
  lost: "red",
  // ZATCA submission
  pending: "yellow",
  reported: "blue",
  cleared: "green",
  "not cleared": "red",
};

/** The one status pill, so a status looks the same on every page. */
export function getStatusBadge(status?: string | null): string {
  const tone = STATUS_TONE[(status || "").toLowerCase()] ?? "gray";
  return `px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ${TONES[tone]}`;
}
