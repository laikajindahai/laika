import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "./cn";

// Dense table with a sticky header. Wrap in a scroll container (max height) for the sticky part to work.
export function TableWrap({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("overflow-auto rounded-md border border-line bg-surface", className)} {...rest} />;
}
export function Table({ className, ...rest }: HTMLAttributes<HTMLTableElement>) {
  return <table className={cn("w-full border-collapse text-left text-sm tnum", className)} {...rest} />;
}
export function Th({ className, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th scope="col" className={cn("sticky top-0 z-10 whitespace-nowrap border-b border-line bg-raised px-3 py-2 text-xs font-medium text-muted", className)} {...rest} />;
}
export function Td({ className, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("border-b border-line px-3 py-2.5 align-middle", className)} {...rest} />;
}
export function Tr({ className, interactive, ...rest }: HTMLAttributes<HTMLTableRowElement> & { interactive?: boolean }) {
  return <tr className={cn("transition-colors duration-150", interactive && "cursor-pointer hover:bg-raised", className)} {...rest} />;
}
