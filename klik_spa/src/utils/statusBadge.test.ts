import { describe, expect, it } from "vitest";
import { getStatusBadge } from "./statusBadge";

describe("getStatusBadge", () => {
  it.each([
    ["Paid", "green"],
    ["Unpaid", "yellow"],
    ["Partly Paid", "orange"],
    ["Overdue", "red"],
    ["Cancelled", "red"],
    ["Return", "purple"],
    ["Draft", "gray"],
    ["Needs Approval", "red"],
    ["Price Approved", "green"],
    ["Reported", "blue"],
    ["Not Cleared", "red"],
  ])("colours %s %s", (status, tone) => {
    expect(getStatusBadge(status)).toContain(`bg-${tone}-100`);
  });

  it("gives an unknown or missing status the neutral pill", () => {
    expect(getStatusBadge("Something New")).toContain("bg-gray-100");
    expect(getStatusBadge(undefined)).toContain("bg-gray-100");
  });
});
