/**
 * Natural (naisargika) planetary friendship per Brihat Parashara Hora Shastra.
 * Used for Graha Maitri in Gun Milan and for Dasha relations in the Kundali
 * book. Friendship is not symmetric: each planet has its own view of the others.
 */
const NATURAL_FRIENDS = {
  Sun: ['Moon', 'Mars', 'Jupiter'],
  Moon: ['Sun', 'Mercury'],
  Mars: ['Sun', 'Moon', 'Jupiter'],
  Mercury: ['Sun', 'Venus'],
  Jupiter: ['Sun', 'Moon', 'Mars'],
  Venus: ['Mercury', 'Saturn'],
  Saturn: ['Mercury', 'Venus'],
  Rahu: ['Mercury', 'Venus', 'Saturn'],
  Ketu: ['Mercury', 'Venus', 'Saturn'],
};
const NATURAL_ENEMIES = {
  Sun: ['Venus', 'Saturn'],
  Moon: [],
  Mars: ['Mercury'],
  Mercury: ['Moon'],
  Jupiter: ['Mercury', 'Venus'],
  Venus: ['Sun', 'Moon'],
  Saturn: ['Sun', 'Moon', 'Mars'],
  Rahu: ['Sun', 'Moon', 'Mars'],
  Ketu: ['Sun', 'Moon', 'Mars'],
};

const NODES = ['Rahu', 'Ketu'];

/** How planet `a` regards planet `b`: self | friend | enemy | neutral. */
function naturalRelation(a, b) {
  if (a === b) return 'self';
  if (NATURAL_FRIENDS[a] && NATURAL_FRIENDS[a].includes(b)) return 'friend';
  if (NATURAL_ENEMIES[a] && NATURAL_ENEMIES[a].includes(b)) return 'enemy';
  // The nodes are not in every planet's list; mirror the node's own view.
  if (NODES.includes(b) && !NODES.includes(a)) {
    if (NATURAL_FRIENDS[b].includes(a)) return 'friend';
    if (NATURAL_ENEMIES[b].includes(a)) return 'enemy';
  }
  return 'neutral';
}

module.exports = { NATURAL_FRIENDS, NATURAL_ENEMIES, naturalRelation };
