"use client";

import * as React from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";
import { pivotByTerm, toPercent, type FacetTrendPoint } from "./pivot";
import { ChartLegend } from "./ChartLegend";
import { ChartTooltip } from "./ChartTooltip";
import { ChartDataTable } from "./ChartDataTable";
import { DELIVERY_PALETTE } from "./palette";

const CHART_TITLE = "Delivery-mode shift";
const PALETTE = DELIVERY_PALETTE;
const formatPercent = (value: number) => `${value.toFixed(1)}%`;

export function DeliveryModeShift({
  points,
  termLabel,
  rankPoints,
}: {
  points: FacetTrendPoint[];
  termLabel: (code: string) => string;
  /** Full (unfiltered) series used to order the bands, so a range change can't reorder them. */
  rankPoints?: FacetTrendPoint[];
}) {
  // Reuse the section-count pivot, then normalize to %. pivotByTerm sums
  // `enrollment`; for delivery mode we want section share, so remap first.
  const toSections = (ps: FacetTrendPoint[]) =>
    ps.map((p) => ({ ...p, enrollment: p.sections }));
  const sectionPoints = React.useMemo(() => toSections(points), [points]);
  const rankSections = React.useMemo(
    () => toSections(rankPoints ?? points),
    [rankPoints, points]
  );
  const { rows, keys } = React.useMemo(
    () => pivotByTerm(sectionPoints, rankSections),
    [sectionPoints, rankSections]
  );
  const data = React.useMemo(() => toPercent(rows, keys), [rows, keys]);
  if (data.length === 0) {
    return <p role="status" className="text-sm text-muted-foreground">No data.</p>;
  }
  return (
    <div>
      <ResponsiveContainer width="100%" height={320}>
        <AreaChart title={CHART_TITLE} desc="Use Left and Right Arrow to explore terms, or open the data table below."
          data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
          {/* F-03: Axis labels inherit the theme's readable text color. */}
          <XAxis dataKey="term" tickFormatter={termLabel} fontSize={12} tick={{ fill: "hsl(var(--muted-foreground))" }} />
          <YAxis fontSize={12} tick={{ fill: "hsl(var(--muted-foreground))" }} unit="%" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} />
          <ChartTooltip labelFormatter={termLabel} valueFormatter={formatPercent} sortByValue hideZero />
          {keys.map((k, i) => (
            <Area
              key={k}
              type="monotone"
              dataKey={k}
              name={k}
              stackId="1"
              // Opaque fills keep every band 3:1 against the card (WCAG 1.4.11);
              // neighbours can't all contrast with each other, so a line in the
              // card colour separates them.
              stroke="hsl(var(--card))"
              strokeWidth={1.5}
              fill={PALETTE[i % PALETTE.length]}
              fillOpacity={1}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
      <ChartLegend keys={keys} palette={PALETTE} />
      <ChartDataTable caption={CHART_TITLE} columns={keys} formatValue={formatPercent}
        rows={data.map((row) => ({
          id: String(row.term),
          term: termLabel(String(row.term)),
          values: keys.map((key) => Number(row[key])),
        }))} />
    </div>
  );
}
