// Email addresses: is it written like a real one, and was a well-known name mistyped? Whether it exists, only the code can show.
const KNOWN = ["gmail.com", "yahoo.com", "yahoo.co.in", "yahoo.in", "outlook.com", "hotmail.com", "rediffmail.com", "icloud.com", "proton.me", "live.com"];
const REAL = new Set(["mail.com", "ymail.com", "email.com", "gmx.com"]); // close to a known one, but providers of their own

export const looksReal = (email) => email.length <= 200 && /^[^\s@,;]{1,64}@([^\s@.,;_]+\.)+[^\s@.,;_\d]{2,}$/.test(email) && !/\.\.|^\.|\.@/.test(email);

/** True when one letter is missing, too many or wrong, or two neighbours changed places. */
function oneSlip(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
/** "asha@gmial.com" gives "asha@gmail.com"; null when nothing looks mistyped. */
export function meant(email) {
  const at = email.lastIndexOf("@"), domain = email.slice(at + 1).toLowerCase();
  if (at < 1 || !domain || KNOWN.includes(domain) || REAL.has(domain)) return null;
  const right = KNOWN.find((x) => oneSlip(domain, x));
  return right ? `${email.slice(0, at)}@${right}` : null;
}
/** The digits of a code, also when it was pasted with spaces or typed on a Hindi, Arabic or another keyboard. */
export const codeOf = (text) => [...`${text}`].map((c) => (/\p{Nd}/u.test(c) ? digit(c) : "")).join("");
function digit(c) {
  let n = 0;
  for (let p = c.codePointAt(0) - 1; /\p{Nd}/u.test(String.fromCodePoint(p)) && n < 9; p--) n++;
  return String(n);
}

const KEY = "spendly-code", HOUR = 3600e3;
/** Which email is waiting for its code. Phones may close Spendly while the mail app is open, so it is kept for an hour. */
export const waiting = {
  get() { try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && Date.now() - x.at < HOUR && looksReal(x.email)) return x; localStorage.removeItem(KEY); } catch { /* storage is off: the step is only kept while the page is open */ } return null; },
  set(email, type) { try { localStorage.setItem(KEY, JSON.stringify({ email, type, at: Date.now() })); } catch { /* as above */ } },
  clear() { try { localStorage.removeItem(KEY); } catch { /* as above */ } },
};
