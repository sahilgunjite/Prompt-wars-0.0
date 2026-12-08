"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Eye, MessageSquareWarning, MoreHorizontal } from "lucide-react";
import type { Invoice } from "@/lib/types";

interface InvoiceActionsMenuProps {
  invoice: Invoice;
  onMarkPaidAndVoucher: (invoice: Invoice) => void;
  onOpenDisputeModal: (invoice: Invoice) => void;
  onViewBreakdown: (invoice: Invoice) => void;
}

export function InvoiceActionsMenu({
  invoice,
  onMarkPaidAndVoucher,
  onOpenDisputeModal,
  onViewBreakdown,
}: InvoiceActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        btnRef.current &&
        !btnRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleClose = () => setOpen(false);
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("scroll", handleClose, true);
    window.addEventListener("resize", handleClose);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleClose, true);
      window.removeEventListener("resize", handleClose);
    };
  }, [open]);

  const toggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuHeight = invoice.status === "Paid" ? 48 : 118;
      const menuWidth = 224;
      const openUpward = rect.bottom + menuHeight > window.innerHeight - 12;
      setCoords({
        top: openUpward ? Math.max(12, rect.top - menuHeight - 4) : rect.bottom + 4,
        left: Math.max(12, rect.right - menuWidth),
      });
    }
    setOpen((v) => !v);
  };

  return (
    <div className="relative inline-block text-left">
      <button
        ref={btnRef}
        type="button"
        aria-label={`Actions for ${invoice.invoice_number}`}
        onClick={toggleMenu}
        className="cursor-pointer rounded-lg p-1.5 text-[#6B7280] transition hover:bg-[#F5F7FB] hover:text-[#111827]"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {open && (
        <div
          ref={menuRef}
          style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-56 rounded-xl border border-[#E8EEF5] bg-white p-1.5 shadow-xl"
        >
          {invoice.status !== "Paid" && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onMarkPaidAndVoucher(invoice);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#111827] hover:bg-[#F5F7FB]"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Mark Paid &amp; Get Voucher
            </button>
          )}
          {invoice.status !== "Paid" && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenDisputeModal(invoice);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#111827] hover:bg-[#F5F7FB]"
            >
              <MessageSquareWarning className="h-3.5 w-3.5 text-amber-600" />
              {invoice.status === "Disputed"
                ? "Resolve Quality Dispute"
                : "Log Quality Dispute"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onViewBreakdown(invoice);
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#111827] hover:bg-[#F5F7FB]"
          >
            <Eye className="h-3.5 w-3.5 text-[#1864F2]" />
            View Tax Breakdown
          </button>
        </div>
      )}
    </div>
  );
}
