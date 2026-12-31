import { describe, expect, it } from "vitest";
import { isHoldOnly } from "./holdOnly";

describe("isHoldOnly", () => {
  it("is a user who cannot submit, on a till that holds", () => {
    expect(isHoldOnly({ can_submit_sales: 0, allow_holding_invoices: 1 })).toBe(true);
  });
  it("is not a user who can submit", () => {
    expect(isHoldOnly({ can_submit_sales: 1, allow_holding_invoices: 1 })).toBe(false);
  });
  it("needs a till that holds, or the user would have no button at all", () => {
    expect(isHoldOnly({ can_submit_sales: 0, allow_holding_invoices: 0 })).toBe(false);
  });
  it("is false before the till has loaded, or from a server that does not say", () => {
    expect(isHoldOnly(null)).toBe(false);
    expect(isHoldOnly({ allow_holding_invoices: 1 })).toBe(false);
  });
});
