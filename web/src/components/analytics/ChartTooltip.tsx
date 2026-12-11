"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Tooltip } from "recharts";
import { cn } from "@/lib/utils";
import { tooltipRows, tooltipTotal, type TooltipPayloadItem } from "./tooltipRows";

interface ChartTooltipProps {
  labelFormatter: (label: string) => string;
  valueFormatter?: (value: number) => string;
  sortByValue?: boolean;
  hideZero?: boolean;
  showTotal?: boolean;
}

interface TooltipContentProps extends ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
  coordinate?: { x: number; y: number };
}

function ChartTooltipContent({
  active,
  payload,
  label,
  coordinate,
  labelFormatter,
  valueFormatter,
  sortByValue,
  hideZero,
  showTotal,
}: TooltipContentProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const header = labelFormatter(String(label ?? ""));
  const formatValue = (value: number | string | undefined) =>
    valueFormatter ? valueFormatter(Number(value)) : String(value);
  const rows = tooltipRows(payload ?? [], { sortByValue, hideZero }).map((row) => ({
    name: String(row.name ?? ""),
    value: formatValue(row.value),
    color: row.color,
  }));
  const total = showTotal ? formatValue(tooltipTotal(payload ?? [])) : null;
  const isVisible = active && (rows.length > 0 || total !== null);
  const summary = [header, ...rows.map(({ name, value }) => `${name} ${value}`),
    ...(total === null ? [] : [`Total ${total}`])].join(". ");
  const x = coordinate?.x;
  const y = coordinate?.y;

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const chart = panel?.closest<HTMLElement>(".recharts-wrapper");
    if (!panel || !chart || x == null || y == null) {
      setAnnouncement("");
      return;
    }

    // F-01: Keep the live region mounted and announce values during keyboard exploration.
    setAnnouncement(chart.contains(document.activeElement) ? summary : "");

    // F-06: Recharts positions within the plot. The card must also fit the visible viewport.
    const place = () => {
      const chartBounds = chart.getBoundingClientRect();
      const offscreen = chartBounds.bottom <= 0 || chartBounds.top >= innerHeight;
      panel.style.visibility = offscreen ? "hidden" : "";
      if (offscreen) return;

      const panelWidth = panel.offsetWidth;
      const panelHeight = panel.offsetHeight;
      const viewportWidth = document.body.clientWidth;
      const gutter = 4;
      const anchorX = chartBounds.left + x;
      const preferredLeft = anchorX + panelWidth <= viewportWidth - gutter
        ? anchorX : anchorX - panelWidth;
      const left = Math.max(gutter, Math.min(preferredLeft, viewportWidth - panelWidth - gutter));
      // Keep the card off the pointer's row (below it, else above it): it takes
      // pointer events so it can be hovered (F-05), and a card under the pointer
      // would swallow the mouse moves that scrub the chart from term to term.
      // Moving down (or up) onto it stays on the same term. Only when it fits on
      // neither side — a tall card on a short screen — does it overlap.
      const gap = 14;
      const pointerY = chartBounds.top + y;
      const below = pointerY + gap;
      const above = pointerY - gap - panelHeight;
      const top = below + panelHeight <= innerHeight - gutter ? below
        : above >= gutter ? above
        : Math.max(gutter, Math.min(pointerY - 8, innerHeight - panelHeight - gutter));
      panel.style.left = `${left - chartBounds.left}px`;
      panel.style.top = `${top - chartBounds.top}px`;
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(panel);
    observer.observe(chart);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [isVisible, summary, x, y]);

  const dense = rows.length > 8;
  return (
    <>
      {typeof document !== "undefined" && createPortal(
        <div className="sr-only" role="status" aria-atomic="true">{announcement}</div>,
        document.body,
      )}
      {isVisible && (
        <div
          ref={panelRef}
          className={cn(
            "pointer-events-auto absolute max-h-[calc(100dvh-8px)] max-w-[calc(100dvw-max(1rem,20px))] overflow-auto rounded-md border bg-popover p-2 text-xs text-popover-foreground shadow-md",
            dense ? "w-[52rem]" : "w-max",
          )}
          // F-05: Pointer movement over the card must not advance the chart's active point.
          onMouseMove={(event) => event.stopPropagation()}
        >
          <div className="mb-1 font-medium">{header}</div>
          {/* Many series: two columns even on a phone (so every row fits on
              screen, F-06), three from md. On a phone a row's name and value
              wrap as one line of text; from sm the value is right-aligned. Every
              row keeps its colour square. */}
          <ul className={cn("space-y-0.5", dense && "grid grid-cols-2 gap-x-2 space-y-0 sm:gap-x-4 md:grid-cols-3")}>
            {rows.map(({ name, value, color }) => (
              <li key={name} className="flex min-w-0 items-baseline gap-1 sm:gap-2">
                <span
                  aria-hidden="true"
                  className="inline-block size-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: color }}
                />
                <span className={cn("min-w-0 flex-1", dense ? "wrap-anywhere sm:flex sm:gap-2" : "flex gap-1 sm:gap-2")}>
                  <span className="min-w-0 wrap-anywhere text-muted-foreground">{name}</span>
                  {dense && " "}
                  <span className={cn("whitespace-nowrap font-medium tabular-nums", dense ? "sm:ml-auto sm:shrink-0" : "ml-auto shrink-0")}>{value}</span>
                </span>
              </li>
            ))}
            {total !== null && (
              <li className="col-span-full mt-1 flex items-center gap-2 border-t pt-1 font-medium">
                <span>Total</span>
                <span className="ml-auto tabular-nums">{total}</span>
              </li>
            )}
          </ul>
        </div>
      )}
    </>
  );
}

export function ChartTooltip(props: ChartTooltipProps) {
  return (
    <Tooltip
      isAnimationActive={false}
      wrapperStyle={{ transform: "none", zIndex: 45 }}
      content={<ChartTooltipContent {...props} />}
    />
  );
}
