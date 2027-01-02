import { useEffect } from "react";
import SharingInterface from "./SharingInterface";
import { useInvoiceSharing } from "../../hooks/useInvoiceSharing";
import { formatCurrencyWithSymbol } from "../../utils/currency";

interface ShareInvoiceDialogProps {
  mode: "email" | "whatsapp" | "sms";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  invoice: any;
  posDetails: unknown;
  onClose: () => void;
}

/** Sends a saved invoice: the form a completed sale offers, with no payment screen behind it. */
export default function ShareInvoiceDialog({ mode, invoice, posDetails, onClose }: ShareInvoiceDialogProps) {
  const total = invoice.rounded_total || invoice.grand_total;
  const sharing = useInvoiceSharing({
    sharingMode: mode,
    customer: {
      email: invoice.customer_address_doc?.email_id || invoice.customer_email || "",
      phone: invoice.customer_address_doc?.phone || invoice.customer_mobile_no || "",
      name: invoice.customer_name || invoice.customer || "",
    },
    invoiceName: invoice.name || "",
    invoiceTotal: formatCurrencyWithSymbol(total, invoice.currency),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 md:p-4">
      <div role="dialog" aria-modal="true" aria-label="Share invoice" className="h-full w-full overflow-y-auto bg-white p-4 dark:bg-gray-800 md:h-auto md:max-h-[90vh] md:max-w-lg md:rounded-xl md:p-6">
        {/* Closing the form and a finished send both end here. */}
        <SharingInterface
          sharingMode={mode}
          setSharingMode={() => onClose()}
          invoiceData={invoice}
          calculations={{ grandTotal: total }}
          displayCurrencySymbol={invoice.currency}
          posDetails={posDetails}
          {...sharing}
        />
      </div>
    </div>
  );
}
