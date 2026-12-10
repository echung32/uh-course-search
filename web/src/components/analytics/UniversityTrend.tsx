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
              // Light mode keeps soft fills: under WCAG 1.4.11 the bands aren't
              // "required for understanding" because the data table below the
              // chart gives every value, and each band's edge is its own colour
              // at full strength. Dark mode draws them opaque with separators
              // (globals.css, .stacked-band). The stroke is also the tooltip's
              // colour square, so it must stay the series colour.
              className="stacked-band"
              stroke={PALETTE[i % PALETTE.length]}
              fill={PALETTE[i % PALETTE.length]}
              fillOpacity={0.6}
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
