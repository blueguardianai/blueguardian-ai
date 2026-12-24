// Where in a photo is the litter? The AI reads the photo again, one piece at a time. The pieces overlap, so every
// spot is seen by up to four of them, and what counts for the spot is the average of what they say.

// w, h: the photo's size. The short side has `steps` spots, and a piece covers 2 × 2 of them.
// Returns the grid and the pieces: { x, y, w, h } in photo pixels, with their first spot { c, r }, in a zigzag:
// the frame that shows where the AI looks glides over the photo instead of jumping back at the end of a row.
export function pieces(w, h, steps = 5) {
  const cell = Math.min(w, h) / steps, cols = Math.min(16, Math.round(w / cell)), rows = Math.min(16, Math.round(h / cell)); // panoramas: bigger spots
  const cw = w / cols, ch = h / rows, list = [];
  for (let r = 0; r < rows - 1; r++) for (let i = 0; i < cols - 1; i++) {
    const c = r % 2 ? cols - 2 - i : i;
    list.push({ c, r, x: c * cw, y: r * ch, w: 2 * cw, h: 2 * ch });
  }
  return { cols, rows, list };
}

// answers: the probabilities of the pieces read so far, in the order of `list`.
// Returns the averaged probabilities of every spot, row by row; null where no piece has looked yet.
export function spots({ cols, rows, list }, answers) {
  const sum = Array.from({ length: cols * rows }, () => null), seen = sum.map(() => 0);
  answers.forEach((probs, i) => {
    const { c, r } = list[i];
    for (const at of [r * cols + c, r * cols + c + 1, (r + 1) * cols + c, (r + 1) * cols + c + 1]) {
      sum[at] = probs.map((p, k) => p + (sum[at]?.[k] ?? 0));
      seen[at]++;
    }
  });
  return sum.map((s, at) => s && s.map(p => p / seen[at]));
}
