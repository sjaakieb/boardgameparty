// Exact My City Roll & Write dice, as specified by the user.
// 2x2 grid: 1=top-left, 2=top-right, 3=bottom-left, 4=bottom-right.
// All half-circles on the right edge (where applicable).
// Die 2 rotates 180° to join (1<->4, 2<->3) so semicircles face each other.

export type BlueFace = { cells: number[] } | { compass: true };
export type BuildingType = 'solid' | 'hatched' | 'crossed';

export const BLUE1: BlueFace[] = [
  { cells: [] }, // s1: empty + half-circle right
  { cells: [2] }, // s2
  { compass: true }, // s3: compass, no half-circle
  { cells: [1, 2] }, // s4
  { cells: [2, 4] }, // s5
  { cells: [2, 4] }, // s6 (duplicate)
];

export const BLUE2: { cells: number[] }[] = [
  { cells: [2, 4] }, // s1
  { cells: [4] }, // s2
  { cells: [2, 4] }, // s3
  { cells: [4] }, // s4
  { cells: [1, 3, 4] }, // s5
  { cells: [3, 4] }, // s6
];

// White die: "mixed solid, striped and crossed" — assumed 2 faces each.
export const WHITE: BuildingType[] = [
  'solid',
  'solid',
  'hatched',
  'hatched',
  'crossed',
  'crossed',
];

export const SHAPE_NAMES: Record<string, { name: string; de: string }> = {
  one: { name: 'One', de: 'Einer' },
  two: { name: 'Two', de: 'Zweier' },
  three: { name: 'Row of three', de: 'Dreier-Reihe' },
  four: { name: 'Row of four', de: 'Vierer-Reihe' },
  twoL: { name: 'Two-L', de: 'Zweier-L' },
  threeL: { name: 'Three-L', de: 'Dreier-L' },
  fourL: { name: 'Four-L', de: 'Vierer-L' },
  square: { name: 'Square', de: 'Quadrat' },
  u: { name: 'U building', de: 'U-Gebäude' },
};

export const TYPE_INFO: Record<BuildingType, { name: string; symbol: string }> = {
  solid: { name: 'Residential', symbol: '🏠 solid' },
  hatched: { name: 'Commercial', symbol: '🏠 hatched' },
  crossed: { name: 'Public', symbol: '🏠 crossed' },
};

export const EPISODE_RULES: Record<number, string> = {
  1: 'Games 1–3: compass counts as blank → just build die 2 alone. No churches yet.',
  2: 'Games 1–3: compass counts as blank → just build die 2 alone. No churches yet.',
  3: 'Games 1–3: compass counts as blank → just build die 2 alone. No churches yet.',
  4: 'Game 4+: compass = build the next CHURCH (ignore other dice). Passing a church costs 2 skip circles.',
  5: 'Game 4+: compass = build the next CHURCH (ignore other dice). 2 fountains on sheet.',
  6: 'Game 4+: compass = build the next CHURCH. Printed church counts as your first building. No passing!',
  7: 'Chapter 3: start at the sawmill. No-pass bonus: 1 money bag if you never pass. Compass = blank (die 2 alone).',
  8: 'Chapter 3: forest fields can now be built over. Compass = blank (die 2 alone).',
  9: 'Game 9: compass has NO effect – build die 2 alone as usual (easier!). 5 gold fields.',
  10: 'Game 10: bandits must be surrounded. Compass = blank (die 2 alone).',
  11: 'Game 11+: compass = build a FORTRESS anywhere (must build, no adjacency needed).',
  12: 'Game 12 finale: compass = FORTRESS. Complete groups now 6 pts. Unsurrounded bandits = –6!',
};

export const CHURCH_EPS = new Set([4, 5, 6]);
export const FORT_EPS = new Set([11, 12]);

export const ROT180: Record<number, number> = { 1: 4, 4: 1, 2: 3, 3: 2 };
const POS: Record<number, [number, number]> = {
  1: [0, 0],
  2: [1, 0],
  3: [0, 1],
  4: [1, 1],
};

export function joinCells(cells1: number[], cells2rot: number[]): [number, number][] {
  const out = new Set<string>();
  for (const c of cells1) {
    const [x, y] = POS[c];
    out.add(x + ',' + y);
  }
  for (const c of cells2rot) {
    const [x, y] = POS[c];
    out.add(x + 2 + ',' + y);
  }
  if (out.size === 0) return [];
  const pts = [...out].map((s) => s.split(',').map(Number) as [number, number]);
  const minx = Math.min(...pts.map((p) => p[0]));
  const miny = Math.min(...pts.map((p) => p[1]));
  return pts.map(([x, y]) => [x - minx, y - miny] as [number, number]);
}

function canonical(cells: [number, number][]): string {
  const variants = new Set<string>();
  for (const [sx, sy] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    for (const swap of [false, true]) {
      const t = cells.map(([x, y]) => {
        if (swap) [x, y] = [y, x];
        return [sx * x, sy * y] as [number, number];
      });
      const minx = Math.min(...t.map((p) => p[0]));
      const miny = Math.min(...t.map((p) => p[1]));
      variants.add(
        JSON.stringify(
          t.map(([x, y]) => [x - minx, y - miny]).sort(),
        ),
      );
    }
  }
  return [...variants].sort()[0];
}

const REFS: Record<string, string> = {
  one: canonical([[0, 0]]),
  two: canonical([
    [0, 0],
    [1, 0],
  ]),
  three: canonical([
    [0, 0],
    [1, 0],
    [2, 0],
  ]),
  four: canonical([
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ]),
  twoL: canonical([
    [0, 0],
    [0, 1],
    [1, 0],
  ]),
  threeL: canonical([
    [0, 0],
    [0, 1],
    [1, 0],
    [2, 0],
  ]),
  fourL: canonical([
    [0, 0],
    [0, 1],
    [1, 0],
    [2, 0],
    [3, 0],
  ]),
  square: canonical([
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]),
  u: canonical([
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [2, 1],
  ]),
};

export function classifyShape(cells: [number, number][]): string {
  const key = canonical(cells);
  for (const [id, ref] of Object.entries(REFS)) if (ref === key) return id;
  return 'twoL';
}

export const ODDS_ROWS: [string, number, number][] = [
  ['One (Einer)', 1, 4],
  ['Two (Zweier)', 2, 8],
  ['Row of three', 3, 3],
  ['Row of four', 4, 1],
  ['Two-L', 3, 8],
  ['Three-L', 4, 5],
  ['Four-L', 5, 1],
  ['Square (Quadrat)', 4, 4],
  ['U building', 5, 2],
];
