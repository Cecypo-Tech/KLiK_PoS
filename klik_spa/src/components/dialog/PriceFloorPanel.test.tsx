import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PriceFloorPanel from "./PriceFloorPanel";
import type { PriceFloor } from "../../utils/priceFloor";

vi.mock("react-toastify", () => ({ toast: {} }));

const floor = { enforced: true, rows: [{ idx: 1, item_code: "B", item_name: "Bulb", uom: "Nos", qty: 1, rate: 400, minimum: 450, price_list: "Retail" }] };
const render = (noApprovers?: boolean, shown: PriceFloor = floor) =>
  renderToStaticMarkup(
    <PriceFloorPanel
      floor={shown}
      authorisation={null}
      getPreviewPayload={() => null}
      formatMoney={(v) => String(v)}
      onAuthorised={() => {}}
      onFixPrices={() => {}}
      onAskManager={() => {}}
      noApprovers={noApprovers}
    />,
  );

describe("PriceFloorPanel", () => {
  it("offers Authorise and Ask manager", () => {
    const html = render(false);
    expect(html).not.toContain(`disabled=""`);
    expect(html).not.toContain("No approvers");
  });

  it("shows them disabled, saying why, where nobody can approve", () => {
    const html = render(true);
    expect(html.match(/disabled=""/g)?.length).toBe(2); // Authorise and Ask manager; Fix prices stays
    expect(html).toContain("No approvers are set up");
  });

  it("warns a user who may override, without blocking or offering a way through", () => {
    const html = render(false, { enforced: false, rows: [], warnings: ["Row 1 (Bulb): 400 is below the minimum of 450"] });
    expect(html).toContain("allowed by your role");
    expect(html).toContain("400 is below the minimum of 450");
    expect(html).not.toContain("<button");
    expect(render(false, { enforced: false, rows: [] })).toBe("");
  });
});
