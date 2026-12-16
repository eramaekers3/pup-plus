// What's on the Today page, in its default order, and the quick buttons. Each person arranges their own
// (Settings → Customize); it's saved with their theme.
export const HOME_PARTS = [
  { id: 'since', title: 'Last potty' },
  { id: 'streaks', title: 'Streaks' },
  { id: 'buttons', title: 'Quick buttons' },
  { id: 'meals', title: 'Meals' },
  { id: 'feed', title: 'Day log' },
];
// `row` is which row of buttons it sits in. A row's buttons always fill its width.
export const BUTTONS = [
  { id: 'pee', title: 'Pee', row: 0 },
  { id: 'poop', title: 'Poop', row: 0 },
  { id: 'both', title: 'Both', row: 0 },
  { id: 'meal', title: 'Meal', row: 1 },
  { id: 'walk', title: 'Walk', row: 1 },
  { id: 'sleep', title: 'Sleep', row: 1 },
  { id: 'crate', title: 'Crate', row: 2 },
  { id: 'water', title: 'Water', row: 2 },
  { id: 'photo', title: 'Photo', row: 2 },
  { id: 'bad', title: 'Bad', row: 2 },
];

// Mist and Glow put the buttons right under the last potty.
const SKIN_PARTS = ['since', 'buttons', 'streaks', 'meals', 'feed'].map((id) => HOME_PARTS.find((p) => p.id === id));

/** Parts in your order; any added to the app later go where they'd be by default. */
export function orderedParts(order, skin) {
  const base = skin ? SKIN_PARTS : HOME_PARTS;
  if (!order || !order.length) return base;
  const out = HOME_PARTS.filter((p) => order.includes(p.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  base.forEach((p, i) => !order.includes(p.id) && out.splice(i, 0, p));
  return out;
}

/** Grid columns (of 12) for a button, given which are turned off. */
export function buttonSpan(id, off) {
  const { row } = BUTTONS.find((b) => b.id === id);
  return 12 / BUTTONS.filter((b) => b.row === row && !off[b.id]).length;
}
