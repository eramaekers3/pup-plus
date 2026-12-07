// Socialization: getting him calmly used to people, animals, sounds, places, handling and
// surfaces while he's young. Each exposure is its own record:
//   social { item: key or custom id, at, reaction: 'loved'|'fine'|'unsure'|'scared', note? }
//   socialitem { name, cat }   (your own additions)
// An item counts as done after 3 good exposures (loved or fine).

import { put, list } from './store.js';
import { myName, pupName } from './session.js';
import { pingPartner } from './lib/push.js';
import { toast } from './components/toast.js';
import { remove } from './store.js';
import { daysBetween, dayKey } from './lib/dates.js';

export const GOAL = 3;
export const REACTIONS = [
  { id: 'loved', name: 'Loved it', emoji: '😄' },
  { id: 'fine', name: 'Fine', emoji: '🙂' },
  { id: 'unsure', name: 'Unsure', emoji: '😕' },
  { id: 'scared', name: 'Scared', emoji: '😨' },
];
const good = (r) => r === 'loved' || r === 'fine';

export const CATS = [
  { id: 'people', name: 'People', items: ['Men with beards', 'Kids', 'Toddlers', 'People in hats or hoods', 'Sunglasses', 'Uniforms', 'Wheelchair or walker', 'Stroller', 'Crowd', 'Someone running'] },
  { id: 'animals', name: 'Animals', items: ['Calm adult dog', 'Other puppy', 'Small dog', 'Big dog', 'Cat', 'Squirrels and birds'] },
  { id: 'sounds', name: 'Sounds', items: ['Vacuum', 'Doorbell and knocking', 'Hair dryer', 'Traffic', 'Thunder (recording)', 'Fireworks (recording)', 'Dishwasher or blender', 'Garbage truck', 'Kids playing'] },
  { id: 'places', name: 'Places', items: ['Car ride', 'Pet store', 'Vet lobby (just visiting)', 'Elevator', 'Apartment hallway', 'Busy sidewalk', 'Park', 'Friend’s house', 'Church or office'] },
  { id: 'handling', name: 'Handling', items: ['Paws held', 'Ears checked', 'Mouth and teeth', 'Nail trim', 'Brushing', 'Bath', 'Collar grab', 'Picked up'] },
  { id: 'surfaces', name: 'Surfaces', items: ['Grass', 'Gravel', 'Slick floor', 'Stairs', 'Metal grate', 'Wet ground', 'Snow', 'Wobbly surface'] },
];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Every checklist item: built-ins plus your own. [{ key, name, cat }] */
export function items() {
  const out = [];
  for (const c of CATS) for (const n of c.items) out.push({ key: `${c.id}:${slug(n)}`, name: n, cat: c.id });
  for (const x of list('socialitem')) out.push({ key: x.id, name: x.name, cat: x.cat, custom: true });
  return out;
}

export function exposures(key) {
  return list('social')
    .filter((s) => s.item === key)
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** { goodCount, total, done, last, worry } for one item. */
export function itemStatus(key) {
  const ex = exposures(key);
  const goodCount = ex.filter((e) => good(e.reaction)).length;
  return { goodCount, total: ex.length, done: goodCount >= GOAL, last: ex[0] || null, worry: ex[0] && !good(ex[0].reaction) };
}

export function logExposure(item, reaction, note = '') {
  const before = itemStatus(item.key).done;
  const rec = put('social', { item: item.key, at: new Date().toISOString(), reaction, note: note || undefined });
  const after = itemStatus(item.key).done;
  const r = REACTIONS.find((x) => x.id === reaction);
  toast(after && !before ? `${item.name} ✓ done` : `${item.name} · ${r.name.toLowerCase()}`, { undo: () => remove(rec.id) });
  pingPartner(`${myName()} socialized ${pupName()}`, `${item.name} · ${r.emoji} ${r.name.toLowerCase()}`, 'social');
  return rec;
}

/** The best window is up to about 16 weeks old; it keeps paying off after that, just more slowly. */
export function windowInfo(birthday) {
  if (!birthday) return null;
  const closes = 16 * 7;
  const age = daysBetween(birthday, dayKey());
  return { daysLeft: closes - age, ageWeeks: Math.floor(age / 7) };
}
