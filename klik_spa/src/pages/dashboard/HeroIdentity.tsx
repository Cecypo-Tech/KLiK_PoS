import { AlertTriangle } from "lucide-react";
import type { DashboardIdentity } from "../../utils/dashboardSummary";

interface Props {
  identity: DashboardIdentity;
  context: string[];
  formatMoney: (amount: number) => string;
}

/**
 * Billed, credited, collected, balance — the four figures that answer "where is my money",
 * and billed less credited less collected is the balance (write-offs and refunds still
 * owed get their own lines). A return follows the sale it is against, so a credit note
 * issued days later still shows here, against the sale it reduced.
 */
export default function HeroIdentity({ identity, context, formatMoney }: Props) {
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  const creditedNote = [
    identity.credited_notes ? plural(identity.credited_notes, "credit note") : "",
    identity.credited_outside ? `${formatMoney(identity.credited_outside)} issued outside this period or till` : "",
  ]
    .filter(Boolean)
    .join(", ");
  const collectedNote = [
    identity.collected_later ? `${formatMoney(identity.collected_later)} on account` : "",
    identity.refunded_outside ? `${formatMoney(identity.refunded_outside)} refunded outside this period or till` : "",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800 sm:p-5">
      <div className="grid grid-cols-2 gap-4">
        <Figure label="Billed" value={formatMoney(identity.billed)} />
        <Figure label="Credited" value={formatMoney(identity.credited)} note={creditedNote || undefined} />
        <Figure
          label="Collected"
          value={formatMoney(identity.collected)}
          note={collectedNote || undefined}
          tone={identity.collected > 0 ? "in" : undefined}
        />
        <Figure
          label="Balance"
          value={formatMoney(identity.credit)}
          note={
            identity.credit_invoices
              ? `${plural(identity.credit_invoices, "invoice")}, ${plural(identity.credit_customers, "customer")}`
              : undefined
          }
          tone={identity.credit ? "warn" : undefined}
        />
      </div>

      <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">{context.join(" · ")}</p>

      {identity.returned_earlier?.count > 0 && (
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {`${formatMoney(identity.returned_earlier.amount)} returned here against sales outside this period or till (${plural(identity.returned_earlier.count, "credit note")}), counted with those sales`}
          {identity.returned_earlier.refunded > 0 &&
            `; ${formatMoney(identity.returned_earlier.refunded)} of it was refunded from here and is in Collected by method`}
        </p>
      )}

      {identity.write_off !== 0 && (
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {formatMoney(identity.write_off)} written off
        </p>
      )}

      {identity.refunds_owed > 0 && (
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {formatMoney(identity.refunds_owed)} of refunds still owed to customers
        </p>
      )}

      {identity.outside_tills && identity.outside_tills.invoices > 0 && (
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {`${formatMoney(identity.outside_tills.amount)} more billed off these tills (${plural(identity.outside_tills.invoices, "invoice")}), not counted here`}
        </p>
      )}

      {identity.unexplained !== 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {formatMoney(identity.unexplained)} does not add up. Billed less credited and
            collected should equal the balance; check these invoices for a journal entry or
            a reconciliation that settled them another way.
          </span>
        </p>
      )}
    </section>
  );
}

/** Only cash carries a colour: received is green, still owed amber. Billed and Credited are
 * documents, and neither is money in or out. */
const TONE = {
  in: "text-green-700 dark:text-green-400",
  warn: "text-amber-600 dark:text-amber-400",
  plain: "text-gray-900 dark:text-white",
};

function Figure({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "in" | "warn";
}) {
  return (
    <div>
      <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
      <p
        className={`font-bold tabular-nums tracking-tight text-lg sm:text-2xl ${TONE[tone ?? "plain"]}`}
      >
        {value}
      </p>
      {note && <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{note}</p>}
    </div>
  );
}
