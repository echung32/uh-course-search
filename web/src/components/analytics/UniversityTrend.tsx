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
import { ChartLegend } from "./ChartLegend";
import { ChartTooltip } from "./ChartTooltip";
import { ChartDataTable } from "./ChartDataTable";
import { pivotByTerm, topNByTotal, type FacetTrendPoint } from "./pivot";
import { TREND_PALETTE } from "./palette";

export type { FacetTrendPoint };

const CHART_TITLE = "University enrollment trend";

const PALETTE = TREND_PALETTE;
// Cap the stacked series so a high-cardinality facet (52 colleges, 23 campuses)
// stays legible: keep the biggest N, fold the rest into "Other".
const MAX_SERIES = PALETTE.length - 1;

export function UniversityTrend({
  points,
  termLabel,
  rankPoints,
}: {
  points: FacetTrendPoint[];
  termLabel: (code: string) => string;
  /** Full (unfiltered) series used to order the bands, so a range change can't reorder them. */
  rankPoints?: FacetTrendPoint[];
}) {
  const { rows, keys } = React.useMemo(
    () => {
      // Fold the full series too, so "Other" ranks consistently with the bands.
      const rank = topNByTotal(rankPoints ?? points, MAX_SERIES);
      return pivotByTerm(topNByTotal(points, MAX_SERIES, rankPoints ?? points), rank);
    },
    [points, rankPoints]
  );
  if (rows.length === 0) {
    return <p role="status" className="text-sm text-muted-foreground">No data.</p>;
  }
  return (
    <div>
      <ResponsiveContainer width="100%" height={320}>
        <AreaChart title={CHART_TITLE} desc="Use Left and Right Arrow to explore terms, or open the data table below."
          data={rows} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
          {/* F-03: Axis labels inherit the theme's readable text color. */}
          <XAxis dataKey="term" tickFormatter={termLabel} fontSize={12} tick={{ fill: "hsl(var(--muted-foreground))" }} />
          <YAxis fontSize={12} tick={{ fill: "hsl(var(--muted-foreground))" }} allowDecimals={false} />
          <ChartTooltip labelFormatter={termLabel} sortByValue hideZero showTotal />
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
      <ChartDataTable caption={CHART_TITLE} columns={keys}
        rows={rows.map((row) => ({
          id: String(row.term),
          term: termLabel(String(row.term)),
          values: keys.map((key) => Number(row[key])),
        }))} />
    </div>
  );
}
