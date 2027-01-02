import { describe, expect, it } from "vitest";
import type { ReturnItem } from "../services/returnService";
import { lineKey, withReturnQty } from "./returnLines";

const line = (name: string | undefined, item_code: string, available_qty = 1): ReturnItem => ({
  name,
  item_code,
  item_name: item_code,
  qty: available_qty,
  rate: 2800,
  amount: 2800 * available_qty,
  returned_qty: 0,
  available_qty,
  return_qty: 0,
});

describe("withReturnQty", () => {
  it("changes only the picked line when one item is sold on two lines", () => {
    const items = [line("row5", "HA847"), line("row6", "HA864"), line("row7", "HA847")];
    const next = withReturnQty(items, "row5", 1);
    expect(next.map((item) => item.return_qty)).toEqual([1, 0, 0]);
  });

  it("keeps the quantity between zero and what is left", () => {
    const items = [line("row1", "HA772", 3)];
    expect(withReturnQty(items, "row1", 5)[0]?.return_qty).toBe(3);
    expect(withReturnQty(items, "row1", -1)[0]?.return_qty).toBe(0);
    expect(withReturnQty(items, "row1", 1.005)[0]?.return_qty).toBe(1);
  });

  it("falls back to the item code for a line without a row name", () => {
    expect(lineKey(line(undefined, "HA772"))).toBe("HA772");
  });
});
