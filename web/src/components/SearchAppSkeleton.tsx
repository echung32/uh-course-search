import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ResultsTable } from "./ResultsTable";

// The form's fields, in SearchForm's order. Each placeholder uses the real
// <Label> plus a box at the control's height (inputs and combobox triggers are
// h-10), so it matches the live field's geometry.
const FIELDS = [
  "Term",
  "Subject",
  "Course Number",
  "CRN",
  "Campus",
  "College",
  "Department",
  "Attributes",
];

const noop = () => {};

/**
 * Server-rendered stand-in for the `client:only` SearchApp island. Without it
 * the server HTML has nothing where the island goes, so the form and results
 * pop in on hydration and push the footer down. It mirrors SearchForm's grid
 * and footer, then renders the real ResultsTable in its loading state, since
 * the island starts by auto-running a search.
 */
export function SearchAppSkeleton({ showCampus }: { showCampus: boolean }) {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-4" aria-hidden="true">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {FIELDS.map((label) => (
            <div key={label} className="space-y-2">
              <Label>{label}</Label>
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center space-x-2">
            <Skeleton className="h-6 w-11 rounded-full" />
            <Label>Open sections only</Label>
          </div>
          <Skeleton className="h-11 w-full sm:w-48" />
        </div>
      </div>
      <ResultsTable
        results={null}
        searchParams={null}
        tookMs={null}
        isLoading
        onPageChange={noop}
        onPageSizeChange={noop}
        onSelectCrn={noop}
        showCampus={showCampus}
      />
    </div>
  );
}
