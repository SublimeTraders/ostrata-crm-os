import { ADMIN_TABLE_FRAME } from "@/components/admin/admin-table-styles";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export function AdminTableSkeleton({
  rows = 3,
  columns = 4,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <Table className={cn(ADMIN_TABLE_FRAME)} aria-busy="true" aria-label="Loading table">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {Array.from({ length: columns }, (_, index) => (
            <TableHead key={index}>
              <span className="inline-block h-3 w-16 animate-pulse rounded bg-[var(--surface-3)]" />
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: rows }, (_, rowIndex) => (
          <TableRow key={rowIndex}>
            {Array.from({ length: columns }, (_, colIndex) => (
              <TableCell key={colIndex}>
                <span
                  className="inline-block h-3 animate-pulse rounded bg-[var(--surface-3)]"
                  style={{ width: `${4 + ((rowIndex + colIndex) % 3) * 3}rem` }}
                />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
