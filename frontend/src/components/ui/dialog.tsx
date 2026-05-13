import {
  createContext,
  useContext,
  useEffect,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { clsx } from "clsx";

type DialogContextValue = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locked: boolean;
};

const DialogContext = createContext<DialogContextValue | null>(null);

function useDialogContext() {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error("Dialog components must be used within Dialog.");
  }
  return context;
}

function useDialogKeyboardClose(
  open: boolean,
  onOpenChange: (open: boolean) => void,
) {
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);
}

function useBodyScrollLock(open: boolean, enabled: boolean) {
  useEffect(() => {
    if (!open || !enabled) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [open, enabled]);
}

export function Dialog({
  open,
  onOpenChange,
  children,
  locked = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  locked?: boolean;
}) {
  const safeChange = locked ? () => {} : onOpenChange;
  return (
    <DialogContext.Provider value={{ open, onOpenChange: safeChange, locked }}>
      {children}
    </DialogContext.Provider>
  );
}

export function DialogContent({
  children,
  className,
  containerClassName,
  overlayClassName,
  showClose = true,
  lockScroll = true,
}: {
  children: ReactNode;
  className?: string;
  containerClassName?: string;
  overlayClassName?: string;
  showClose?: boolean;
  lockScroll?: boolean;
}) {
  const { open, onOpenChange, locked } = useDialogContext();
  useDialogKeyboardClose(open, onOpenChange);
  useBodyScrollLock(open, lockScroll);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close dialog"
        className={clsx(
          "absolute inset-0 bg-slate-900/20 backdrop-blur-[2px]",
          locked && "pointer-events-none",
          overlayClassName,
        )}
        onClick={() => onOpenChange(false)}
      />
      <div
        className={clsx(
          "relative z-10 flex min-h-dvh items-start justify-center p-4 sm:items-center sm:p-6",
          containerClassName,
        )}
      >
        <div
          className={clsx(
            "relative flex w-full max-w-lg max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl",
            className,
          )}
        >
          {showClose && !locked && (
            <button
              type="button"
              aria-label="Close dialog"
              onClick={() => onOpenChange(false)}
              className="absolute right-4 top-4 z-10 text-slate-400 hover:text-slate-600 text-xl leading-none"
            >
              ×
            </button>
          )}
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function DialogHeader({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx("border-b border-slate-200 px-6 py-4", className)}>
      {children}
    </div>
  );
}

export function DialogTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2 className={clsx("text-slate-900 font-semibold text-base", className)}>
      {children}
    </h2>
  );
}

export function DialogDescription({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p className={clsx("mt-1 text-sm text-slate-500", className)}>{children}</p>
  );
}

export function DialogBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx("min-h-0 overflow-y-auto px-6 py-5", className)}>
      {children}
    </div>
  );
}

export function DialogFooter({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        "flex justify-end gap-3 border-t border-slate-200 px-6 py-4",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function DialogClose({
  children,
  className,
}: HTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  const { onOpenChange } = useDialogContext();

  return (
    <button
      type="button"
      onClick={() => onOpenChange(false)}
      className={className}
    >
      {children}
    </button>
  );
}

/** Used only by SheetContent. Fixed side-drawer — no modal layout, no dark overlay. */
export function SheetPanelContent({
  children,
  className,
  side = "right",
  showClose = false,
}: {
  children: ReactNode;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
  showClose?: boolean;
}) {
  const { open, onOpenChange, locked } = useDialogContext();
  useDialogKeyboardClose(open, onOpenChange);
  // No body-scroll lock — drawer sits beside content, not over it

  if (!open) return null;

  const sideBase: Record<string, string> = {
    right: "top-0 right-0 h-dvh border-l",
    left: "top-0 left-0  h-dvh border-r",
    top: "top-0 left-0 right-0 border-b",
    bottom: "bottom-0 left-0 right-0 border-t",
  };

  return createPortal(
    <>
      {/* Scrim sits BEHIND the panel (z-40), does not cover it (z-50) */}
      <button
        type="button"
        aria-label="Close drawer"
        className={clsx("fixed inset-0 z-40 bg-black/10", locked && "pointer-events-none")}
        onClick={() => onOpenChange(false)}
      />
      <div
        className={clsx(
          "fixed z-50 flex flex-col bg-white border-slate-200 shadow-2xl",
          sideBase[side],
          className,
        )}
      >
        {showClose && (
          <button
            type="button"
            aria-label="Close"
            onClick={() => onOpenChange(false)}
            className="absolute right-4 top-4 z-10 text-slate-400 hover:text-slate-600 text-xl leading-none"
          >
            ×
          </button>
        )}
        {children}
      </div>
    </>,
    document.body,
  );
}
