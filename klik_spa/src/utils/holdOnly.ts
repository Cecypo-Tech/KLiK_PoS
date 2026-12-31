/**
 * A user who may not submit Sales Invoices, on a till that holds: they hold, a cashier or
 * manager completes. False until the server says so, and where holding is off - hiding Submit
 * there would leave no button at all.
 */
export function isHoldOnly(till: { can_submit_sales?: unknown; allow_holding_invoices?: unknown } | null | undefined): boolean {
  if (!till || till.can_submit_sales === undefined) return false;
  return !Number(till.can_submit_sales) && Boolean(Number(till.allow_holding_invoices));
}
