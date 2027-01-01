// Several parts of a page ask the same question about the same entries, and ask again on the next page.
/**
 * Works out each answer once. The first thing asked about has to be a list or an object that is replaced when
 * it changes, never altered. Everyone gets the same answer, so nobody may alter that either.
 */
export function once(work) {
  const known = new WeakMap(); // the answers are forgotten together with the entries
  return (about, ...rest) => {
    const answers = known.get(about) ?? known.set(about, []).get(about);
    const before = answers.find((x) => x.rest.length === rest.length && x.rest.every((value, i) => Object.is(value, rest[i])));
    if (before) return before.answer;
    const answer = work(about, ...rest);
    answers.push({ rest, answer });
    return answer;
  };
}
