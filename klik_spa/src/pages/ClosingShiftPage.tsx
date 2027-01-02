import { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  CreditCard,
  Search,
  Eye,
  MonitorX,
  X,
  RotateCcw,
  AlertCircle,
  Banknote
} from "lucide-react";

import InvoiceViewModal from "../components/InvoiceViewModal";
import SingleInvoiceReturn from "../components/SingleInvoiceReturn";
import type { SalesInvoice } from "../../types";
import { useSalesInvoices } from "../hooks/useSalesInvoices"
import { toast } from "react-toastify";
import { createSalesReturn } from "../services/salesInvoice";
import { useAllPaymentModes } from "../hooks/usePaymentModes";

import { usePOSProfileStore } from "../stores/posProfileStore";
import { useUserInfo } from "../hooks/useUserInfo";
import { useCreatePOSClosingEntry } from "../services/closingEntry";
import BottomNavigation from "../components/BottomNavigation";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { deleteDraftInvoice } from "../services/salesInvoice";
import { getHeldOrders, deleteHeldOrder } from "../services/salesOrder";
import { addHeldOrderToCart } from "../utils/heldOrderToCart";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { formatCurrencyWithSymbol } from "../utils/currency";
import { closingStats } from "../utils/closingSummary";
import { useClosingSummary } from "../hooks/useClosingSummary";
import { bankingError, closingBalancePayload, floatModeNames } from "../utils/closingBanking";
import { formatDateTime, toSortableTimestamp } from "../utils/time";
import { inDateRange } from "../utils/dateRange";
import { DateRangeFilter } from "../components/DateRangeFilter";
import SwitchProfileItem from "../components/SwitchProfileItem";
import { clearAllCache } from "../utils/clearCache";
import { useTableSort } from "../hooks/useTableSort";
import SortableHeaderButton from "../components/SortableHeaderButton";
import { HELP_CLOSING_SHIFT_URL } from "../utils/helpLinks";
import ClosingCountRows from "../components/closing/ClosingCountRows";
import ZReportPrint, { canPrintZReport } from "../components/closing/ZReportPrint";

export default function ClosingShiftPage() {
  const navigate = useNavigate();
  const { userInfo } = useUserInfo();
  const isMobile = useMediaQuery("(max-width: 1024px)");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [selectedInvoice] = useState<SalesInvoice | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closingAmounts, setClosingAmounts] = useState<Record<string, number>>({});
  // Cash handed over for banking at this close; the rest is the next shift's float.
  const [bankedAmounts, setBankedAmounts] = useState<Record<string, number>>({});

  // Draft Invoice Edit states
  // const [showEditOptions, setShowEditOptions] = useState(false);
  // const [selectedDraftInvoice, setSelectedDraftInvoice] = useState<SalesInvoice | null>(null);

  // Single Invoice Return states
  const [showSingleReturn, setShowSingleReturn] = useState(false);
  const [selectedInvoiceForReturn, setSelectedInvoiceForReturn] = useState<SalesInvoice | null>(null);
  const { createClosingEntry, isCreating } = useCreatePOSClosingEntry();
  // Set once the shift is closed and the cashier may print the Z-report before leaving.
  const [closedName, setClosedName] = useState<string | null>(null);

  // Delete confirmation states (Sales Invoice drafts)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<SalesInvoice | null>(null);

  // Held Sales Orders state
  const [heldOrders, setHeldOrders] = useState<any[]>([]);
  const [isLoadingHeldOrders, setIsLoadingHeldOrders] = useState(false);
  const [showDeleteHeldOrderConfirm, setShowDeleteHeldOrderConfirm] = useState(false);
  const [heldOrderToDelete, setHeldOrderToDelete] = useState<any | null>(null);
  const [isResumingOrder, setIsResumingOrder] = useState<string | null>(null);

  const { invoices, isLoading,  error,  } = useSalesInvoices();
  const { modes, isLoading: modesLoading, error: modesError } = useAllPaymentModes()
  const { posDetails } = usePOSProfileStore();
  const canProcessReturns = ![0, "0", false].includes(posDetails?.custom_allow_return as 0 | "0" | false);
  const hideExpectedAmount = posDetails?.custom_hide_expected_amount || false;

  const fetchHeldOrders = useCallback(async () => {
    setIsLoadingHeldOrders(true);
    try {
      const result = await getHeldOrders({ limit: 100 });
      if (result?.success) {
        setHeldOrders(result.data || []);
      }
    } catch {
      // non-fatal
    } finally {
      setIsLoadingHeldOrders(false);
    }
  }, []);

  useEffect(() => {
    void fetchHeldOrders();
  }, [fetchHeldOrders]);

  const filterInvoiceByDate = (invoiceDateStr: string) => inDateRange(invoiceDateStr, fromDate, toDate);

  const getStatusBadge = (status: string) => {
    const baseClasses = "px-2 py-1 rounded-full text-xs font-medium";
    const normalized = status?.toLowerCase() || "";

    switch (normalized) {
      // Payment statuses
      case "paid":
        return `${baseClasses} bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400`;
      case "unpaid":
        return `${baseClasses} bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400`;
      case "partly paid":
        return `${baseClasses} bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-400`;
      case "overdue":
        return `${baseClasses} bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400`;
      case "draft":
        return `${baseClasses} bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-400`;
      case "return":
        return `${baseClasses} bg-purple-100 text-purple-800 dark:bg-purple-900/20 dark:text-purple-400`;
      case "cancelled":
        return `${baseClasses} bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400`;

      // ZATCA submission statuses
      case "pending":
        return `${baseClasses} bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400`;
      case "reported":
        return `${baseClasses} bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400`;
      case "not reported":
        return `${baseClasses} bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-400`;
      case "cleared":
        return `${baseClasses} bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400`;
      case "not cleared":
        return `${baseClasses} bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400`;

      default:
        return `${baseClasses} bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-400`; // Neutral fallback
    }
  };

  const filteredInvoices = useMemo(() => {
    if (isLoading) return [];
    if (error) return [];

    return invoices.filter((invoice) => {
      const matchesSearch =
        searchQuery === "" ||
        invoice.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        invoice.customer.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (invoice.cashier && invoice.cashier.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesStatus = statusFilter === "all" || invoice.status === statusFilter;
      const matchesPayment = paymentFilter === "all" || invoice.paymentMethod === paymentFilter;
      const matchesDate = filterInvoiceByDate(invoice.date);
      // Filter by POS profile - only show invoices for the current POS profile
      const matchesPOSProfile = !posDetails?.name || invoice.posProfile === posDetails.name;
      // Filter by POS opening entry - only show invoices for the current opening entry
      const matchesOpeningEntry = !posDetails?.current_opening_entry ||
        (invoice.custom_pos_opening_entry && invoice.custom_pos_opening_entry === posDetails.current_opening_entry);


      return matchesSearch && matchesPayment && matchesStatus && matchesDate && matchesPOSProfile && matchesOpeningEntry;
    });

  }, [invoices, searchQuery, statusFilter, fromDate, toDate, paymentFilter, isLoading, error, posDetails]);

  const { sortedData: sortedInvoices, sortKey: invoiceSortKey, sortDirection: invoiceSortDirection, toggleSort: toggleInvoiceSort } = useTableSort(
    filteredInvoices,
    {
      id: (invoice) => invoice.id,
      date: (invoice) => toSortableTimestamp(invoice.date, invoice.time),
      customer: (invoice) => invoice.customer,
      cashier: (invoice) => invoice.cashier,
      paymentMethod: (invoice) => invoice.paymentMethod,
      amount: (invoice) => invoice.totalAmount,
      status: (invoice) => invoice.status,
    }
  );

  // Expected per mode from the server: the figures the closing entry is filed with. Not from
  // the invoice table, which stops loading on a long shift and follows the page's filters.
  const {
    summary: closingSummary,
    isLoading: summaryLoading,
    error: summaryError,
    refresh: refreshSummary,
  } = useClosingSummary();
  // On load, and again as the Close Shift dialog opens: a joined cashier's sale or an M-Pesa
  // receipt may have landed since, and the count is checked against what will be filed.
  useEffect(() => {
    void refreshSummary();
  }, [refreshSummary]);
  useEffect(() => {
    if (showCloseModal) void refreshSummary();
  }, [showCloseModal, refreshSummary]);
  const paymentStats = useMemo(
    () => closingStats(closingSummary, (modes || []).map((mode) => mode.name || mode.mode_of_payment)),
    [closingSummary, modes]
  );
  const total = Object.values(paymentStats).reduce((sum, stat) => sum + stat.amount, 0);
  // Modes that keep cash in the drawer: the only ones asked how much is banked at close.
  const floatModes = useMemo(() => floatModeNames(modes || []), [modes]);
  const hasPaymentStats = Object.keys(paymentStats).length > 0;

  if (closedName) return <ZReportPrint name={closedName} onContinue={() => navigate("/pos")} />;

  // Closing is turned off on this till (POS Profile 'Allow Closing Shift'). The server
  // refuses the figures and the close anyway; say so instead of a page of refusals.
  if (userInfo?.can_close_shift === false) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow max-w-md text-center">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white">Closing is turned off on this till</h3>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">A manager closes this till's shift.</p>
          <button
            onClick={() => navigate("/pos")}
            className="mt-4 px-4 py-2 bg-beveren-600 text-white rounded-md hover:bg-beveren-700"
          >
            Back to POS
          </button>
        </div>
      </div>
    );
  }

  // Loading state
  if (isLoading || modesLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-beveren-600 mx-auto"></div>
          <p className="mt-4 text-gray-600 dark:text-gray-300">Loading invoices and payment modes...</p>
        </div>
      </div>
    );
  }

  // Error state - but allow closing shift even without opening entry
  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="bg-red-50 dark:bg-red-900/20 p-6 rounded-lg max-w-md">
          <h3 className="text-lg font-medium text-red-800 dark:text-red-200">Error loading data</h3>
                                {/* @ts-expect-error just ignore */}
          <p className="mt-2 text-sm text-red-700 dark:text-red-300">Invoices: {error.message}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200 rounded hover:bg-red-200 dark:hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Show warning if no opening entry but allow proceeding
  const hasNoOpeningEntry = modesError && modesError.includes("No open POS Opening Entry found");

  const handleViewInvoice = (invoice: SalesInvoice) => {
    navigate(`/invoice/${invoice.id}`);
  };

  // Delete invoice handlers
  const handleDeleteClick = (invoice: SalesInvoice) => {
    if (invoice.status !== "Draft") {
      toast.error("Only draft invoices can be deleted");
      return;
    }
    setInvoiceToDelete(invoice);
    setShowDeleteConfirm(true);
  };

  const handleDeleteConfirm = async () => {
    if (!invoiceToDelete) return;

    try {
      await deleteDraftInvoice(invoiceToDelete.id);
      toast.success(`Draft invoice ${invoiceToDelete.id} deleted successfully`);
      setShowDeleteConfirm(false);
      setInvoiceToDelete(null);
      // Refresh the invoices list
      window.location.reload();
      //eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      toast.error(error.message || "Failed to delete invoice");
    }
  };

  const handleDeleteCancel = () => {
    setShowDeleteConfirm(false);
    setInvoiceToDelete(null);
  };

  const handleResumeHeldOrder = async (orderId: string) => {
    setIsResumingOrder(orderId);
    try {
      await addHeldOrderToCart(orderId);
      navigate("/pos");
    } catch (err: any) {
      toast.error(err.message || "Failed to load held order");
    } finally {
      setIsResumingOrder(null);
    }
  };

  const handleDeleteHeldOrderClick = (order: any) => {
    setHeldOrderToDelete(order);
    setShowDeleteHeldOrderConfirm(true);
  };

  const handleDeleteHeldOrderConfirm = async () => {
    if (!heldOrderToDelete) return;
    try {
      await deleteHeldOrder(heldOrderToDelete.name);
      toast.success(`Held order ${heldOrderToDelete.name} deleted`);
      setShowDeleteHeldOrderConfirm(false);
      setHeldOrderToDelete(null);
      void fetchHeldOrders();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete held order");
    }
  };

  const handleDeleteHeldOrderCancel = () => {
    setShowDeleteHeldOrderConfirm(false);
    setHeldOrderToDelete(null);
  };

  const handleRefund = (invoiceId: string) => {
    handleReturnClick(invoiceId)
    setShowInvoiceModal(false);
  };

  const handleReturnClick = async (invoiceName: string) => {
    if (!canProcessReturns) {
      toast.error("Returns are disabled for this POS Profile");
      return;
    }

    try {
      const result = await createSalesReturn(invoiceName);
      toast.success(`Invoice returned: ${result.return_invoice}`);
      //eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      toast.error(error.message || "Failed to return invoice");
    }
  };

  // const handleEditInvoice = (invoice: SalesInvoice) => {
  //   setSelectedDraftInvoice(invoice);
  //   setShowEditOptions(true);
  // };

  // Helper function to check if invoice has items that can still be returned
  const hasReturnableItems = (invoice: SalesInvoice) => {
    if (!invoice || !invoice.items) {
      return false;
    }

    const hasReturnable = invoice.items.some(item => {
      const soldQty = item.qty || item.quantity || 0;
      const returnedQty = item.returned_qty || 0;
      const canReturn = returnedQty < soldQty;
      return canReturn;
    });

    return hasReturnable;
  };

  // Single Invoice Return handlers
  const handleSingleReturnClick = (invoice: SalesInvoice) => {
    if (!canProcessReturns) {
      toast.error("Returns are disabled for this POS Profile");
      return;
    }

    setSelectedInvoiceForReturn(invoice);
    setShowSingleReturn(true);
  };

  const handleSingleReturnSuccess = () => {
    setShowSingleReturn(false);
    setSelectedInvoiceForReturn(null);
    // Refresh the invoices list
    window.location.reload();
  };

  const handleCancel = (invoiceId: string) => {
    setShowInvoiceModal(false);
  };

  const handleBankedChange = (modeName: string, value: string) =>
    setBankedAmounts((prev) => ({ ...prev, [modeName]: parseFloat(value) || 0 }));
  const hasBankingError = [...floatModes].some((m) => bankingError(closingAmounts[m] || 0, bankedAmounts[m] || 0));
  // One condition for the Close button's state and its look, so a blocked close also looks blocked.
  const closeBlocked = isCreating || !hasPaymentStats || hasBankingError;

  const handleClosingAmountChange = (modeName: string, value: string) => {
    setClosingAmounts(prev => ({
      ...prev,
      [modeName]: parseFloat(value) || 0
    }));
  };

  const getVarianceClass = (variance: number) => {
    if (Math.abs(variance) < 0.005) {
      return "text-green-700 dark:text-green-400";
    }
    return variance > 0
      ? "text-blue-700 dark:text-blue-400"
      : "text-red-700 dark:text-red-400";
  };

  const handleFinalClose = async () => {

    try {
      // Convert closingAmounts object to array format expected by the service
      const closingBalanceArray = closingBalancePayload(closingAmounts, bankedAmounts, floatModes);

      const result = await createClosingEntry(closingBalanceArray);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setShowCloseModal(false);

      // Clear frontend caches
      clearAllCache();

      // Clear backend cache
      try {
        await fetch('/api/method/klik_pos.api.cache.clear_backend_cache', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          credentials: 'include'
        });
      } catch (e) {
        console.warn('Failed to clear backend cache after close:', e);
      }

      // Offer the Z-report print first; otherwise straight to POS home for a fresh start
      // Never strand the user on a closed shift: no name or no print permission means POS home.
      if (canPrintZReport(posDetails, userInfo) && result.name && result.can_print_z_report) {
        setClosedName(result.name);
      } else navigate('/pos');
    } catch (err) {
      console.error("Error closing shift:", err);
    }
  };

  // Mobile layout: full-width content and persistent bottom navigation
  if (isMobile) {
    return (
      <div className="flex flex-col min-h-screen bg-gray-50 dark:bg-gray-900">
        {/* Mobile Header */}
        <div className="sticky top-0 z-20 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
          <div className="px-4 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
              <h1 className="text-lg font-bold text-gray-900 dark:text-white">Closing Shift</h1>
              <a
                href={HELP_CLOSING_SHIFT_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="How to close a shift"
                title="How to close a shift"
                className="ml-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600 text-sm font-semibold text-gray-500 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
              >?</a>
              </div>
              <div className="flex items-center gap-2">
              <SwitchProfileItem variant="button" />
              <button
                onClick={() => setShowCloseModal(true)}
                className="flex items-center space-x-2 px-3 py-2 bg-beveren-600 text-white rounded-lg hover:bg-beveren-700 transition-colors text-sm"
              >
                <MonitorX className="w-4 h-4" />
                <span>Close</span>
              </button>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto w-[98%] mx-auto px-2 py-4 [padding-bottom:calc(12rem+env(safe-area-inset-bottom))]">
          {/* Warning if no opening entry */}
          {hasNoOpeningEntry && (
            <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 mb-6">
              <div className="flex items-center">
                <div className="text-yellow-600 dark:text-yellow-400 mr-3">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                    No Opening Entry Found
                  </h3>
                  <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
                    You can still close the shift, but payment summary will not be available.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Payment Summary - Only show if not hidden */}
          {!hideExpectedAmount && !hasNoOpeningEntry && (
            <div className="grid grid-cols-2 gap-2 mb-4">
              {(Object.values(paymentStats) as Array<{ name: string; amount: number }>).map((stat) => (
                // Two rows: what it is, then its share and its amount.
                <div key={stat.name} className="bg-white dark:bg-gray-800 rounded-lg px-3 py-2 border border-gray-200 dark:border-gray-700">
                  <div className="flex items-center gap-2 min-w-0">
                    {stat.name.toLowerCase().includes('cash') ? (
                      <Banknote className="w-4 h-4 flex-shrink-0 text-green-600 dark:text-green-400" />
                    ) : (
                      <CreditCard className="w-4 h-4 flex-shrink-0 text-beveren-600 dark:text-beveren-400" />
                    )}
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">{stat.name}</h3>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                      {total > 0 ? ((stat.amount / total) * 100).toFixed(1) : 0}% of total
                    </span>
                    <span className="text-sm font-bold tabular-nums text-gray-900 dark:text-white whitespace-nowrap">
                      {formatCurrencyWithSymbol(stat.amount, posDetails?.currency || 'USD')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Filters */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-3 border border-gray-200 dark:border-gray-700 mb-4">
            <div className="grid grid-cols-1 gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-beveren-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <DateRangeFilter
                from={fromDate}
                to={toDate}
                onChange={(from, to) => {
                  setFromDate(from);
                  setToDate(to);
                }}
                size="py-2"
              />

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-beveren-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="all">All Status</option>
                <option value="Draft">Draft</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Partly Paid">Partly Paid</option>
                <option value="Paid">Paid</option>
                <option value="Overdue">Overdue</option>
                <option value="Return">Return</option>
                <option value="Credit Note Issued">Credit Note Issued</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-beveren-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="all">All Payments</option>
                {modes.map((mode) => (
                  <option key={mode.name} value={mode.name}>
                    {mode.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Invoices Table */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="px-4 py-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                All Invoices ({filteredInvoices.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="stack-rows w-full">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Invoice
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">
                      Date
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Customer
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Amount
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Status
                    </th>
                    {posDetails?.is_zatca_enabled && (
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        Zatca Status
                      </th>
                    )}
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-600">
                  {filteredInvoices.map((invoice) => (
                    <tr key={invoice.id} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900 dark:text-white">{invoice.id}</div>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">{formatDateTime(invoice.date, invoice.time)}</div>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">{invoice.customer}</div>
                        {invoice.giftCardCode && (
                          <div className="text-xs text-purple-600 dark:text-purple-400">Gift: {invoice.giftCardCode}</div>
                        )}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900 dark:text-white">
                          {formatCurrencyWithSymbol(invoice.totalAmount, invoice.currency)}
                        </div>
                        {invoice.giftCardDiscount > 0 && (
                          <div className="text-xs text-green-600 dark:text-green-400">
                            -{formatCurrencyWithSymbol(invoice.giftCardDiscount, invoice.currency)} gift
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className={getStatusBadge(invoice.status)}>{invoice.status}</span>
                      </td>
                      {posDetails?.is_zatca_enabled && (
                        <td className="px-4 py-4 whitespace-nowrap">
                                              {/* @ts-expect-error just ignore */}
                          <span className={getStatusBadge(invoice.custom_zatca_submit_status)}>{invoice.custom_zatca_submit_status}</span>
                        </td>
                      )}
                      <td className="stack-full px-4 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex space-x-2">
                          {invoice.canOpen !== false ? (
                            <button
                              onClick={() => handleViewInvoice(invoice)}
                              className="text-beveren-600 hover:text-beveren-900 flex items-center space-x-1"
                            >
                              <Eye className="w-4 h-4" />
                              <span>View</span>
                            </button>
                          ) : (
                            <span className="text-gray-400 text-xs" title="Rung by another cashier">—</span>
                          )}
                          {/* {invoice.status === "Draft" && (
                            <button
                              onClick={() => handleEditInvoice(invoice)}
                              className="text-blue-600 hover:text-blue-900 flex items-center space-x-1"
                            >
                              <Edit className="w-4 h-4" />
                              <span>Edit</span>
                            </button>
                          )} */}
                          {invoice.status === "Draft" && (
                            <button
                              onClick={() => handleDeleteClick(invoice)}
                              className="text-red-600 hover:text-red-900 flex items-center space-x-1"
                            >
                              <MonitorX className="w-4 h-4" />
                              <span>Delete</span>
                            </button>
                          )}
                                                {/* @ts-expect-error just ignore */}
                          {invoice.canOpen !== false && canProcessReturns && ["Paid", "Unpaid", "Overdue", "Partly Paid", "Credit Note Issued"].includes(invoice.status) && !invoice.is_return && hasReturnableItems(invoice) && (
                            <button
                              onClick={() => handleSingleReturnClick(invoice)}
                              className="text-orange-600 hover:text-orange-900 flex items-center space-x-1"
                            >
                              <RotateCcw className="w-4 h-4" />
                              <span>Return</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredInvoices.length === 0 && <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">No invoices to show.</p>}
          </div>
        </div>

        {/* Close Shift Modal */}
        {showCloseModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 w-full max-w-4xl mx-4">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Close Shift</h2>
                <button
                  onClick={() => setShowCloseModal(false)}
                  className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
                {summaryLoading && !hasPaymentStats && (
                  <div className="p-4 text-sm text-gray-500 dark:text-gray-400">Loading the shift's totals...</div>
                )}
                {!summaryLoading && !hasPaymentStats && summaryError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-900/20 dark:text-red-200">
                    Could not load the shift's totals: {summaryError}{" "}
                    <button type="button" onClick={() => void refreshSummary()} className="ml-1 font-semibold underline">
                      Retry
                    </button>
                  </div>
                )}
                {!summaryLoading && !hasPaymentStats && !summaryError && (
                  <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800 dark:border-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-200">
                    No payment modes were found for this session. Check that the POS Opening Entry has opening balance rows and that the POS Profile has payment methods configured.
                  </div>
                )}

                {hasPaymentStats && (
                  <ClosingCountRows
                    stats={Object.values(paymentStats)}
                    counted={closingAmounts}
                    onCountChange={handleClosingAmountChange}
                    currency={posDetails?.currency || 'USD'}
                    hideExpected={Boolean(hideExpectedAmount)}
                    varianceClass={getVarianceClass}
                    banked={bankedAmounts}
                    onBankedChange={handleBankedChange}
                    floatModes={floatModes}
                  />
                )}
              </div>

              <div className="flex justify-end space-x-3 mt-6 pt-4 border-t border-gray-200 dark:border-gray-600">
                <button
                  onClick={() => setShowCloseModal(false)}
                  className="px-4 py-2 text-red-600 dark:text-gray-400 hover:text-red-500 dark:hover:text-red-500 font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleFinalClose}
                  disabled={closeBlocked}
                  className={`px-6 py-2 rounded-lg font-medium transition-colors ${
                    closeBlocked
                      ? 'bg-gray-400 text-gray-200 cursor-not-allowed'
                      : 'bg-beveren-600 text-white hover:bg-beveren-700'
                  }`}
                >
                  {isCreating ? 'Closing...' : 'Close Shift'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Held Orders (mobile) */}
        {(heldOrders.length > 0 || isLoadingHeldOrders) && (
          <div className="px-4 mt-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                Held Orders ({heldOrders.length})
              </h3>
              <span className="text-xs text-orange-600 dark:text-orange-400 font-medium px-2 py-1 bg-orange-50 dark:bg-orange-900/20 rounded">
                Pending
              </span>
            </div>
            {isLoadingHeldOrders ? (
              <div className="py-6 text-center text-gray-500 dark:text-gray-400 text-sm">Loading held orders…</div>
            ) : (
              <div className="space-y-2">
                {heldOrders.map((order) => (
                  <div key={order.name} className="bg-white dark:bg-gray-800 rounded-lg border border-orange-200 dark:border-orange-700 p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-gray-900 dark:text-white">{order.name}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{order.customer_name || order.customer}</div>
                      </div>
                      <div className="text-sm font-semibold text-gray-900 dark:text-white">
                        {formatCurrencyWithSymbol(order.grand_total, order.currency)}
                      </div>
                    </div>
                    <div className="flex space-x-2 mt-3">
                      <button
                        onClick={() => handleResumeHeldOrder(order.name)}
                        disabled={isResumingOrder === order.name}
                        className="flex-1 py-2 text-sm rounded-lg bg-beveren-600 text-white font-medium disabled:opacity-50 flex items-center justify-center space-x-1"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>{isResumingOrder === order.name ? "Loading…" : "Resume"}</span>
                      </button>
                      <button
                        onClick={() => handleDeleteHeldOrderClick(order)}
                        className="py-2 px-4 text-sm rounded-lg border border-red-500 text-red-600 dark:text-red-400 font-medium flex items-center justify-center space-x-1"
                      >
                        <MonitorX className="w-4 h-4" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Delete Held Order Confirmation (mobile) */}
        <ConfirmDialog
          isOpen={showDeleteHeldOrderConfirm}
          onClose={handleDeleteHeldOrderCancel}
          onConfirm={handleDeleteHeldOrderConfirm}
          title="Delete Held Order"
          message={`Are you sure you want to delete held order ${heldOrderToDelete?.name}? This action cannot be undone.`}
          confirmText="Delete"
          cancelText="Cancel"
          confirmButtonClass="bg-red-600 hover:bg-red-700 text-white"
        />

        {/* Invoice View Modal */}
        <InvoiceViewModal
          invoice={selectedInvoice}
          isOpen={showInvoiceModal}
          onClose={() => setShowInvoiceModal(false)}
          onRefund={handleRefund}
          onCancel={handleCancel}
        />

        {/* Extra runway so the last section clears the fixed bottom navbar */}
        <div className="h-20" aria-hidden="true" />

        {/* Bottom Navigation */}
        <BottomNavigation />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex pb-2">
      <div className="flex-1 flex flex-col overflow-hidden ml-20">
        {/* Header */}
        <div className="fixed top-0 left-20 right-0 z-50 bg-beveren-50 dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700">
          <div className="h-16 px-6 flex items-center justify-between">
            <div className="flex items-center">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Closing Shift</h1>
            <a
                href={HELP_CLOSING_SHIFT_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="How to close a shift"
                title="How to close a shift"
                className="ml-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600 text-sm font-semibold text-gray-500 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
              >?</a>
            </div>
            <div className="flex items-center gap-2">
            <SwitchProfileItem variant="button" />
            <button
              onClick={() => setShowCloseModal(true)}
              className="flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-beveren-600 text-white rounded-lg hover:bg-beveren-700 transition-colors"
            >
              <MonitorX className="w-4 h-4" />
              <span>Close Shift</span>
            </button>
            </div>
          </div>
        </div>

        <div className="flex-1 px-4 py-4 mt-16 space-y-4">
          {/* Warning if no opening entry */}
          {hasNoOpeningEntry && (
            <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
              <div className="flex items-center">
                <div className="text-yellow-600 dark:text-yellow-400 mr-3">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                    No Opening Entry Found
                  </h3>
                  <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
                    You can still close the shift, but payment summary will not be available.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Payment Summary - Only show if not hidden */}
          {!hideExpectedAmount && !hasNoOpeningEntry && (
            <>
              {/* Payment Method Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                {(Object.values(paymentStats) as Array<{ name: string; amount: number }>).map((stat) => (
                  // Two rows: what it is, then its share and its amount.
                  <div key={stat.name} className="bg-white dark:bg-gray-800 rounded-lg px-3 py-2 border border-gray-200 dark:border-gray-700">
                    <div className="flex items-center gap-2 min-w-0">
                      {stat.name.toLowerCase().includes('cash') ? (
                        <Banknote className="w-4 h-4 flex-shrink-0 text-green-600 dark:text-green-400" />
                      ) : (
                        <CreditCard className="w-4 h-4 flex-shrink-0 text-orange-600 dark:text-orange-400" />
                      )}
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">{stat.name}</h3>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                        {total > 0 ? ((stat.amount / total) * 100).toFixed(1) : 0}% of total
                      </span>
                      <span className="text-base font-bold tabular-nums text-gray-900 dark:text-white whitespace-nowrap">
                        {formatCurrencyWithSymbol(stat.amount, posDetails?.currency || 'USD')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Filters */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-3 border border-gray-200 dark:border-gray-700">
            {/* One line on a wide screen; wraps as the window narrows. */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
              <div className="relative sm:flex-1 sm:min-w-[12rem]">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-beveren-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <DateRangeFilter
                from={fromDate}
                to={toDate}
                onChange={(from, to) => {
                  setFromDate(from);
                  setToDate(to);
                }}
                className="sm:order-last"
              />

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full sm:w-auto px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-beveren-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="all">All Status</option>
                <option value="Draft">Draft</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Partly Paid">Partly Paid</option>
                <option value="Paid">Paid</option>
                <option value="Overdue">Overdue</option>
                <option value="Return">Return</option>
                <option value="Credit Note Issued">Credit Note Issued</option>

                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="w-full sm:w-auto px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-beveren-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
              >
                <option value="all">All Payments</option>
                {modes.map((mode) => (
                  <option key={mode.name} value={mode.name}>

                    {mode.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Invoices Table */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                All Invoices ({filteredInvoices.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      <SortableHeaderButton label="Invoice" sortKey="id" activeKey={invoiceSortKey} direction={invoiceSortDirection} onSort={toggleInvoiceSort} />
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">
                      <SortableHeaderButton label="Date" sortKey="date" activeKey={invoiceSortKey} direction={invoiceSortDirection} onSort={toggleInvoiceSort} />
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      <SortableHeaderButton label="Customer" sortKey="customer" activeKey={invoiceSortKey} direction={invoiceSortDirection} onSort={toggleInvoiceSort} />
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      <SortableHeaderButton label="Cashier" sortKey="cashier" activeKey={invoiceSortKey} direction={invoiceSortDirection} onSort={toggleInvoiceSort} />
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      <SortableHeaderButton label="Payment" sortKey="paymentMethod" activeKey={invoiceSortKey} direction={invoiceSortDirection} onSort={toggleInvoiceSort} />
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      <SortableHeaderButton label="Amount" sortKey="amount" activeKey={invoiceSortKey} direction={invoiceSortDirection} onSort={toggleInvoiceSort} />
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      <SortableHeaderButton label="Status" sortKey="status" activeKey={invoiceSortKey} direction={invoiceSortDirection} onSort={toggleInvoiceSort} />
                    </th>
                    {posDetails?.is_zatca_enabled && (
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        Zatca Status
                      </th>
                    )}
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-600">
                  {sortedInvoices.map((invoice) => (
                    <tr key={invoice.id} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900 dark:text-white">{invoice.id}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">{formatDateTime(invoice.date, invoice.time)}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">{invoice.customer}</div>

                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                        {invoice.cashier}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="text-sm text-gray-900 dark:text-white">{invoice.paymentMethod}</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900 dark:text-white">
                          {formatCurrencyWithSymbol(invoice.totalAmount, invoice.currency)}
                        </div>
                        {invoice.giftCardDiscount > 0 && (
                          <div className="text-xs text-green-600 dark:text-green-400">
                            -{formatCurrencyWithSymbol(invoice.giftCardDiscount, invoice.currency)} gift card
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={getStatusBadge(invoice.status)}>{invoice.status}</span>
                      </td>
                      {posDetails?.is_zatca_enabled && (
                        <td className="px-6 py-4 whitespace-nowrap">
                                                {/* @ts-expect-error just ignore */}
                          <span className={getStatusBadge(invoice.custom_zatca_submit_status)}>{invoice.custom_zatca_submit_status}</span>
                        </td>
                      )}
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex space-x-2">
                          {invoice.canOpen !== false ? (
                            <button
                              onClick={() => handleViewInvoice(invoice)}
                              className="text-beveren-600 hover:text-beveren-900 flex items-center space-x-1"
                            >
                              <Eye className="w-4 h-4" />
                              <span>View</span>
                            </button>
                          ) : (
                            <span className="text-gray-400 text-xs" title="Rung by another cashier">—</span>
                          )}

                          {invoice.status === "Draft" && (
                            <button
                              onClick={() => handleDeleteClick(invoice)}
                              className="text-red-600 hover:text-red-900 flex items-center space-x-1"
                            >
                              <MonitorX className="w-4 h-4" />
                              <span>Delete</span>
                            </button>
                          )}
                                                {/* @ts-expect-error just ignore */}
                          {invoice.canOpen !== false && canProcessReturns && ["Paid", "Unpaid", "Overdue", "Partly Paid", "Credit Note Issued"].includes(invoice.status) && !invoice.is_return && hasReturnableItems(invoice) && (
                            <button
                              onClick={() => handleSingleReturnClick(invoice)}
                              className="text-orange-600 hover:text-orange-900 flex items-center space-x-1"
                            >
                              <RotateCcw className="w-4 h-4" />
                              <span>Return</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredInvoices.length === 0 && <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">No invoices to show.</p>}
          </div>
        </div>

        {/* Close Shift Modal */}
        {showCloseModal && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl p-6 w-full max-w-4xl mx-4">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Close Shift</h2>
                <button
                  onClick={() => setShowCloseModal(false)}
                  className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
                {summaryLoading && !hasPaymentStats && (
                  <div className="p-4 text-sm text-gray-500 dark:text-gray-400">Loading the shift's totals...</div>
                )}
                {!summaryLoading && !hasPaymentStats && summaryError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-900/20 dark:text-red-200">
                    Could not load the shift's totals: {summaryError}{" "}
                    <button type="button" onClick={() => void refreshSummary()} className="ml-1 font-semibold underline">
                      Retry
                    </button>
                  </div>
                )}
                {!summaryLoading && !hasPaymentStats && !summaryError && (
                  <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800 dark:border-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-200">
                    No payment modes were found for this session. Check that the POS Opening Entry has opening balance rows and that the POS Profile has payment methods configured.
                  </div>
                )}

                {hasPaymentStats && (
                  <ClosingCountRows
                    stats={Object.values(paymentStats)}
                    counted={closingAmounts}
                    onCountChange={handleClosingAmountChange}
                    currency={posDetails?.currency || 'USD'}
                    hideExpected={Boolean(hideExpectedAmount)}
                    varianceClass={getVarianceClass}
                    banked={bankedAmounts}
                    onBankedChange={handleBankedChange}
                    floatModes={floatModes}
                  />
                )}
              </div>

              <div className="flex justify-end space-x-3 mt-6 pt-4 border-t border-gray-200 dark:border-gray-600">
                <button
                  onClick={() => setShowCloseModal(false)}
                  className="px-4 py-2 text-red-600 dark:text-gray-400 hover:text-red-500 dark:hover:text-red-500 font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleFinalClose}
                  disabled={closeBlocked}
                  className={`px-6 py-2 rounded-lg font-medium transition-colors ${
                    closeBlocked
                      ? 'bg-gray-400 text-gray-200 cursor-not-allowed'
                      : 'bg-beveren-600 text-white hover:bg-beveren-700'
                  }`}
                >
                  {isCreating ? 'Closing...' : 'Close Shift'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Held Orders */}
        {(heldOrders.length > 0 || isLoadingHeldOrders) && (
          <div className="mx-4 mb-4 bg-white dark:bg-gray-800 rounded-xl border border-orange-200 dark:border-orange-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-orange-200 dark:border-orange-700 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                Held Orders ({heldOrders.length})
              </h3>
              <span className="text-xs text-orange-600 dark:text-orange-400 font-medium px-2 py-1 bg-orange-50 dark:bg-orange-900/20 rounded">
                Pending
              </span>
            </div>
            <div className="overflow-x-auto">
              {isLoadingHeldOrders ? (
                <div className="px-4 py-8 text-center text-gray-500 dark:text-gray-400 text-sm">Loading held orders…</div>
              ) : (
                <table className="w-full">
                  <thead className="bg-gray-50 dark:bg-gray-700">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Order</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Customer</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Amount</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Items</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-600">
                    {heldOrders.map((order) => (
                      <tr key={order.name} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                        <td className="px-4 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900 dark:text-white">{order.name}</div>
                          <div className="text-xs text-gray-500 dark:text-gray-400">{order.transaction_date}</div>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900 dark:text-white">{order.customer_name || order.customer}</div>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900 dark:text-white">
                            {formatCurrencyWithSymbol(order.grand_total, order.currency)}
                          </div>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-500 dark:text-gray-400">
                            {(order.items || []).length} item(s)
                          </div>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium">
                          <div className="flex space-x-2">
                            <button
                              onClick={() => handleResumeHeldOrder(order.name)}
                              disabled={isResumingOrder === order.name}
                              className="text-beveren-600 hover:text-beveren-900 flex items-center space-x-1 disabled:opacity-50"
                            >
                              <RotateCcw className="w-4 h-4" />
                              <span>{isResumingOrder === order.name ? "Loading…" : "Resume"}</span>
                            </button>
                            <button
                              onClick={() => handleDeleteHeldOrderClick(order)}
                              className="text-red-600 hover:text-red-900 flex items-center space-x-1"
                            >
                              <MonitorX className="w-4 h-4" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Invoice View Modal */}
        <InvoiceViewModal
          invoice={selectedInvoice}
          isOpen={showInvoiceModal}
          onClose={() => setShowInvoiceModal(false)}
          onRefund={handleRefund}
          onCancel={handleCancel}
        />

        {/* Single Invoice Return Modal */}
        <SingleInvoiceReturn
          invoice={selectedInvoiceForReturn}
          isOpen={showSingleReturn}
          onClose={() => setShowSingleReturn(false)}
          onSuccess={handleSingleReturnSuccess}
        />

        {/* Delete Confirmation Dialog */}
        <ConfirmDialog
          isOpen={showDeleteConfirm}
          onClose={handleDeleteCancel}
          onConfirm={handleDeleteConfirm}
          title="Delete Draft Invoice"
          message={`Are you sure you want to delete draft invoice ${invoiceToDelete?.id}? This action cannot be undone.`}
          confirmText="Delete"
          cancelText="Cancel"
          confirmButtonClass="bg-red-600 hover:bg-red-700 text-white"
        />

        {/* Delete Held Order Confirmation */}
        <ConfirmDialog
          isOpen={showDeleteHeldOrderConfirm}
          onClose={handleDeleteHeldOrderCancel}
          onConfirm={handleDeleteHeldOrderConfirm}
          title="Delete Held Order"
          message={`Are you sure you want to delete held order ${heldOrderToDelete?.name}? This action cannot be undone.`}
          confirmText="Delete"
          cancelText="Cancel"
          confirmButtonClass="bg-red-600 hover:bg-red-700 text-white"
        />
      </div>
    </div>
  );
}
