// What buying on instalments and a chit fund really cost or bring.
const round = (value) => Math.round(value * 100) / 100;

/** The monthly rate at which `value(rate)` reaches `target`. `value` has to grow with the rate. */
function rateFor(value, target) {
  let [low, high] = [0, 1]; // up to 100% a month
  if (value(low) >= target) return 0;
  if (value(high) < target) return null;
  for (let i = 0; i < 80; i++) { const mid = (low + high) / 2; if (value(mid) < target) low = mid; else high = mid; }
  return (low + high) / 2;
}
/** What `count` equal payments are worth one month before the first of them. */
const worth = (each, rate, count) => (rate === 0 ? each * count : (each * -Math.expm1(-count * Math.log1p(rate))) / rate);

/** `price` is what it costs when it is paid at once. `fees` are paid at the start: processing fee and the tax on it. */
export function emiCheck({ price, emi, months, fees = 0 }) {
  if (!(price > 0) || !(emi > 0) || !Number.isInteger(months) || months < 1 || !(fees >= 0) || fees >= price) return null;
  const paid = round(emi * months + fees);
  const rate = rateFor((r) => -worth(emi, r, months), -(price - fees));
  return { paid, extra: round(paid - price), yearly: rate === null ? null : round(rate * 1200) };
}

/**
 * A chit: `each` is paid at the start of every month, the prize `get` comes in month `take`.
 * It is measured against the same money at `rate` percent a year: a deposit for someone who saves, a loan for someone who needs money early.
 */
export function chitCheck({ each, months, take, get, rate }) {
  if (!(each > 0) || !(get > 0) || !Number.isInteger(months) || months < 2 || !Number.isInteger(take) || take < 1 || take > months || !(rate >= 0)) return null;
  const at = (r, count) => { let sum = 0; for (let i = 0; i < count; i++) sum = sum * (1 + r) + each; return sum; }; // on the day of the last payment
  const r = rate / 1200;
  const end = get * (1 + r) ** (months - take);
  // A yearly rate is only clear when the chit is pure saving or pure borrowing. In between there can be two answers.
  const found = take === months ? rateFor((x) => at(x, months), get) : take === 1 && get > each ? rateFor((x) => -worth(each, x, months - 1), -(get - each)) : null;
  const saving = take === months ? get >= each * months : take === 1 ? each * months >= get : false;
  return { paid: round(each * months), gain: round(get - each * months), better: round(end - at(r, months)), yearly: saving && found !== null ? round(found * 1200) : null, kind: take === months ? "save" : take === 1 ? "borrow" : "both" };
}
