/* mathlab chapters — which game belongs to which school chapter.

   The single list behind the hub headings (tools/bundle.mjs) and the Daily Mix
   (apps/daily-mix.html): add a game here and it shows up in both. The bundler refuses an
   app that is in no chapter, so a new game cannot be forgotten.

   `current` is the chapter the class is on now. The Daily Mix draws most of its questions
   from it and keeps the older chapters alive as review. */

const Chapters = (() => {
  const list = [
    { id: 'A', title: 'A · Algebra',
      apps: ['step-builder', 'like-terms', 'substitution', 'hcf-detective', 'chocolate-box', 'make-subject'] },
    { id: 'B', title: 'B · Simultaneous equations',
      apps: ['line-lab', 'crossing', 'two-equations', 'story-solver'] },
    { id: 'C', title: 'C · Coordinate geometry',
      apps: ['point-lab', 'turn-it', 'line-writer', 'rule-finder', 'line-lab'] },
  ];
  const current = 'C';
  /** Apps that span every chapter: shown above the headings. */
  const top = ['daily-mix'];

  const byId = (id) => list.find((c) => c.id === id);
  /** Apps of the current chapter, and every other app as review (an app in both counts as current). */
  function mix() {
    const now = byId(current).apps;
    const review = [...new Set(list.flatMap((c) => c.apps))].filter((k) => !now.includes(k));
    return { current: now.slice(), review };
  }
  /** Current chapter first, then the rest newest first: the hub order. */
  const ordered = () => [byId(current), ...list.filter((c) => c.id !== current).reverse()];
  /** The hub's chapters: hub order, each game shown once, under the first chapter it appears in. */
  function hub() {
    const seen = new Set(top);
    return ordered().map((c) => ({ ...c, apps: c.apps.filter((k) => !seen.has(k) && seen.add(k)) }));
  }

  return { list, current, top, byId, mix, ordered, hub };
})();
