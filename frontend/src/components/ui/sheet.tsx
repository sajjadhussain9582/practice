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

type SheetSide = 'top' | 'right' | 'bottom' | 'left';

const sideClasses: Record<SheetSide, string> = {
  top: 'inset-x-0 top-0 h-auto max-h-[70dvh] w-full border-b',
  right: 'inset-y-0 right-0 h-dvh max-h-dvh w-full border-l sm:max-w-xl',
  bottom: 'inset-x-0 bottom-0 h-auto max-h-[70dvh] w-full border-t',
  left: 'inset-y-0 left-0 h-dvh max-h-dvh w-full border-r sm:max-w-xl',
};

export function SheetContent({
  children,
  className,
  side = 'right',
}: {
  children: ReactNode;
  className?: string;
  side?: SheetSide;
}) {
  return (
    <DialogContent
      containerClassName={clsx(
        'p-0 sm:p-0',
        side === 'right' && 'items-start justify-end sm:items-start sm:justify-end',
        side === 'left' && 'items-start justify-start sm:items-start sm:justify-start',
        side === 'top' && 'items-start justify-center sm:items-start sm:justify-center',
        side === 'bottom' && 'items-end justify-center sm:items-end sm:justify-center'
      )}
      overlayClassName="bg-transparent backdrop-blur-0"
      lockScroll={false}
      className={clsx(
        'mr-0 ml-0 rounded-none border-slate-200 shadow-2xl',
        sideClasses[side],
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
