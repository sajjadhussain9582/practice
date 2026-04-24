import { type ReactNode } from 'react';
import { clsx } from 'clsx';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './dialog';

export function Sheet({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {children}
    </Dialog>
  );
}

export function SheetContent({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <DialogContent
      className={clsx(
        'mr-0 ml-auto h-dvh max-h-dvh max-w-xl rounded-none border-l border-slate-200 shadow-2xl',
        className
      )}
    >
      {children}
    </DialogContent>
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
    <DialogHeader className="bg-gradient-to-r from-teal-50 via-white to-white px-6 py-6">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-teal-600">
        Invite HR Admin
      </p>
      <DialogTitle className="text-2xl font-bold">{title}</DialogTitle>
      {description ? <DialogDescription className="mt-2 max-w-md">{description}</DialogDescription> : null}
      {badge ? (
        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-teal-100 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700">
          {badge}
        </div>
      ) : null}
    </DialogHeader>
  );
}

export const SheetBody = DialogBody;
