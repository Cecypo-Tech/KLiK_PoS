import type { ReturnItem } from "../services/returnService";

/** The sale's line. Not the item code: one item may be sold on two lines. */
export const lineKey = (item: ReturnItem): string => item.name || item.item_code;

/** `items` with one line's return quantity set, kept between zero and what is left of it. */
export const withReturnQty = (items: ReturnItem[], key: string, qty: number): ReturnItem[] =>
  items.map((item) =>
    lineKey(item) === key
      ? { ...item, return_qty: Math.max(0, Math.min(Math.round(qty * 100) / 100, item.available_qty)) }
      : item,
  );
