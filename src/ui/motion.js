// All movement goes through here: GSAP moves things, Lenis smooths the scroll, and both run on GSAP's
// clock. They load after the first screen is up. People who ask for less motion get none.
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let gsap;
let lenis;
let starting;
export function startMotion() {
  if (calm()) return Promise.resolve();
  return (starting ??= import("gsap").then(async (lib) => {
    gsap = lib.default;
    // A touch screen already scrolls smoothly; a mouse wheel does not.
    if (!matchMedia("(pointer: fine)").matches) return;
    const [{ default: Lenis }] = await Promise.all([import("lenis"), import("lenis/dist/lenis.css")]);
    lenis = new Lenis({ autoRaf: false, lerp: 0.14 });
    gsap.ticker.lagSmoothing(0);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    if (document.querySelector("dialog[open]")) lenis.stop();
  }).catch(() => {}));
}
/** Runs on every frame of the shared clock, with 1 for one sixtieth of a second. It rests while the tab is hidden. */
export function onFrame(run) {
  let step;
  let gone = false;
  startMotion().then(() => { if (gone || !gsap) return; step = () => run(Math.min(gsap.ticker.deltaRatio(60), 3)); gsap.ticker.add(step); });
  return () => { gone = true; if (step) gsap.ticker.remove(step); };
}
export const holdScroll = (hold) => { document.documentElement.style.overflow = hold ? "hidden" : ""; if (hold) lenis?.stop(); else lenis?.start(); };
export const toTop = () => { if (lenis) lenis.scrollTo(0, { immediate: true, force: true }); else window.scrollTo(0, 0); };

export const rise = (node) => { if (gsap && node) gsap.from(node, { y: 36, autoAlpha: 0, duration: 0.32, ease: "power3.out", clearProps: "all" }); };
/** Changes the whole page behind a circle that opens from the place that was touched. */
export function reveal(change, x, y) {
  if (calm() || !document.startViewTransition) { change(); return; }
  const root = document.documentElement;
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  for (const [name, value] of [["--x", x], ["--y", y], ["--far", far]]) root.style.setProperty(name, `${Math.round(value)}px`);
  root.classList.add("turning");
  const turn = document.startViewTransition(change);
  turn.ready.catch(() => {});
  turn.finished.finally(() => root.classList.remove("turning"));
}
/** Bars grow from their base, once, when they first appear. */
export function grow(nodes, axis = "scaleX") {
  if (!gsap || !nodes?.length) return undefined;
  const move = gsap.from(nodes, { [axis]: 0, duration: 0.6, ease: "power3.out", stagger: { amount: 0.25 }, clearProps: "transform" });
  return () => move.progress(1).kill();
}
/** Counts from the last amount to the new one, so a change is seen. */
export function count(from, to, show) {
  if (!gsap || from === to) { show(to); return undefined; }
  const at = { value: from };
  const move = gsap.to(at, { value: to, duration: 0.7, ease: "power2.out", onUpdate: () => show(Math.round(at.value)), onComplete: () => show(to) });
  return () => { move.kill(); show(to); };
}
/** The row that was just added is marked for a moment. */
export const flash = (node) => { if (gsap && node) gsap.from(node, { backgroundColor: getComputedStyle(node).getPropertyValue("--lilac"), y: -8, duration: 0.9, ease: "power2.out", clearProps: "all" }); };
