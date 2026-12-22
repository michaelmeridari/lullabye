// How well something sees in a given direction: all of its range in front, half out of the corner of its eye, and
// next to nothing behind. Give it the way it faces and the way to you; it gives back the share of its range (0..1).
export const VIEW = { front: 1.05, side: [1.4, 1.92], sideShare: 0.5, back: 2.44, backShare: 0.18 };   // radians off the way it faces
export function view(face, dx, dz) {
  let a = Math.atan2(dx, dz) - face; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  const V = VIEW, ramp = (x, a0, b0, y0, y1) => y0 + (y1 - y0) * (x - a0) / (b0 - a0);
  if (a <= V.front) return 1;
  if (a < V.side[0]) return ramp(a, V.front, V.side[0], 1, V.sideShare);
  if (a <= V.side[1]) return V.sideShare;
  if (a < V.back) return ramp(a, V.side[1], V.back, V.sideShare, V.backShare);
  return V.backShare;
}
