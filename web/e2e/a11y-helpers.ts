// Accessibility measurement helpers for e2e specs: WCAG contrast from computed
// colours (any CSS colour syntax — Tailwind v4 computes to oklch()), composited
// over the real background, plus a focus-indicator probe.
import type { Locator, Page } from "@playwright/test";

export const THEMES = ["light", "dark"] as const;

// Runs in the page. Kept as one source string so bundler helpers (e.g. tsx's
// __name) never leak into the serialized function.
const LIB = String.raw`
(() => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgba = (c) => {
    if (!c || c === "none" || c.startsWith("url(")) return [0, 0, 0, 0];
    cx.clearRect(0, 0, 1, 1);
    cx.fillStyle = "#000";
    cx.fillStyle = c;
    cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const lum = (c) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  // Composite every translucent ancestor background over the page background.
  const background = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) break;
    }
    let acc = rgba(getComputedStyle(document.documentElement).backgroundColor);
    if (acc[3] === 0) acc = [255, 255, 255, 1];
    for (const l of layers.reverse()) acc = over(l, acc);
    return acc;
  };
  const opacity = (el) => {
    let o = 1;
    for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return o;
  };
  return { rgba, over, ratio, background, opacity };
})()`;

/** WCAG contrast ratio of two CSS colours (opaque; alpha is composited over white). */
export async function contrastRatio(page: Page, a: string, b: string): Promise<number> {
  return page.evaluate(
    ([lib, a, b]) => {
      const L = (0, eval)(lib);
      const white = [255, 255, 255, 1];
      return L.ratio(L.over(L.rgba(a), white), L.over(L.rgba(b), white));
    },
    [LIB, a, b] as const,
  );
}

/** Contrast of an element's own text (CSS `color`, or `fill` for SVG text) against its effective background. */
export async function textContrast(target: Locator): Promise<number> {
  return target.evaluate((el, lib) => {
    const L = (0, eval)(lib);
    const cs = getComputedStyle(el);
    const bg = L.background(el);
    const fg = L.rgba(el instanceof SVGElement ? cs.fill : cs.color);
    fg[3] *= L.opacity(el);
    return L.ratio(L.over(fg, bg), bg);
  }, LIB);
}

/** Contrast of a boundary colour (border by default) against the element's surroundings. */
export async function boundaryContrast(
  target: Locator,
  prop: "borderTopColor" | "outlineColor" = "borderTopColor",
): Promise<number> {
  return target.evaluate(
    (el, [lib, prop]) => {
      const L = (0, eval)(lib);
      const bg = L.background(el.parentElement ?? el);
      const c = L.rgba((getComputedStyle(el) as unknown as Record<string, string>)[prop]);
      return L.ratio(L.over(c, bg), bg);
    },
    [LIB, prop] as const,
  );
}

/**
 * Focus `target` the keyboard way (so :focus-visible applies) and report whether a
 * focus indicator is drawn — an outline with width, or a non-transparent box-shadow
 * ring — and that indicator's contrast against the surroundings.
 */
export async function focusIndicator(target: Locator): Promise<{ visible: boolean; contrast: number }> {
  await target.evaluate((el) => (el as HTMLElement).blur());
  // Keyboard modality: press a harmless key first so focus() matches :focus-visible.
  await target.page().keyboard.press("Shift");
  await target.focus();
  await target.page().waitForTimeout(250); // let any focus transition finish
  return target.evaluate((el, lib) => {
    const L = (0, eval)(lib);
    const cs = getComputedStyle(el);
    const bg = L.background(el.parentElement ?? el);
    const colours: number[][] = [];
    if (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) colours.push(L.rgba(cs.outlineColor));
    if (cs.boxShadow && cs.boxShadow !== "none") {
      for (const part of cs.boxShadow.split(/,(?![^(]*\))/)) {
        const colour = part.match(/(rgba?\([^)]*\)|oklch\([^)]*\)|#[0-9a-f]+)/i)?.[1];
        const lengths = [...part.matchAll(/(-?\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
        const spread = lengths[3] ?? 0;
        const blur = lengths[2] ?? 0;
        if (colour && (spread > 0 || blur > 0)) {
          const c = L.rgba(colour);
          if (c[3] > 0) colours.push(c);
        }
      }
    }
    if (colours.length === 0) return { visible: false, contrast: 1 };
    const best = Math.max(...colours.map((c) => L.ratio(L.over(c, bg), bg)));
    return { visible: true, contrast: best };
  }, LIB);
}
