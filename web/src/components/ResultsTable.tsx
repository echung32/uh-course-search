import { decodeBannerText } from "@/lib/bannerText";
import { useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  HintButton,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { SectionDetails } from "./SectionDetails";
import { CoverageDialog, type CoverageParams } from "./CoverageDialog";
import { abbreviateCampus } from "@/lib/campuses";
import { ScheduleCells, meetingsNeedDates, scheduleHeaders } from "@/components/ScheduleCell";
import { cn } from "@/lib/utils";
import { sectionStatus, STATUS_RAIL, STATUS_LABEL } from "@/lib/sectionStatus";
import {
  attributeFamily,
  FAMILY_BADGE_CLASS,
  sortAttributes,
} from "@/lib/attributes";
import { PAGE_SIZE_OPTIONS, DEFAULT_PAGE_SIZE } from "@/lib/pageSize";
import type { CourseSection, DateRange, MeetingTime, SearchResultsResponse } from "@/lib/sis/types";

// Total columns including the leading expand toggle, the (optional) Campus
// column and the Schedule sub-columns (Days | Time | Room, plus Dates when the
// page has any) — kept in sync with the header / skeleton / empty-state /
// expanded-row colSpans below.
function columnCount(showCampus: boolean, scheduleColumns: number): number {
  return 10 + (showCampus ? 1 : 0) + scheduleColumns;
}

function sectionMeetings(section: CourseSection): MeetingTime[] {
  return section.meetingsFaculty.map((mf) => mf.meetingTime).filter((mt): mt is MeetingTime => mt != null);
}

interface ResultsTableProps {
  results: SearchResultsResponse | null;
  /** Current search's sort + filters, for the cache-coverage grid. */
  searchParams: CoverageParams | null;
  /** Wall-clock duration (ms) of the fetch that produced `results`. */
  tookMs: number | null;
  isLoading: boolean;
  onPageChange: (pageOffset: number) => void;
  onPageSizeChange: (pageMaxSize: number) => void;
  /** Open the detail dialog for a CRN (e.g. a clicked cross-listed CRN). */
  onSelectCrn: (crn: string, trigger?: HTMLElement) => void;
  /**
   * Show the Campus column. Off when the search is already scoped to a single
   * campus — every row would carry the same value, so it's wasted width.
   */
  showCampus?: boolean;
}

function SectionRow({
  section,
  onSelectCrn,
  showCampus,
  usualDateRange,
  showDates,
  columns,
}: {
  section: CourseSection;
  onSelectCrn: (crn: string, trigger?: HTMLElement) => void;
  showCampus: boolean;
  usualDateRange: DateRange | null | undefined;
  showDates: boolean;
  columns: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const status = sectionStatus(section);
  const primaryFaculty = section.faculty.find((f) => f.primaryIndicator) ?? section.faculty[0];
  const meetings = sectionMeetings(section);

  return (
    <>
    <TableRow
      className="cursor-pointer"
      onClick={() => setExpanded((v) => !v)}
    >
      <TableCell className={cn("w-8 border-l-4", STATUS_RAIL[status])}>
        <button type="button" className="grid size-8 place-items-center rounded"
          aria-label={`Details for ${section.subjectCourse}, CRN ${section.courseReferenceNumber}`}
          aria-expanded={expanded}
          onClick={(event) => {
            event.stopPropagation();
            setExpanded((v) => !v);
          }}
        >
          <ChevronDown className={cn("size-4 transition-transform", !expanded && "-rotate-90")} />
        </button>
      </TableCell>
      <TableCell className="font-mono text-xs">
        {/* The CRN opens the detail dialog (which carries the shareable `view`
            permalink); stop propagation so it doesn't also toggle the row's
            inline panel. The rest of the row still expands inline on click. */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectCrn(section.courseReferenceNumber, e.currentTarget);
          }}
          className="cursor-pointer text-blue-600 underline decoration-dotted underline-offset-2 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
          title="Open details & shareable link"
        >
          {section.courseReferenceNumber}
        </button>
      </TableCell>
      <TableCell className="font-mono font-medium">{section.subjectCourse}</TableCell>
      {showCampus && (
        <TableCell className="text-sm text-muted-foreground">
          {section.campusDescription ? (
            <HintButton hint={decodeBannerText(section.campusDescription)} className="cursor-help underline decoration-dotted underline-offset-2">
              {abbreviateCampus(decodeBannerText(section.campusDescription))}
            </HintButton>
          ) : (
            "—"
          )}
        </TableCell>
      )}
      <TableCell className="text-center">{section.sequenceNumber}</TableCell>
      <TableCell>
        <span className="text-sm">{decodeBannerText(section.courseTitle)}</span>
      </TableCell>
      <TableCell className="text-center">
        {section.creditHours ?? section.creditHourLow ?? "—"}
      </TableCell>
      <TableCell>
        {primaryFaculty?.displayName ? (
          <span className="text-sm">{decodeBannerText(primaryFaculty.displayName)}</span>
        ) : (
          <span className="text-muted-foreground text-sm">TBA</span>
        )}
      </TableCell>
      <ScheduleCells meetings={meetings} usualDateRange={usualDateRange} showDates={showDates} />
      <TableCell className="text-center text-sm">
        <span className={section.seatsAvailable > 0 ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}>
          {section.enrollment}/{section.maximumEnrollment}
        </span>
        {/* The status in words; the row's coloured rail repeats it visually (WCAG 1.4.1). */}
        <span data-testid="section-status" className="block text-xs text-muted-foreground">
          {STATUS_LABEL[status]}
        </span>
      </TableCell>
      <TableCell className="text-center text-sm">
        {section.waitCapacity > 0 ? (
          <HintButton hint={`${section.waitAvailable} waitlist seat${section.waitAvailable === 1 ? "" : "s"} available`}
            className={cn("cursor-help underline decoration-dotted", section.waitAvailable > 0 ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400")}>
            {section.waitCount}/{section.waitCapacity}
          </HintButton>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        {section.sectionAttributes.length === 0 ? (
          <span className="text-muted-foreground text-sm">—</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {sortAttributes(section.sectionAttributes).map((a, i) => (
              <HintButton key={`${a.code}-${i}`} hint={decodeBannerText(a.description)}
                className={cn(badgeVariants({ variant: "outline" }), "cursor-help", FAMILY_BADGE_CLASS[attributeFamily(a.code)])}>
                {a.code}
              </HintButton>
            ))}
          </div>
        )}
      </TableCell>
    </TableRow>
    {expanded && (
      <TableRow className="bg-muted/30 hover:bg-muted/30">
        <TableCell
          colSpan={columns}
          className={cn("px-0 py-0 align-top border-l-4", STATUS_RAIL[status])}
        >
          <div className="sticky left-0 w-full max-w-[calc(100cqi-4px)] px-4 sm:px-6">
            <SectionDetails section={section} onSelectCrn={onSelectCrn} />
          </div>
        </TableCell>
      </TableRow>
    )}
    </>
  );
}

// First-load placeholder rows: enough to push the footer below the fold on a
// typical screen, so it isn't dragged down when the real (taller) rows land.
const MAX_SKELETON_ROWS = 10;

function SkeletonRows({ columns, rows }: { columns: number; rows: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <TableRow key={i}>
          {Array.from({ length: columns }).map((__, j) => (
            <TableCell key={j}>
              <Skeleton className="h-4 w-full" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

export function ResultsTable({
  results,
  searchParams,
  tookMs,
  isLoading,
  onPageChange,
  onPageSizeChange,
  onSelectCrn,
  showCampus = true,
}: ResultsTableProps) {
  // The Dates sub-column only when some meeting on this page has dates to show.
  const showDates =
    results?.data.some((s) => meetingsNeedDates(sectionMeetings(s), results.usualDateRange)) ?? false;
  const headers = scheduleHeaders(showDates);
  const columns = columnCount(showCampus, headers.length);

  const totalCount = results?.totalCount ?? 0;
  const pageOffset = results?.pageOffset ?? 0;
  const pageMaxSize = results?.pageMaxSize ?? DEFAULT_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageMaxSize));
  const currentPage = Math.floor(pageOffset / pageMaxSize) + 1;
  const lastPageOffset = (totalPages - 1) * pageMaxSize;

  const summary = totalCount === 0
    ? "No results found"
    : `Showing ${pageOffset + 1}–${Math.min(pageOffset + pageMaxSize, totalCount)} of ${totalCount} sections`;

  return (
    <TooltipProvider delayDuration={150}>
    <div className="space-y-4">
      {/* The toolbar is laid out (with placeholders) while the first page loads,
          not only once results exist — inserting it above the table when the
          results land shoved the whole table down (the page's largest layout
          shift). Hidden entirely only when there is nothing to show. */}
      <div className={results || isLoading ? "flex flex-col gap-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between" : "sr-only"}>
          <span>
            <span role="status" aria-atomic="true">
              {/* Announce a running search (WCAG 4.1.3) without changing what's on screen. */}
              {isLoading ? <span className="sr-only">Searching…</span> : results ? summary : ""}
            </span>
            {!results && isLoading && <Skeleton aria-hidden="true" className="inline-block h-4 w-56 align-middle" />}
            {totalCount > 0 && results?.coverage && searchParams && (
              <>
                {" · "}
                <CoverageDialog params={searchParams} summary={results.coverage} />
              </>
            )}
            {tookMs != null && <> · Took {Math.round(tookMs)} ms</>}
          </span>

          {(results || isLoading) && <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs">Rows per page</span>
              <Select
                disabled={!results}
                value={String(pageMaxSize)}
                onValueChange={(v) => onPageSizeChange(Number(v))}
              >
                <SelectTrigger className="h-8 w-[72px]" aria-label="Rows per page">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZE_OPTIONS.map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {results ? (
              <span className="text-xs">
                Page {currentPage} of {totalPages}
              </span>
            ) : (
              <Skeleton aria-hidden="true" className="h-4 w-20" />
            )}

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label="First page"
                disabled={!results || currentPage <= 1}
                onClick={() => onPageChange(0)}
              >
                <ChevronsLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label="Previous page"
                disabled={!results || currentPage <= 1}
                onClick={() => onPageChange(pageOffset - pageMaxSize)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label="Next page"
                disabled={!results || currentPage >= totalPages}
                onClick={() => onPageChange(pageOffset + pageMaxSize)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                aria-label="Last page"
                disabled={!results || currentPage >= totalPages}
                onClick={() => onPageChange(lastPageOffset)}
              >
                <ChevronsRight className="h-4 w-4" />
              </Button>
            </div>
          </div>}
      </div>

      {(results || isLoading) && <div className="@container rounded-md border">
        <Table scrollLabel="Course section results">
          <TableHeader>
            <TableRow>
              <TableHead rowSpan={2} className="w-8"><span className="sr-only">Details</span></TableHead>
              <TableHead rowSpan={2} className="w-20">CRN</TableHead>
              <TableHead rowSpan={2} className="w-24">Course</TableHead>
              {showCampus && <TableHead rowSpan={2}>Campus</TableHead>}
              <TableHead rowSpan={2} className="w-16 text-center">Sec</TableHead>
              <TableHead rowSpan={2}>Title</TableHead>
              <TableHead rowSpan={2} className="w-16 text-center">Cr</TableHead>
              <TableHead rowSpan={2}>Instructor</TableHead>
              <TableHead colSpan={headers.length} className="h-8 pb-0">Schedule</TableHead>
              <TableHead rowSpan={2} className="w-20 text-center">Enrolled</TableHead>
              <TableHead rowSpan={2} className="w-20 text-center">Waitlist</TableHead>
              <TableHead rowSpan={2}>Attributes</TableHead>
            </TableRow>
            <TableRow>
              {headers.map((h) => (
                <TableHead key={h} className="h-6 px-2 pb-1 text-xs font-normal">{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          {/* Skeleton only for the first load. Once there are results, a page
              change or new search keeps the old rows (dimmed, inert) until the
              new ones arrive, so the table doesn't collapse to the skeleton's
              height and back. The dim is delayed so a fast response doesn't
              flicker. */}
          <TableBody
            aria-busy={isLoading || undefined}
            inert={isLoading && !!results}
            className={cn(
              "transition-opacity",
              isLoading && results && "opacity-50 delay-150 duration-200",
            )}
          >
            {isLoading && !results ? (
              <SkeletonRows columns={columns} rows={Math.min(pageMaxSize, MAX_SKELETON_ROWS)} />
            ) : results?.data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns} className="h-24 text-center text-muted-foreground">
                  No course sections match your search.
                </TableCell>
              </TableRow>
            ) : (
              results?.data.map((section) => (
                <SectionRow
                  key={section.courseReferenceNumber}
                  section={section}
                  onSelectCrn={onSelectCrn}
                  showCampus={showCampus}
                  usualDateRange={results?.usualDateRange}
                  showDates={showDates}
                  columns={columns}
                />
              ))
            )}
          </TableBody>
        </Table>
      </div>}
    </div>
    </TooltipProvider>
  );
}
