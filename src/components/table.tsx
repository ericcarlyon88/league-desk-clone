/** Small shared table pieces. Numbers are right-aligned and use tabular figures so columns line up. */
export function Th({ children, num }: { children: React.ReactNode; num?: boolean }) {
  return <th className={`whitespace-nowrap px-2 py-2 font-normal ${num ? "text-right" : "text-left"}`}>{children}</th>;
}
export function Td({ children, num, strong }: { children: React.ReactNode; num?: boolean; strong?: boolean }) {
  return (
    <td className={`whitespace-nowrap px-2 py-2 ${num ? "text-right tabular-nums" : ""} ${strong ? "font-semibold" : ""}`}>{children}</td>
  );
}
export function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  );
}
