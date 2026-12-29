/** Small polygon helpers for turning a building outline into one map pin. */

type Point = [lng: number, lat: number];
export type Ring = Point[];

/** Even-odd test across all rings, so a hole (courtyard) counts as outside. */
export function isInside([x, y]: Point, rings: Ring[]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** Signed area and area centroid. Coordinates are taken relative to the first
 *  vertex: a building is ~1e-4 degrees wide, so raw products lose precision. */
function centroid(ring: Ring): { area: number; point: Point } {
  const [ox, oy] = ring[0];
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0] - ox, yi = ring[i][1] - oy;
    const xj = ring[j][0] - ox, yj = ring[j][1] - oy;
    const cross = xj * yi - xi * yj;
    area += cross / 2;
    cx += (xi + xj) * cross;
    cy += (yi + yj) * cross;
  }
  return { area, point: [ox + cx / (6 * area), oy + cy / (6 * area)] };
}

/**
 * A point inside the outline: the centroid of its largest ring or, when that
 * lands outside (L/U shapes, courtyards), the middle of the widest stretch of
 * building on the horizontal line through the centroid.
 */
export function interiorPoint(rings: Ring[]): Point {
  const largest = rings
    .map(centroid)
    .reduce((a, b) => (Math.abs(b.area) > Math.abs(a.area) ? b : a));
  if (isInside(largest.point, rings)) return largest.point;

  const y = largest.point[1];
  const crossings = rings
    .flatMap((ring) =>
      ring.flatMap(([xi, yi], i) => {
        const [xj, yj] = ring[(i + ring.length - 1) % ring.length];
        return yi > y !== yj > y ? [((xj - xi) * (y - yi)) / (yj - yi) + xi] : [];
      })
    )
    .sort((a, b) => a - b);
  let best: [number, number] = [crossings[0], crossings[1]];
  for (let i = 2; i + 1 < crossings.length; i += 2) {
    if (crossings[i + 1] - crossings[i] > best[1] - best[0]) best = [crossings[i], crossings[i + 1]];
  }
  return [(best[0] + best[1]) / 2, y];
}
