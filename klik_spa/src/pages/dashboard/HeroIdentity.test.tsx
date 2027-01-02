import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import HeroIdentity from "./HeroIdentity";
import type { DashboardIdentity } from "../../utils/dashboardSummary";

const render = (over: Partial<DashboardIdentity>) =>
  renderToStaticMarkup(
    <HeroIdentity
      identity={{ billed: 0, credited: 0, collected: 0, credit: 0, write_off: 0, unexplained: 0, refunds_owed: 0, ...over } as DashboardIdentity}
      context={[]}
      formatMoney={(n) => `KSh ${n}`}
    />
  );
/** The class of the element that prints `value`. */
const toneOf = (html: string, value: string) => new RegExp(`class="([^"]*)">${value}<`).exec(html)?.[1] ?? "";

describe("HeroIdentity colours", () => {
  const html = render({ billed: 100, credited: 5, collected: 70, credit: 25 });

  it("shows money received in green and money still owed in amber", () => {
    expect(toneOf(html, "KSh 70")).toContain("text-green-");
    expect(toneOf(html, "KSh 25")).toContain("text-amber-");
  });

  it("leaves Billed and Credited plain: neither is cash in or out", () => {
    for (const value of ["KSh 100", "KSh 5"]) expect(toneOf(html, value)).toContain("text-gray-900");
  });

  it("colours nothing at zero", () => {
    expect(render({})).not.toMatch(/text-(green|amber)-/);
  });
});
