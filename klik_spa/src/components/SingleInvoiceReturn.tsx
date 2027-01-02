import { useState, useEffect } from "react";
import {
  X,
  RotateCcw,
  AlertTriangle,
  CheckCircle,
  Minus,
  Plus
} from "lucide-react";
import { toast } from "react-toastify";
import { formatAmount, formatCurrencyWithSymbol, getCurrencySymbol } from "../utils/currency";
import { creditNoteLine, processReturnLabel } from "./returnCopy";
import { usePOSProfileStore } from "../stores/posProfileStore";
import { usePaymentModes } from "../hooks/usePaymentModes";
import { cashRefundModes, defaultCashRefundMode } from "../utils/returnModes";
import { createPartialReturn, type FixedCharge, type ReturnCredit, type ReturnItem } from "../services/returnService";
import { fixedChargeReturned, returnedValue, returnedValueWithTax, returnsAnyFixedCharge } from "../utils/returnFixedCharges";
import { lineKey, withReturnQty } from "../utils/returnLines";
import { getItemDisplayName } from "../utils/itemDisplayName";
import { getInvoiceDetails } from "../services/salesInvoice";
import { returnNotice } from "../utils/returnNotice";
import StepperInput, { NO_NATIVE_SPINNER } from "./common/StepperInput";

interface SingleInvoiceReturnProps {
  //eslint-disable-next-line @typescript-eslint/no-explicit-any
  invoice: any;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (returnInvoice: string) => void;
}

export default function SingleInvoiceReturn({
  invoice,
  isOpen,
  onClose,
  onSuccess
}: SingleInvoiceReturnProps) {
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [fixedCharges, setFixedCharges] = useState<FixedCharge[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingReturnData, setLoadingReturnData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [originalInvoiceGrandTotal, setOriginalInvoiceGrandTotal] = useState<number>(0);
  const [originalInvoicePaidAmount, setOriginalInvoicePaidAmount] = useState<number>(0);

  // Currency from invoice or POS profile
  const { posDetails } = usePOSProfileStore();
  // The same setting that gives the sales form its Code column.
  const showCode = !!posDetails?.custom_show_item_code_in_product_list;
  const currency = (invoice && (invoice.currency || invoice.company_currency)) || posDetails?.currency || 'USD';
  const currencySymbol = getCurrencySymbol(currency);

  // Payment modes from POS profile
  const { modes: paymentModes, isLoading: paymentModesLoading } = usePaymentModes(typeof posDetails?.name === 'string' ? posDetails.name : '');

  // Payment method states
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>("");
  const [returnAmount, setReturnAmount] = useState<number>(0);
  // Cash ceiling from the backend: how much the customer actually handed over and we still hold.
  // 0 for a credit sale, in which case the whole return becomes a credit note.
  const [refundableCash, setRefundableCash] = useState<number>(0);
  // What the customer still owes on the sale: a return of a credit sale comes off this first.
  const [owedOnSale, setOwedOnSale] = useState<number>(0);

  // The voucher a return left, held on screen until the cashier presses Done. The return is
  // already made by then, so every way out of that view still tells the host (onSuccess) first.
  const [voucher, setVoucher] = useState<{ credit: ReturnCredit; returnInvoice: string } | null>(null);

  // The dialog stays mounted between opens: each open, and each other invoice, starts clean.
  useEffect(() => {
    setVoucher(null);
  }, [isOpen, invoice?.name, invoice?.id]);

  useEffect(() => {
    if (isOpen && invoice) {
      initializeReturnItems();
    }
  }, [isOpen, invoice]);

  // Cash back never shows more than the drawer took for this sale: the server caps it there
  // anyway, and a field reading more invites the cashier to hand it over.
  const setRefund = (value: number) =>
    setReturnAmount(Math.round(Math.min(value, refundableCash > 0 ? refundableCash : value) * 100) / 100);

  // Update return amount when items change
  useEffect(() => {
    if (originalInvoicePaidAmount > 0) {
      // Check if we should ignore writeoff on partial returns
      const ignoreWriteoffOnPartialReturns = posDetails?.custom_ignore_write_off_on_partial_returns || false;

      // Calculate return amount based on the share of the sale coming back: items at their
      // rates plus the courier fee when it is ticked.
      const basis = { items: returnItems, fixed_charges: fixedCharges, grand_total: originalInvoiceGrandTotal, paid_amount: originalInvoicePaidAmount };
      const totalItemsAmount = returnItems.reduce((sum, item) => sum + (item.qty * item.rate), 0)
        + fixedCharges.reduce((sum, charge) => sum + charge.amount, 0);

      const returnedItemsAmount = returnedValue(basis);

      // Check if this is a partial return (not all items are being returned)
      const isPartialReturn = returnedItemsAmount < totalItemsAmount;

      let calculatedReturnAmount;

      if (ignoreWriteoffOnPartialReturns && isPartialReturn) {
        // For partial returns when checkbox is ticked: ignore writeoff - the lines' value at
        // the sale's prices, tax included.
        calculatedReturnAmount = returnedValueWithTax(basis);
      } else {
        // Original logic: Calculate percentage of items being returned
        const returnPercentage = totalItemsAmount > 0 ? returnedItemsAmount / totalItemsAmount : 0;
        // Apply the same percentage to the original paid amount (what customer actually paid)
        calculatedReturnAmount = originalInvoicePaidAmount * returnPercentage;
      }

      // Round to 2 decimal places to avoid floating point precision issues
      setRefund(calculatedReturnAmount);
    } else {
      // Fallback to item-based calculation if paid amount is not available
      setRefund(returnedValueWithTax({ items: returnItems, fixed_charges: fixedCharges, grand_total: originalInvoiceGrandTotal }));
    }
  }, [returnItems, fixedCharges, originalInvoiceGrandTotal, originalInvoicePaidAmount, refundableCash, posDetails?.custom_ignore_write_off_on_partial_returns]);

  // Set default payment method when payment modes are loaded

  // Set default payment method when payment modes are loaded
  useEffect(() => {
    if (paymentModes.length > 0 && !selectedPaymentMethod) {
      // Only cash is handed back at the till.
      setSelectedPaymentMethod(defaultCashRefundMode(paymentModes));
    }
  }, [paymentModes, selectedPaymentMethod]);

  const initializeReturnItems = async () => {
    setLoadingReturnData(true);
    setLoadError(null);
    // The dialog stays mounted between opens, so clear the previous invoice's rows before
    // loading: if this load fails, nothing of the last invoice may remain returnable.
    setReturnItems([]);
    setFixedCharges([]);
    setRefundableCash(0);
    setOwedOnSale(0);
    setOriginalInvoicePaidAmount(0);
    setOriginalInvoiceGrandTotal(0);
    try {

      // Always fetch complete invoice details from backend to get accurate grand_total
      let invoiceWithItems = invoice;
      const invoiceDetails = await getInvoiceDetails(invoice.name || invoice.id);

      if (invoiceDetails.success && invoiceDetails.data) {
        invoiceWithItems = invoiceDetails.data.data || invoiceDetails.data;
        // Store the original invoice grand total and paid amount for return calculations
        setOriginalInvoiceGrandTotal(invoiceWithItems.grand_total || 0);
        // Do NOT fall back to grand_total when paid_amount is 0: a credit sale genuinely has 0
        // paid, and coercing it to grand_total made the dialog offer a cash refund to a customer
        // who had paid nothing.
        setOriginalInvoicePaidAmount(Number(invoiceWithItems.refundable_cash ?? invoiceWithItems.paid_amount ?? 0));
        setRefundableCash(Number(invoiceWithItems.refundable_cash ?? 0));
        setOwedOnSale(Math.max(0, Number(invoiceWithItems.outstanding_amount ?? 0)));
        setFixedCharges(
          (invoiceWithItems.fixed_charges || []).map((charge: FixedCharge) => ({ ...charge, amount: Number(charge.amount) || 0 }))
        );
      } else {
        console.error('Failed to fetch invoice details:', invoiceDetails.error);
        throw new Error(invoiceDetails.error || 'Failed to fetch invoice details from backend');
      }

        const items: ReturnItem[] = [];

        // Handle different possible item structures
        const itemsArray = invoiceWithItems.items || invoiceWithItems.items_list || invoiceWithItems.sales_invoice_items || [];

        if (!Array.isArray(itemsArray)) {
          console.error('Items is not an array:', itemsArray);
          throw new Error('Invoice items not found in expected format');
        }

        for (const item of itemsArray) {

        const returnedQty = Number(item.returned_qty ?? 0);

        // Handle different property names from different invoice sources
        const itemCode = item.item_code || item.id;
        const itemName = item.item_name || item.name;
        const qty = Number(item.qty ?? item.quantity ?? 0);
        const rate = Number(item.rate ?? item.unitPrice ?? 0);
        const amount = Number(item.amount ?? item.total ?? (qty * rate));


        items.push({
          name: item.name,
          item_code: itemCode,
          item_name: itemName,
          qty,
          rate,
          amount,
          returned_qty: returnedQty,
          available_qty: Math.round((qty - returnedQty) * 100) / 100,  // Round to 2 decimal places
          return_qty: Math.round((qty - returnedQty) * 100) / 100  // Round to 2 decimal places
        });
      }

      setReturnItems(items);
    } catch (error) {
      console.error('Error initializing return items:', error);
      const message = error instanceof Error && error.message ? error.message : 'Failed to load return data';
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoadingReturnData(false);
    }
  };

  const handleReturnQtyChange = (key: string, newQty: number) => {
    setReturnItems(prev => withReturnQty(prev, key, newQty));
  };

  const handleReturnAllItems = () => {
    setReturnItems(prev => prev.map(item => ({
      ...item,
      return_qty: item.available_qty
    })));
    // Back to the rule: the fee follows "everything" until the cashier says otherwise.
    setFixedCharges(prev => prev.map(charge => ({ ...charge, return_charge: undefined })));
  };

  const handleClearAll = () => {
    setReturnItems(prev => prev.map(item => ({
      ...item,
      return_qty: 0
    })));
    setFixedCharges(prev => prev.map(charge => ({ ...charge, return_charge: undefined })));
  };

  const handleFixedChargeToggle = (accountHead: string, checked: boolean) => {
    setFixedCharges(prev => prev.map(charge =>
      charge.account_head === accountHead ? { ...charge, return_charge: checked } : charge
    ));
  };

  const handleSubmitReturn = async () => {
    const itemsToReturn = returnItems.filter(item => item.return_qty && item.return_qty > 0);

    if (itemsToReturn.length === 0) {
      toast.error('Please select at least one item to return');
      return;
    }

    setIsLoading(true);
    const invoiceName = invoice.id || invoice.name
    try {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const returnData = {
        items: itemsToReturn,
        paymentMethod: selectedPaymentMethod,
        returnAmount: returnAmount
      };


      const returnBasis = { items: returnItems, fixed_charges: fixedCharges, grand_total: originalInvoiceGrandTotal, paid_amount: originalInvoicePaidAmount };
      const result = await createPartialReturn(
        invoiceName, itemsToReturn, selectedPaymentMethod, returnAmount, returnsAnyFixedCharge(returnBasis) ? 1 : 0
      );

      if (result.success) {
        // Report what the backend actually did, not what was requested: a credit sale refunds
        // nothing regardless of the payment method that was picked.
        toast.success(result.message || 'Return created successfully');
        if (result.credit) {
          // The credit note is the customer's voucher: both numbers on the receipt pay with it.
          // Host pages reload on success and would wipe a toast, so the dialog keeps the numbers
          // on screen and tells the host only when the cashier is done with them.
          setVoucher({ credit: result.credit, returnInvoice: result.returnInvoice! });
        } else {
          onSuccess(result.returnInvoice!);
          onClose();
        }
      } else {
        toast.error(result.error || 'Failed to create return');
      }
    } catch (error) {
      console.error('Error creating return:', error);
      toast.error('Failed to create return');
    } finally {
      setIsLoading(false);
    }
  };

  // Done, and the header X while the voucher shows: the return exists, so the host is told.
  const finishVoucher = () => {
    if (!voucher) return;
    onSuccess(voucher.returnInvoice);
    onClose();
    setVoucher(null);
  };

  const returnBasis = { items: returnItems, fixed_charges: fixedCharges, grand_total: originalInvoiceGrandTotal, paid_amount: originalInvoicePaidAmount };
  // Tax included: the amount the credit note carries. The lines' rates can be before tax.
  const totalReturnAmount = returnedValueWithTax(returnBasis);

  const hasItemsToReturn = returnItems.some(item => (item.return_qty || 0) > 0);

  // Mirror of the backend rule: cash back is capped at what the customer actually handed over,
  // and whatever is left of the return becomes credit against the invoice.
  const cashRefundAmount = Math.min(returnAmount, refundableCash);
  const creditNoteAmount = Math.round((totalReturnAmount - cashRefundAmount) * 100) / 100;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] p-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-3 bg-beveren-100 dark:bg-orange-900/20 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
          <div className="flex items-center gap-x-3 gap-y-2 max-md:flex-wrap">
            <div className="flex flex-1 min-w-0 items-center space-x-3">
              <div className="p-2 bg-orange-100 dark:bg-orange-900/40 rounded-lg">
                <RotateCcw className="w-6 h-6 text-orange-600 dark:text-orange-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  {voucher ? "Return Created" : "Return Items"}
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Invoice: {invoice?.name || invoice?.id} • Customer: {invoice?.customer}
                </p>
              </div>
            </div>
            {!voucher && !loadingReturnData && (
              <div className="flex items-center gap-2 md:mr-2 max-md:order-last max-md:w-full">
                <button
                  type="button"
                  onClick={handleReturnAllItems}
                  className="px-3 py-1.5 max-md:py-2.5 border text-xs font-medium whitespace-nowrap rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 border-orange-300 dark:border-orange-700 bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 hover:bg-orange-200 dark:hover:bg-orange-900/60"
                >
                  Return All Available
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-3 py-1.5 max-md:py-2.5 border text-xs font-medium whitespace-nowrap rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600"
                >
                  Clear All
                </button>
              </div>
            )}
            <button
              aria-label="Close"
              onClick={voucher ? finishVoucher : onClose}
              className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {voucher ? (
            <div className="flex flex-col items-center text-center py-6">
              <CheckCircle className="w-14 h-14 text-green-500 mb-3" />
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white">Store credit voucher</h3>
              <div className="mt-6 text-sm font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Credit note
              </div>
              <div className="text-3xl sm:text-4xl font-bold font-mono text-gray-900 dark:text-white select-all break-all">
                {voucher.credit.note}
              </div>
              <div className="mt-4 text-xl text-gray-700 dark:text-gray-300">
                Original sale: <span className="font-bold font-mono text-gray-900 dark:text-white select-all">{voucher.credit.original}</span>
              </div>
              <div className="mt-6 text-3xl font-bold text-orange-600 dark:text-orange-400">
                {formatCurrencyWithSymbol(voucher.credit.available, currency)}
              </div>
              <p className="mt-6 max-w-md text-sm text-gray-600 dark:text-gray-400">
                Both numbers are on the return receipt, and both are needed to use the voucher.
              </p>
            </div>
          ) : loadingReturnData ? (
            <div className="flex items-center justify-center h-64">
              <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600 mx-auto mb-4"></div>
                <p className="text-gray-600 dark:text-gray-400">Loading return data...</p>
              </div>
            </div>
          ) : (
            <>
              {/* Items Table */}
              <div className="bg-gray-50 dark:bg-gray-700 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="stack-rows w-full">
                    <thead className="bg-gray-100 dark:bg-gray-600">
                      <tr>
                        {showCode && (
                          <th className="pl-4 pr-2 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                            Code
                          </th>
                        )}
                        <th className={`w-full ${showCode ? "pl-2" : "pl-4"} pr-2 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap`}>
                          Item
                        </th>
                        <th className="px-2 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                          Sold
                        </th>
                        <th className="px-2 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                          Returned
                        </th>
                        <th className="px-2 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                          Available
                        </th>
                        <th className="px-2 py-2 text-center text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                          Return Qty
                        </th>
                        <th className="px-2 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                          Price
                        </th>
                        <th className="pl-2 pr-4 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                          Amount ({currency})
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-600">
                      {returnItems.map((item) => (
                        <tr key={lineKey(item)} className="max-md:grid-cols-3! hover:bg-gray-100 dark:hover:bg-gray-600">
                          {showCode && (
                            <td className="pl-4 pr-2 py-1.5 text-sm leading-snug md:whitespace-nowrap text-gray-900 dark:text-white">
                              {item.item_code}
                            </td>
                          )}
                          <td className={`${showCode ? "max-md:col-span-2 pl-2" : "stack-full pl-4"} pr-2 py-1.5 text-sm leading-snug font-medium text-gray-900 dark:text-white`}>
                            {/* item.name is the sale line's id here, so only these two are passed. */}
                            {getItemDisplayName(
                              { item_name: item.item_name, item_code: item.item_code },
                              !showCode && !!posDetails?.custom_use_item_code_as_display_name,
                            )}
                          </td>
                          <td data-label="Sold" className="px-2 py-1.5 text-right text-sm tabular-nums whitespace-nowrap text-gray-900 dark:text-white">
                            {item.qty}
                          </td>
                          <td data-label="Returned" className={`px-2 py-1.5 text-right text-sm tabular-nums whitespace-nowrap ${
                            item.returned_qty > 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'
                          }`}>
                            {item.returned_qty}
                          </td>
                          <td data-label="Available" className={`px-2 py-1.5 text-right text-sm tabular-nums whitespace-nowrap font-medium ${
                            item.available_qty > 0 ? 'text-green-600 dark:text-green-400' : 'text-gray-500 dark:text-gray-400'
                          }`}>
                            {item.available_qty}
                          </td>
                          <td data-label="Return qty" className="max-md:col-span-2 px-2 py-1.5">
                            <div className="flex items-center justify-center max-md:justify-start space-x-1">
                              <button
                                type="button"
                                aria-label={`Return one less ${item.item_name}`}
                                onClick={() => handleReturnQtyChange(lineKey(item), (item.return_qty || 0) - 1)}
                                disabled={!item.return_qty || item.return_qty <= 0}
                                className="p-1.5 max-md:p-3.5 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100 dark:hover:bg-gray-600 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <input
                                type="number"
                                min="0"
                                max={item.available_qty}
                                aria-label={`Return quantity of ${item.item_name}`}
                                value={item.return_qty || 0}
                                onChange={(e) => handleReturnQtyChange(lineKey(item), parseFloat(e.target.value) || 0)}
                                className={`w-14 px-1 py-1 max-md:h-11 text-center tabular-nums border border-gray-300 dark:border-gray-600 rounded focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm ${NO_NATIVE_SPINNER}`}
                                disabled={item.available_qty === 0}
                              />
                              <button
                                type="button"
                                aria-label={`Return one more ${item.item_name}`}
                                onClick={() => handleReturnQtyChange(lineKey(item), (item.return_qty || 0) + 1)}
                                disabled={item.available_qty === 0 || (item.return_qty || 0) >= item.available_qty}
                                className="p-1.5 max-md:p-3.5 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100 dark:hover:bg-gray-600 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                          <td data-label="Price" className="max-md:order-last max-md:col-span-3 px-2 py-1.5 text-right text-sm tabular-nums whitespace-nowrap text-gray-900 dark:text-white">
                            {formatAmount(item.rate)}
                          </td>
                          <td data-label="Amount" className="max-md:text-right! pl-2 pr-4 py-1.5 text-right text-sm font-medium tabular-nums whitespace-nowrap text-gray-900 dark:text-white">
                            {formatAmount((item.return_qty || 0) * item.rate)}
                          </td>
                        </tr>
                      ))}
                      {fixedCharges.map((charge) => {
                        const returned = fixedChargeReturned(charge, returnBasis);
                        return (
                          <tr key={`fee:${charge.account_head}`} className="max-md:grid-cols-3! hover:bg-gray-100 dark:hover:bg-gray-600">
                            {showCode && <td className="max-md:hidden!" />}
                            <td className={`stack-full ${showCode ? "pl-2" : "pl-4"} pr-2 py-1.5 text-sm leading-snug`}>
                              <span className="font-medium text-gray-900 dark:text-white">{charge.description}</span>{" "}
                              <span className="text-xs text-gray-500 dark:text-gray-400">
                                {charge.reversed_by ? `Reversed on ${charge.reversed_by}` : "Delivery charge"}
                              </span>
                            </td>
                            <td data-label="Sold" className="px-2 py-1.5 text-right text-sm tabular-nums whitespace-nowrap text-gray-900 dark:text-white">1</td>
                            <td data-label="Returned" className={`px-2 py-1.5 text-right text-sm tabular-nums whitespace-nowrap ${
                              charge.reversed_by ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'
                            }`}>
                              {charge.reversed_by ? 1 : 0}
                            </td>
                            <td data-label="Available" className={`px-2 py-1.5 text-right text-sm tabular-nums whitespace-nowrap font-medium ${
                              charge.reversed_by ? 'text-gray-500 dark:text-gray-400' : 'text-green-600 dark:text-green-400'
                            }`}>
                              {charge.reversed_by ? 0 : 1}
                            </td>
                            <td data-label="Return qty" className="max-md:col-span-2 px-2 py-1.5">
                              <div className="flex items-center justify-center max-md:justify-start">
                                <input
                                  type="checkbox"
                                  aria-label={`Return ${charge.description}`}
                                  checked={returned}
                                  disabled={!!charge.reversed_by}
                                  onChange={(e) => handleFixedChargeToggle(charge.account_head, e.target.checked)}
                                  className="w-4 h-4 max-md:w-6 max-md:h-6 text-orange-600 border-gray-300 rounded focus:ring-orange-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                />
                              </div>
                            </td>
                            <td data-label="Price" className="max-md:order-last max-md:col-span-3 px-2 py-1.5 text-right text-sm tabular-nums whitespace-nowrap text-gray-900 dark:text-white">
                              {formatAmount(charge.amount)}
                            </td>
                            <td data-label="Amount" className="max-md:text-right! pl-2 pr-4 py-1.5 text-right text-sm font-medium tabular-nums whitespace-nowrap text-gray-900 dark:text-white">
                              {formatAmount(returned ? charge.amount : 0)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* The invoice could not be loaded: say so, never "already returned" */}
              {returnNotice(returnItems, loadError) === "load-error" && (
                <div className="mt-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                  <div className="flex items-center space-x-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
                    <div>
                      <h4 className="text-sm font-medium text-red-800 dark:text-red-200">
                        Could Not Load This Invoice
                      </h4>
                      <p className="text-sm text-red-700 dark:text-red-300 mt-1">{loadError}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Warning for no returnable items */}
              {returnNotice(returnItems, loadError) === "all-returned" && (
                <div className="mt-6 p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
                  <div className="flex items-center space-x-3">
                    <AlertTriangle className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />
                    <div>
                      <h4 className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                        No Items Available for Return
                      </h4>
                      <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
                        All items from this invoice have already been returned.
                      </p>
                    </div>
                  </div>
                </div>
              )}

            </>
          )}
        </div>

        {/* The voucher view's footer: its only way on is Done */}
        {voucher && (
          <div className="px-6 py-3 bg-gray-50 dark:bg-gray-700 border-t border-gray-200 dark:border-gray-600 flex-shrink-0 flex justify-end">
            <button
              onClick={finishVoucher}
              className="px-5 py-2 rounded-lg text-sm font-semibold transition-colors bg-orange-600 text-white hover:bg-orange-700"
            >
              Done
            </button>
          </div>
        )}

        {/* Fixed Footer with Payment Methods and Return Button */}
        {!voucher && hasItemsToReturn && (
          <div className="px-6 py-3 bg-gray-50 dark:bg-gray-700 border-t border-gray-200 dark:border-gray-600 flex-shrink-0">
            {/* Payment Method Selection - only when there is cash to hand back */}
            {refundableCash <= 0 ? (
              <div className="mb-4 p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
                <h3 className="text-sm font-semibold text-blue-900 dark:text-blue-200">
                  Credit note · no cash back
                </h3>
                <p className="text-xs text-blue-800 dark:text-blue-300 mt-1">
                  {creditNoteLine(totalReturnAmount, owedOnSale, currency)}
                </p>
              </div>
            ) : (
            <div className="mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                Payment Method for Return
              </h3>
              {creditNoteAmount > 0 && (
                <div className="mb-3 text-xs text-gray-700 dark:text-gray-300 space-y-1">
                  <div className="flex justify-between">
                    <span>Refund to customer:</span>
                    <span className="font-semibold">{formatCurrencyWithSymbol(cashRefundAmount, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Left as customer credit:</span>
                    <span className="font-semibold">{formatCurrencyWithSymbol(creditNoteAmount, currency)}</span>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Payment Method Selection */}
                <div>
                  <select
                    value={selectedPaymentMethod}
                    onChange={(e) => setSelectedPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-beveren-500 focus:border-beveren-500 transition-colors"
                    disabled={paymentModesLoading}
                  >
                    {paymentModesLoading ? (
                      <option>Loading payment methods...</option>
                    ) : (
                      <>
                        {cashRefundModes(paymentModes).map((mode) => {
                          const val = mode.mode_of_payment;
                          return (
                            <option key={val} value={val}>
                              {val}
                            </option>
                          );
                        })}
                      </>
                    )}
                  </select>
                </div>

                {/* Return Amount Input with currency symbol */}
                <div>
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 z-10 pl-3 flex items-center text-gray-500 dark:text-gray-400 text-sm">
                      {currencySymbol}
                    </span>
                    <StepperInput
                      aria-label="Refund amount"
                      value={returnAmount}
                      onChange={(e) => setRefund(parseFloat(e.target.value) || 0)}
                      onStep={setRefund}
                      step="0.01"
                      min="0"
                      max={refundableCash}
                      maxValue={refundableCash}
                      className="w-full pl-8 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-beveren-500 focus:border-beveren-500 transition-colors text-right text-lg font-semibold"
                      placeholder="0.00"
                    />
                  </div>
                </div>
              </div>
            </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center justify-between max-md:flex-col max-md:items-stretch max-md:gap-3">
              <div className="text-sm text-gray-600 dark:text-gray-400">
                <div className="flex items-center space-x-2">
                  <CheckCircle className="w-4 h-4 text-green-500" />
                  <span>
                    {returnItems.filter(item => (item.return_qty || 0) > 0).length} item(s) selected for return
                    {originalInvoicePaidAmount > 0 && totalReturnAmount === returnAmount
                      ? ` · Customer paid ${formatCurrencyWithSymbol(originalInvoicePaidAmount, currency)}`
                      : ""}
                  </span>
                </div>
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={onClose}
                  className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmitReturn}
                  disabled={!hasItemsToReturn || isLoading || loadingReturnData}
                  className={`max-md:flex-1 px-3 sm:px-6 py-3 rounded-lg font-semibold text-base transition-colors shadow-lg ${
                    hasItemsToReturn && !isLoading && !loadingReturnData
                      ? 'bg-orange-600 text-white hover:bg-orange-700 hover:shadow-xl'
                      : 'bg-gray-300 dark:bg-gray-600 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                  }`}
                >
                  {processReturnLabel(totalReturnAmount, currency, isLoading)}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
