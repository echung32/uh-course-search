import { decodeBannerText } from "@/lib/bannerText";
import { Fragment, type ReactNode } from "react";
import { CalendarDays } from "lucide-react";
import { TableCell } from "@/components/ui/table";
import {
  formatDateRange,
  formatDays,
  formatMeetingLocation,
  formatTimeRange,
  isOnlineMeeting,
  orderMeetings,
  shouldShowMeetingDates,
} from "@/lib/meetingTime";
import type { DateRange, MeetingTime } from "@/lib/sis/types";

/** The Schedule group's sub-columns, in order; each gets its own header cell. */
export const SCHEDULE_HEADERS = ["Days", "Time", "Room", "Dates"] as const;

/** How many table columns the Schedule group spans (Days | Time | Room | Dates). */
export const SCHEDULE_COLUMNS = SCHEDULE_HEADERS.length;

/**
 * The results table's Schedule group: Days | Time | Room | Dates as four real
 * table columns under one spanning "Schedule" header, so every row's times,
 * rooms, and dates line up down the page. Each column renders one fixed-height,
 * no-wrap line per meeting, so a meeting's parts also share a baseline across
 * the four columns (the old Days/Times + Location columns drifted apart as soon
 * as a room wrapped). Dates appear only when they differ from the term's usual
 * range. Meetings with no set time go last.
 *
 * With more than one meeting, each line carries a visually hidden "Meeting N:"
 * so a screen reader moving down one column can still tell which meeting a
 * time or room belongs to (WCAG 1.3.1).
 */
export function ScheduleCells({
  meetings,
  usualDateRange,
}: {
  meetings: MeetingTime[];
  usualDateRange: DateRange | null | undefined;
}) {
  const ordered = orderMeetings(meetings);
  const lines = ordered.map((mt) => {
    const time = formatTimeRange(mt.beginTime, mt.endTime);
    const location = decodeBannerText(formatMeetingLocation(mt));
    return {
      days: time === null ? "" : formatDays(mt),
      // No set time: an online meeting is asynchronous (—); anything else is
      // "to be announced".
      time: time ?? (isOnlineMeeting(mt) ? "—" : "TBA"),
      timeMuted: time === null,
      room: location,
      roomMuted: location === "—",
      dates:
        shouldShowMeetingDates(mt, usualDateRange) && mt.startDate && mt.endDate
          ? formatDateRange(mt.startDate, mt.endDate)
          : null,
    };
  });

  if (lines.length === 0) {
    return (
      <>
        <ScheduleColumn testId="days" parts={[]} />
        <ScheduleColumn testId="time" parts={[<span className="text-muted-foreground">TBA</span>]} />
        <ScheduleColumn testId="room" parts={[]} />
        <ScheduleColumn testId="dates" parts={[]} />
      </>
    );
  }

  const numbered = lines.length > 1;
  return (
    <>
      <ScheduleColumn
        numbered={numbered}
        testId="days"
        className="font-semibold"
        parts={lines.map((l) => l.days)}
      />
      <ScheduleColumn
        numbered={numbered}
        testId="time"
        parts={lines.map((l) =>
          l.timeMuted ? <span className="text-muted-foreground">{l.time}</span> : l.time
        )}
      />
      <ScheduleColumn
        numbered={numbered}
        testId="room"
        parts={lines.map((l) =>
          l.roomMuted ? <span className="text-muted-foreground">{l.room}</span> : l.room
        )}
      />
      <ScheduleColumn
        numbered={numbered}
        testId="dates"
        className="text-xs text-muted-foreground"
        parts={lines.map((l) =>
          l.dates ? (
            <span className="inline-flex items-center gap-1">
              <CalendarDays aria-hidden="true" className="h-3 w-3" />
              {l.dates}
            </span>
          ) : (
            ""
          )
        )}
      />
    </>
  );
}

/** One Schedule sub-column: a stack of equal-height (h-5), no-wrap lines. */
function ScheduleColumn({
  testId,
  parts,
  numbered = false,
  className = "",
}: {
  testId: string;
  parts: ReactNode[];
  numbered?: boolean;
  className?: string;
}) {
  return (
    <TableCell data-testid={`schedule-${testId}`} className="px-2 text-sm tabular-nums">
      <div className={`flex flex-col gap-0.5 ${className}`}>
        {parts.map((part, i) => (
          <Fragment key={i}>
            {/* sr-only is absolutely positioned, so it adds no line or gap. */}
            {/* A blank slot (e.g. no set days) gets no number: "Meeting 3:" alone says nothing. */}
            {numbered && part !== "" && <span className="sr-only">{`Meeting ${i + 1}: `}</span>}
            <div data-testid="meeting-part" className="flex h-5 items-center whitespace-nowrap">
              {part}
            </div>
          </Fragment>
        ))}
      </div>
    </TableCell>
  );
}
