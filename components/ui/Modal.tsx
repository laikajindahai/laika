"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

// An in-page modal on the native <dialog>: showModal() traps focus, makes the rest inert and closes
// on Esc. Focus returns to the opener on close. Backdrop click closes it.
export default function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={title}
      className="enter m-auto w-[calc(100%-32px)] max-w-md rounded-md border border-line-strong bg-surface p-0 text-fg"
    >
      {open && (
        <div className="p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 className="text-base font-medium">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 inline-flex h-12 w-12 items-center justify-center rounded-md text-muted transition-colors duration-150 hover:text-fg">
              <X size={20} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
