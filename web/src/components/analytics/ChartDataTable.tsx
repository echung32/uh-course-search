import { useState } from "react";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface ChartDataTableProps {
  caption: string;
  columns: readonly string[];
  rows: readonly { id: string; term: string; values: readonly number[] }[];
  formatValue?: (value: number) => string;
}

/** F-01: Expose the same terms and series as the plot in a browsable table. */
export function ChartDataTable({ caption, columns, rows, formatValue = String }: ChartDataTableProps) {
  const [showTable, setShowTable] = useState(false);
  return (
    <details className="mt-3 rounded-md border px-3 py-2 text-sm" onToggle={(event) => setShowTable(event.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Show data table</summary>
      {showTable && (
        <Table className="mt-2 tabular-nums" scrollLabel={`${caption} data`}>
          <TableCaption className="caption-top text-left">{caption}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Term</TableHead>
              {columns.map((column) => <TableHead key={column} scope="col">{column}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ id, term, values }) => (
              <TableRow key={id}>
                <th scope="row" className="min-w-24 px-4 py-3 text-left font-medium">{term}</th>
                {values.map((value, index) => (
                  <TableCell key={columns[index]}>{formatValue(value)}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </details>
  );
}
