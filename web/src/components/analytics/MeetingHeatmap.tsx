"use client";

import * as React from "react";

export interface MeetingHeatCell {
  dayOfWeek: number; // 0=Mon .. 6=Sun
  startHour: number; // 0..23
  meetings: number;
}

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function hourLabel(h: number): string {
  const period = h < 12 ? "a" : "p";
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve}${period}`;
}

/**
 * Day-of-week × start-hour grid of class-meeting density. Each cell shows its count and uses a
 * blue shade relative to the term's busiest slot.
 * Rows are Mon–Fri always, plus weekend rows only when they carry data. The hour
 * span is derived from the data so a term with no 7am classes doesn't show an
 * empty 7am column.
 */
export function MeetingHeatmap({ cells }: { cells: MeetingHeatCell[] }) {
  const { lookup, max, hours, days } = React.useMemo(() => {
    const lookup = new Map<string, number>();
    let max = 0;
    let minHour = 23;
    let maxHour = 0;
    const daysWithData = new Set<number>();
    for (const c of cells) {
      lookup.set(`${c.dayOfWeek}:${c.startHour}`, c.meetings);
      if (c.meetings > max) max = c.meetings;
      if (c.startHour < minHour) minHour = c.startHour;
      if (c.startHour > maxHour) maxHour = c.startHour;
      if (c.meetings > 0) daysWithData.add(c.dayOfWeek);
    }
    // Sensible default window when there's no data at all.
    if (minHour > maxHour) {
      minHour = 8;
      maxHour = 17;
    }
    const hours: number[] = [];
    for (let h = minHour; h <= maxHour; h++) hours.push(h);
    // Mon–Fri always; weekend rows only if they have meetings.
    const days = [0, 1, 2, 3, 4].concat(
      [5, 6].filter((d) => daysWithData.has(d))
    );
    return { lookup, max, hours, days };
  }, [cells]);

  if (cells.length === 0) {
    return <p role="status" className="text-sm text-muted-foreground">No meeting data for this term.</p>;
  }

  const shades = [
    "bg-blue-100 text-slate-950",
    "bg-blue-300 text-slate-950",
    "bg-blue-600 text-white",
    "bg-blue-800 text-white",
  ];

  return (
    <div>
      <div role="region" aria-label="Meeting counts by day and start hour" tabIndex={0}
        className="overflow-x-auto rounded-sm focus-visible:outline-2 focus-visible:outline-ring">
        <table className="w-full border-separate border-spacing-0.5 text-center text-xs tabular-nums">
          <caption className="sr-only">Class meetings by day of week and start hour</caption>
          <thead>
            <tr>
              <th scope="col" className="text-left">Day</th>
              {hours.map((h) => <th scope="col" key={h} className="min-w-8 py-1">{hourLabel(h)}</th>)}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day}>
                <th scope="row" className="sticky left-0 bg-card pr-1 text-left">{DAY_LABELS[day]}</th>
                {hours.map((h) => {
                  const count = lookup.get(`${day}:${h}`) ?? 0;
                  // F-04: Use foreground on muted for zero-count cells.
                  const shade = count ? shades[Math.ceil(count / max * shades.length) - 1] : "bg-muted text-foreground";
                  return <td key={h} className={`rounded-sm px-1 py-2 ${shade}`}>{count}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Busiest slot: {max} {max === 1 ? "class" : "classes"}</p>
    </div>
  );
}
