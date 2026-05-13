import { type ReactNode } from "react";
import { clsx } from "clsx";
import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SheetPanelContent,
} from "./dialog";

export function Sheet({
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
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locked={locked}>
      {children}
    </Dialog>
  );
}

type SheetSide = "top" | "right" | "bottom" | "left";

export function SheetContent({
  children,
  className,
  side = "right",
}: {
  children: ReactNode;
  className?: string;
  side?: SheetSide;
}) {
  const widthClass =
    side === "right" || side === "left" ? "w-full sm:w-[460px]" : "w-full";

  return (
    <SheetPanelContent side={side} className={clsx(widthClass, className)}>
      {children}
    </SheetPanelContent>
  );
}

export function SheetHeader({
  title,
  description,
  badge,
}: {
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <DialogHeader className="bg-linear-to-r from-teal-50 via-white to-white px-6 py-6">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-teal-600">
        Invite HR Admin
      </p>
      <DialogTitle className="text-2xl font-bold">{title}</DialogTitle>
      {description ? (
        <DialogDescription className="mt-2 max-w-md">
          {description}
        </DialogDescription>
      ) : null}
      {badge ? (
        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-teal-100 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700">
          {badge}
        </div>
      ) : null}
    </DialogHeader>
  );
}

export const SheetBody = DialogBody;
