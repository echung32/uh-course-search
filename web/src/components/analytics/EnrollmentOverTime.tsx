"use client";

import * as React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { ChartTooltip } from "./ChartTooltip";
import { ChartDataTable } from "./ChartDataTable";

const CHART_TITLE = "Course enrollment over time";

export interface CourseTrendPoint {
  term: string;
  campus: string;
  enrollment: number;
  capacity: number;
  waitlist: number;
  sections: number;
}

/** Sums the per-campus rows into one point per term. */
function aggregateByTerm(points: CourseTrendPoint[]): Array<{
  term: string;
  enrollment: number;
  capacity: number;
}> {
  // Waitlist is deliberately not plotted: summed per-section waitlists
  // double-count students who join several sections' lists.
  const byTerm = new Map<string, { term: string; enrollment: number; capacity: number }>();
  for (const p of points) {
    const cur = byTerm.get(p.term) ?? { term: p.term, enrollment: 0, capacity: 0 };
    cur.enrollment += p.enrollment;
    cur.capacity += p.capacity;
    byTerm.set(p.term, cur);
  }
  return [...byTerm.values()].sort((a, b) => a.term.localeCompare(b.term));
}

export function EnrollmentOverTime({
  points,
  termLabel,
}: {
  points: CourseTrendPoint[];
  termLabel: (code: string) => string;
}) {
  const data = React.useMemo(() => aggregateByTerm(points), [points]);
  if (data.length === 0) {
    return <p role="status" className="text-sm text-muted-foreground">No data for this course.</p>;
  }
  return (
    <div>
      <ResponsiveContainer width="100%" height={320}>
        <LineChart title={CHART_TITLE} desc="Use Left and Right Arrow to explore terms, or open the data table below."
          data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
          {/* F-03: Axis labels inherit the theme's readable text color. */}
          <XAxis dataKey="term" tickFormatter={termLabel} fontSize={12} tick={{ fill: "hsl(var(--muted-foreground))" }} />
          <YAxis fontSize={12} tick={{ fill: "hsl(var(--muted-foreground))" }} allowDecimals={false} />
          <ChartTooltip labelFormatter={termLabel} />
          {/* F-02, F-03: Preserve series styles in the legend and use theme text for labels. */}
          <Legend iconType="plainline" labelStyle={{ color: "hsl(var(--foreground))" }} />
          <Line type="monotone" dataKey="enrollment" name="Enrolled" stroke="#2563eb" strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="capacity" name="Capacity" stroke="#16a34a" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <ChartDataTable caption={CHART_TITLE} columns={["Enrolled", "Capacity"]}
        rows={data.map(({ term, enrollment, capacity }) => ({
          id: term,
          term: termLabel(term),
          values: [enrollment, capacity],
        }))} />
    </div>
  );
}
