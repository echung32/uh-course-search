import { decodeBannerText } from "@/lib/bannerText";
import { Fragment, useEffect, useState } from "react";
import { Check, Link2, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge, badgeVariants } from "@/components/ui/badge";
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
import { LocationLink } from "./LocationLink";
import { SectionDetails } from "./SectionDetails";
import { attributeFamily, FAMILY_BADGE_CLASS, sortAttributes } from "@/lib/attributes";
import { cn } from "@/lib/utils";
import { formatDays, formatTime } from "@/lib/meetingTime";
import type {
  CourseSection,
  MeetingTime,
  SearchResultsResponse,
} from "@/lib/sis/types";

interface SectionDialogProps {
  /** Current search term; a CRN is unique only within a term. */
  term: string;
  /** The CRN whose detail to show; null = dialog closed. */
  crn: string | null;
  /** Navigate the dialog to another CRN (e.g. a cross-listed sibling). */
  onSelectCrn: (crn: string) => void;
  /** Close the dialog (clears the `view` URL param). */
  onClose: () => void;
  restoreFocus: () => void;
}

function CopyLinkButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        // The URL already reflects the open CRN via the `view` param, so the
        // current href is the shareable permalink.
        navigator.clipboard?.writeText(window.location.href).then(
          () => setCopied(true),
          () => {}
        );
      }}
      className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
      title="Copy a shareable link to this section"
    >
      {copied ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}

function HeaderFacts({ section }: { section: CourseSection }) {
  const credits = section.creditHours ?? section.creditHourLow;

  return (
    <div className="space-y-4">
      {/* Identity meta. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <Badge variant="outline" className="font-mono">
          CRN {section.courseReferenceNumber}
        </Badge>
        <span className="text-muted-foreground">Section {section.sequenceNumber}</span>
        {section.campusDescription && (
          <span className="text-muted-foreground">{decodeBannerText(section.campusDescription)}</span>
        )}
        {credits != null && (
          <span className="text-muted-foreground">
            {credits} credit{credits === 1 ? "" : "s"}
          </span>
        )}
        {section.scheduleTypeDescription && (
          <span className="text-muted-foreground">{decodeBannerText(section.scheduleTypeDescription)}</span>
        )}
      </div>

      {/* Attributes (Focus / Gen-Ed / IDAP) up top — these are decision-driving
          requirements, so surface them above enrollment. Color-grouped by family,
          full description on hover (mirrors the results table). */}
      {section.sectionAttributes.length > 0 && (
        <div className="space-y-1">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Attributes
          </h4>
          <TooltipProvider delayDuration={150}>
            <div className="flex flex-wrap gap-1">
              {sortAttributes(section.sectionAttributes).map((a, i) => (
                <HintButton key={`${a.code}-${i}`} hint={decodeBannerText(a.description)}
                  className={cn(badgeVariants({ variant: "outline" }), "cursor-help", FAMILY_BADGE_CLASS[attributeFamily(a.code)])}>
                  {a.code}
                </HintButton>
              ))}
            </div>
          </TooltipProvider>
        </div>
      )}

      {/* Enrollment / waitlist, with the open/closed status as the section badge.
          Counts are colored by availability (mirrors the results table). */}
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Enrollment / Waitlist
          </h4>
          {section.openSection ? (
            <Badge variant="success">Open</Badge>
          ) : (
            <Badge variant="destructive">Closed</Badge>
          )}
        </div>
        <p className="text-sm">
          <span
            className={
              section.seatsAvailable > 0
                ? "text-green-700 dark:text-green-400"
                : "text-red-700 dark:text-red-400"
            }
          >
            {section.enrollment}/{section.maximumEnrollment} enrolled
          </span>
          {" · "}
          {section.waitCapacity > 0 ? (
            <span
              className={
                section.waitAvailable > 0
                  ? "text-green-700 dark:text-green-400"
                  : "text-red-700 dark:text-red-400"
              }
            >
              {section.waitCount}/{section.waitCapacity} waitlist ({section.waitAvailable} open)
            </span>
          ) : (
            <span className="text-muted-foreground">no waitlist</span>
          )}
        </p>
      </div>
    </div>
  );
}

/** Building (full name when available) + room, or a sensible fallback. */
function formatLocation(mt: MeetingTime): string {
  const place = mt.buildingDescription ?? mt.building;
  if (!place) return mt.room ? `Room ${mt.room}` : "—";
  return mt.room ? `${place} ${mt.room}` : place;
}

function formatDateRange(mt: MeetingTime): string {
  if (!mt.startDate && !mt.endDate) return "—";
  if (mt.startDate === mt.endDate) return mt.startDate ?? "—";
  return `${mt.startDate ?? "?"} – ${mt.endDate ?? "?"}`;
}

function formatTimeRange(mt: MeetingTime): string {
  if (!mt.beginTime && !mt.endTime) return "TBA";
  return `${formatTime(mt.beginTime)}–${formatTime(mt.endTime)}`;
}

/** Dedicated per-meeting view: one row per meeting so days/time, location, and
 *  dates line up instead of being crammed into a single line. */
function MeetingsTable({ meetings }: { meetings: MeetingTime[] }) {
  if (meetings.length === 0) {
    return <p className="text-sm text-muted-foreground">Meeting time TBA.</p>;
  }
  const rows = meetings.map((mt) => [
    formatDays(mt) || "—",
    formatTimeRange(mt),
    <LocationLink building={mt.building} room={mt.room} label={decodeBannerText(formatLocation(mt))} />,
    formatDateRange(mt),
  ]);
  const headers = ["Days", "Time", "Location", "Dates"];

  return (
    <>
      <ol aria-label="Section meetings" className="divide-y rounded-md border sm:hidden">
        {rows.map((values, i) => (
          <li key={i} className="p-3">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              {values.map((value, j) => (
                <Fragment key={headers[j]}>
                  <dt className="text-muted-foreground">{headers[j]}</dt>
                  <dd className="wrap-anywhere">{value}</dd>
                </Fragment>
              ))}
            </dl>
          </li>
        ))}
      </ol>
      <div className="hidden rounded-md border sm:block">
        <Table scrollLabel="Section meetings">
          <TableHeader>
            <TableRow>
              {headers.map((label) => <TableHead key={label} scope="col" className="h-8 text-xs font-medium">{label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((values, i) => (
              <TableRow key={i}>
                {values.map((value, j) => (
                  <TableCell key={headers[j]} className={cn("text-sm", j === 3 && "text-muted-foreground")}>{value}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

export function SectionDialog({ term, crn, onSelectCrn, onClose, restoreFocus }: SectionDialogProps) {
  const [section, setSection] = useState<CourseSection | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!crn || !term) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setSection(null);
    const query = new URLSearchParams({ term, crn });
    fetch(`/api/search?${query.toString()}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Lookup failed"))))
      .then((data: SearchResultsResponse) => {
        if (cancelled) return;
        const found = data.data?.[0] ?? null;
        setSection(found);
        setNotFound(!found);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setNotFound(true);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [term, crn]);

  return (
    <Dialog open={crn != null} onOpenChange={(open) => !open && onClose()}>
      {/* Anchor near the top (override the base's vertical centering) so the box
          grows downward as data loads in stages — re-centering a growing dialog
          is what makes the open feel jarring. min-h softens the spinner→content
          jump. */}
      <DialogContent onCloseAutoFocus={(event) => {
        event.preventDefault();
        restoreFocus();
      }} className="top-[7vh] max-h-[86vh] min-h-[16rem] max-w-3xl grid-cols-[minmax(0,1fr)] translate-y-0 overflow-y-auto wrap-anywhere">
        <DialogHeader>
          <div className="flex items-start justify-between gap-4 pr-6">
            <div>
              <DialogTitle className="font-mono">
                {section ? section.subjectCourse : `CRN ${crn ?? ""}`}
              </DialogTitle>
              <DialogDescription>
                {section ? decodeBannerText(section.courseTitle) : "Section details"}
              </DialogDescription>
            </div>
            <CopyLinkButton />
          </div>
        </DialogHeader>

        {loading && (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading section…
          </div>
        )}

        {notFound && !loading && (
          <p className="py-8 text-sm text-muted-foreground">
            No section with CRN {crn} was found in this term.
          </p>
        )}

        {section && !loading && (
          <>
            <HeaderFacts section={section} />
            <div className="space-y-1">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Meetings
              </h4>
              <MeetingsTable
                meetings={section.meetingsFaculty
                  .map((mf) => mf.meetingTime)
                  .filter((mt): mt is MeetingTime => mt != null)}
              />
            </div>
            <SectionDetails section={section} onSelectCrn={onSelectCrn} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
