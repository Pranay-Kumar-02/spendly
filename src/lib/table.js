// Finds the table of payments in the loose pieces of text of a PDF. Only places and sums, no file and no page,
// so all of it can be tested alone. A piece is { text, x, y, w, h }, with y growing downwards.
import { findColumns, parseDate } from "./statement.js";

const MONEY = /^[₹(+\-−\s]*(?:(?:rs|inr)\.?\s*)?[\d,]*\d\.\d{2}\s*\)?(?:\s*\(?\s*(?:(?:dr|cr)\.?\s*\)?)?)$|^[+\-−\s]*(?:₹|rs\.?|inr)\s*[\d,]+(?:\s*\(?\s*(?:dr|cr)\.?\s*\)?)?$/i;
const SIDE = /^[\s(]*(?:dr|cr)?\.?[\s)]*$/i; // "(Dr)", also in pieces
const DAY = /^(?:\d{1,2}[-/. ]?(?:\d{1,2}|[a-z]{3,9})\.?(?:[-/., ]{0,2}\d{2,4})?|\d{4}-\d{2}-\d{2}|[a-z]{3,9}\.? \d{1,2},?(?: \d{4})?)(?:[ ,]+\d{1,2}:\d{2}.*)?$/i;
const MORE_HEAD = /^[(\s]*(?:amt|amount|no|number|inr|in rs|in inr|rs|₹|date|balance|id|code|cheque|chq|ref|dr|cr|details|name)\b[\s.():/₹]*|^[()₹.\s/]+$/i;
const isMoney = (text) => MONEY.test(text.trim());
const isDay = (text) => DAY.test(text.trim());

/** Pieces on the same height become one line; what stands close together becomes one cell. */
export function linesOf(pieces) {
  const parts = pieces.flatMap((p) => {
    // Some banks print a whole row as one text, with runs of spaces between the columns.
    const cells = [...p.text.matchAll(/\S+(?: \S+)*/g)];
    return cells.map((c) => ({ text: c[0], x: p.x + (p.w * c.index) / p.text.length, w: (p.w * c[0].length) / p.text.length, y: p.y, h: p.h }));
  }).sort((a, b) => a.y - b.y);
  const lines = [];
  for (const p of parts) {
    const last = lines.at(-1);
    if (last && p.y - last.y < Math.min(p.h, last.h) * 0.5) last.cells.push(p);
    else lines.push({ y: p.y, h: p.h, cells: [p] });
  }
  for (const line of lines) {
    const cells = [];
    for (const c of line.cells.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1);
      const gap = last ? c.x - last.x1 : Infinity;
      const apart = last && (isMoney(last.text) || isMoney(c.text)) && gap > c.h * 0.2 && !SIDE.test(c.text) && !/^(?:₹|rs\.?|inr|[-+−(])$/i.test(last.text);
      if (last && gap < c.h * 0.6 && !apart) { last.text += gap > c.h * 0.12 ? ` ${c.text}` : c.text; last.x1 = Math.max(last.x1, c.x + c.w); }
      else cells.push({ text: c.text, x0: c.x, x1: c.x + c.w });
    }
    line.cells = cells;
  }
  return lines;
}

/** Numbers stand under the name of their column at the left, at the right or in the middle. */
const off = (a, b) => Math.min(Math.abs(a.x0 - b.x0), Math.abs(a.x1 - b.x1), Math.abs(a.x0 + a.x1 - b.x0 - b.x1) / 2);
const overlap = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
/** Reads the names of the columns, which often take two or three lines. */
function headAt(lines, at) {
  let columns = [];
  let end = at;
  for (let i = at; i < Math.min(at + 4, lines.length); i++) {
    const line = lines[i];
    if (i > at && line.y - lines[i - 1].y > line.h * 2) break;
    if (line.cells.some((c) => isMoney(c.text) || parseDate(c.text))) break;
    const names = columns.length && findColumns(columns.map((c) => c.text)) !== null;
    if (names && !line.cells.every((c) => MORE_HEAD.test(c.text) && columns.some((k) => overlap(k, c) > 0))) return { columns, end: i };
    columns = columns.map((c) => ({ ...c }));
    for (const c of line.cells) {
      const over = columns.filter((k) => overlap(k, c) > 0);
      if (over.length > 1 && !names) columns.push({ ...c });
      else if (over.length) { const k = over[0]; k.text += ` ${c.text}`; k.x0 = Math.min(k.x0, c.x0); k.x1 = Math.max(k.x1, c.x1); }
      else columns.push({ ...c });
    }
    columns.sort((a, b) => a.x0 - b.x0);
    end = i + 1;
  }
  return findColumns(columns.map((c) => c.text)) ? { columns, end } : null;
}

function rowsBelow(pages, page, head) {
  let { columns } = head;
  let at = findColumns(columns.map((c) => c.text));
  const top = columns.map((c) => c.text);
  const place = (cell) => {
    const money = isMoney(cell.text);
    const sums = [at.out, at.in, at.amount, at.balance].filter((i) => i >= 0);
    const days = columns.map((c, i) => (/\b(?:date|dt)\b/i.test(c.text) ? i : -1)).filter((i) => i >= 0);
    const near = (list) => list.map((i) => [i, overlap(columns[i], cell)]).sort((a, b) => b[1] - a[1])[0];
    if (money) {
      const all = columns.map((c, i) => (sums.includes(i) || /amount|\bamt\b/i.test(c.text) ? i : -1)).filter((i) => i >= 0);
      const [i] = all.sort((a, b) => off(columns[a], cell) - off(columns[b], cell));
      if (i !== undefined && overlap(columns[i], cell) > -60) return i;
    }
    if (isDay(cell.text)) { const [i, over] = near(days); if (over > -12) return i; }
    const rest = columns.map((_, i) => i).filter((i) => !sums.includes(i) || /^[-–—\d,.]+$|^(?:debit|credit)$/i.test(cell.text) || SIDE.test(cell.text));
    // A long text reaches under its neighbour, so where it begins decides.
    const begin = rest.filter((i) => i === at.text && cell.x0 < (columns[i + 1]?.x0 ?? Infinity) - 2 && cell.x0 > (columns[i - 1]?.x1 ?? -Infinity) - 2);
    return begin[0] ?? near(rest)[0];
  };
  const rows = [];
  for (let p = page; p < pages.length; p++) {
    let from = p === page ? head.end : 0;
    if (p > page) {
      // The names of the columns are often printed again, sometimes at other places.
      for (let i = 0; i < Math.min(pages[p].length, 60); i++) {
        const again = headAt(pages[p], i);
        if (again && again.columns.length === columns.length) { columns = again.columns; at = findColumns(columns.map((c) => c.text)); from = again.end; break; }
        if (pages[p][i].cells.some((c) => isDay(c.text)) && pages[p][i].cells.some((c) => isMoney(c.text))) break;
      }
    }
    const lines = pages[p].slice(from).map((line) => {
      const cells = columns.map(() => []);
      for (const c of line.cells) cells[place(c)].push(c.text);
      const money = [at.out, at.in, at.amount, at.balance].some((i) => i >= 0 && cells[i].some(isMoney));
      const day = cells[at.date].join(" ");
      return { ...line, slots: cells, money, anchor: isDay(day) && (parseDate(day) || !/\d{4}$/.test(day)) };
    });
    // "1 Apr" with "2026" below it is one date, not two rows.
    const anchors = lines.map((l, i) => (l.anchor ? i : -1)).filter((i) => i >= 0);
    const groups = anchors.map((i) => [lines[i]]);
    const usual = Math.min(...lines.slice(1).map((l, i) => (l.y - lines[i].y) / l.h).filter((x) => x > 0.9), 2.2);
    const close = (a, b) => (b.y - a.y) / b.h < Math.max(usual * 1.25, 1.5);
    for (let k = -1; k < anchors.length; k++) {
      const start = k < 0 ? 0 : anchors[k] + 1;
      const end = k + 1 < anchors.length ? anchors[k + 1] : lines.length;
      const between = lines.slice(start, end);
      if (!between.length) continue;
      const all = [k < 0 ? null : lines[anchors[k]], ...between, k + 1 < anchors.length ? lines[end] : null].filter(Boolean);
      const gaps = all.slice(1).map((l, i) => l.y - all[i].y);
      // The widest gap is the border between two rows; without one, the text belongs to the row above it.
      const most = Math.max(...gaps);
      let cut = k < 0 ? gaps.reduceRight((found, g, i) => (found < 0 && !close(all[i], all[i + 1]) ? i : found), -1) : k + 1 < anchors.length ? gaps.findLastIndex((g) => g > most * 0.95) : gaps.findIndex((_, i) => !close(all[i], all[i + 1]));
      if (cut < 0 && k + 1 === anchors.length) cut = gaps.length;
      const first = k < 0 ? 0 : 1;
      const above = [];
      const below = [];
      all.forEach((l, i) => { if (l.anchor) return; if (i <= cut) above.push(l); else below.push(l); });
      if (k >= 0) for (const l of above) { if (l.money && groups[k].some((g) => g.money)) break; groups[k].push(l); }
      if (k + 1 < anchors.length) {
        const clean = below.slice(below.findLastIndex((l) => l.money && lines[end].money) + 1);
        if (first || clean.length <= 4) groups[k + 1].unshift(...clean);
      }
    }
    for (const group of groups) rows.push(columns.map((_, i) => group.flatMap((l) => l.slots[i]).join(" ").trim()));
  }
  return [top, ...rows];
}

/** The rows of the table, the names of the columns first, or null when no page has such a table. */
export function tableOf(pages) {
  const all = pages.map(linesOf);
  let best = null;
  let tries = 0;
  for (let p = 0; p < all.length && tries < 6; p++)
    for (let i = 0; i < all[p].length && tries < 6; i++) {
      const head = headAt(all[p], i);
      if (!head) continue;
      tries++;
      const rows = rowsBelow(all, p, head);
      if (!best || rows.length > best.length) best = rows;
      if (rows.length > 3) return best;
    }
  return best;
}
