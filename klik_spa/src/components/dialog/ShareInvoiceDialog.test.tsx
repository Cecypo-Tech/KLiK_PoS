import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ShareInvoiceDialog from "./ShareInvoiceDialog";

vi.mock("react-toastify", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const invoice = {
  name: "INV-1", customer: "CUST-1", customer_name: "ACME Ltd", currency: "KES", grand_total: 1499.6, rounded_total: 1500,
  customer_email: "buyer@example.com", customer_mobile_no: "0700000000",
};
const render = (mode: "email" | "whatsapp" | "sms", over = {}) =>
  renderToStaticMarkup(<ShareInvoiceDialog mode={mode} invoice={{ ...invoice, ...over }} posDetails={null} onClose={() => {}} />);

describe("ShareInvoiceDialog", () => {
  it("opens the send form for the button that was tapped, never a payment form", () => {
    for (const [mode, title] of [["email", "Share via Email"], ["whatsapp", "Share via WhatsApp"], ["sms", "Share via SMS"]] as const) {
      const html = render(mode);
      expect(html).toContain(title);
      expect(html).not.toContain("Payment Methods");
    }
  });

  it("prefills the customer's name, email and phone", () => {
    expect(render("email")).toContain('value="buyer@example.com"');
    expect(render("email")).toContain('value="ACME Ltd"');
    expect(render("sms")).toContain('value="0700000000"');
  });

  it("prefers the invoice's own address contact", () => {
    expect(render("email", { customer_address_doc: { email_id: "accounts@example.com" } })).toContain('value="accounts@example.com"');
  });

  it("quotes the saved invoice's total, rounded as on the invoice", () => {
    expect(render("sms")).toContain("1,500.00");
    expect(render("sms", { rounded_total: 0 })).toContain("1,499.60");
  });
});
