// Series colours for the stacked trend charts. Every colour must keep at least
// 3:1 against the chart background in both themes (WCAG 1.4.11) — pinned by
// e2e/a11y-analytics.spec.ts.
export const TREND_PALETTE = [
  "#2563eb", "#16a34a", "#dc2626", "#d97706", "#7c3aed",
  "#0891b2", "#db2777", "#65a30d", "#9333ea", "#0d9488",
  "#a16207", "#0284c7", "#e11d48", "#4f46e5", "#4d7c0f",
] as const;

export const DELIVERY_PALETTE = ["#2563eb", "#16a34a", "#d97706", "#7c3aed", "#dc2626", "#0891b2"] as const;
