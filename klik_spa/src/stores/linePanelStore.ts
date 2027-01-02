import { create } from "zustand";

const KEY = "klik-line-panel-open";

/** The cashier's last choice on this device; before one, open only where there is room beside the grid. */
function initiallyOpen(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved !== null) return saved === "1";
  } catch {
    // Storage blocked: fall through to the default.
  }
  return !window.matchMedia("(max-width: 767px)").matches;
}

interface LinePanelState {
  open: boolean;
  setOpen: (open: boolean) => void;
}

/** The grid till's item details panel: toggled from the top bar, closed from the panel itself. */
export const useLinePanelStore = create<LinePanelState>((set) => ({
  open: initiallyOpen(),
  setOpen: (open) => {
    try {
      window.localStorage.setItem(KEY, open ? "1" : "0");
    } catch {
      // Not remembered, still toggled.
    }
    set({ open });
  },
}));
