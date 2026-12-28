// Made-up bills with known shop, amount and date, drawn in Chrome and spoiled like a phone photo: tilted, a bit
// blurred, shaded, faded, on a table. They are simulated, so real photos can do worse.
export function chance(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const two = (n) => String(n).padStart(2, "0");
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const money = (n) => n.toFixed(2);
const comma = (n) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const row = (...cells) => `<div class="r">${cells.map((c) => `<span>${c}</span>`).join("")}</div>`;
const mid = (text, cls = "") => `<div class="c ${cls}">${text}</div>`;
const line = `<div class="l"></div>`;

const SHOPS = {
  food: ["SRI SAI TIFFINS", "Paradise Biryani", "HOTEL ANNAPURNA", "Cafe Mocha House", "New Udupi Garden", "BIRYANI ZONE"], market: ["RATNADEEP SUPER MARKET", "More Supermarket", "Heritage Fresh", "VIJETHA SUPERMARKET", "Reliance Fresh"],
  fuel: ["INDIAN OIL", "HP PETROL PUMP", "BHARAT PETROLEUM", "SRI BALAJI FILLING STATION"], medicine: ["APOLLO PHARMACY", "MedPlus Medical", "Sri Venkateswara Medicals", "WELLNESS FOREVER"], shop: ["TRENDS FASHION", "Bata India Ltd", "CROMA ELECTRONICS", "Raymond Shop"],
};
const ITEMS = { food: ["Idli Vada", "Masala Dosa", "Filter Coffee", "Veg Biryani", "Paneer Tikka", "Butter Naan", "Lassi", "Chicken 65"], market: ["TATA SALT 1KG", "AASHIRVAAD ATTA 5KG", "AMUL BUTTER 100G", "SURF EXCEL 500G", "MAGGI 70G", "PARLE G 250G", "SUNRICH OIL 1L"], medicine: ["DOLO 650 TAB", "CROCIN SYP", "VOLINI GEL 30G", "BANDAGE 6CM", "ORS SACHET"], shop: ["MENS SHIRT", "FORMAL SHOE 8", "USB CABLE", "COTTON TROUSER", "BELT BLACK"] };
const PLACES = ["Road No 12, Banjara Hills, Hyderabad", "MG Road, Bengaluru - 560001", "Main Bazar, Vijayawada 520001", "Shop 4, Lajpat Nagar, New Delhi"];

function dated(r, forms) {
  const [y, m, d] = [2026, 1 + Math.floor(r() * 12), 1 + Math.floor(r() * 28)];
  const all = { slash: `${two(d)}/${two(m)}/${y}`, dash: `${two(d)}-${two(m)}-${y}`, short: `${two(d)}/${two(m)}/${String(y).slice(2)}`, name: `${two(d)}-${MONTH[m - 1]}-${y}`, words: `${two(d)} ${MONTH[m - 1]} ${y}`, dot: `${two(d)}.${two(m)}.${y}`, iso: `${y}-${two(m)}-${two(d)}`, us: `${MONTH[m - 1]} ${d}, ${y}`, tiny: `${two(d)}-${MONTH[m - 1]}-${String(y).slice(2)}` };
  return { date: `${y}-${two(m)}-${two(d)}`, shown: all[forms[Math.floor(r() * forms.length)]] };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const things = (r, kind, count) => Array.from({ length: count }, () => { const qty = 1 + Math.floor(r() * 3); const rate = 10 * (1 + Math.floor(r() * 40)) + (r() < 0.3 ? 0.5 : 0); return { name: pick(r, ITEMS[kind]), qty, rate, sum: qty * rate }; });
const add = (list) => list.reduce((s, x) => s + x.sum, 0);
const clock = (r) => `${two(8 + Math.floor(r() * 13))}:${two(Math.floor(r() * 60))}`;
const gst = (r) => `36${Array.from({ length: 5 }, () => String.fromCharCode(65 + Math.floor(r() * 26))).join("")}${1000 + Math.floor(r() * 9000)}Q1Z${Math.floor(r() * 10)}`;
const phone = (r) => `040-${2300000 + Math.floor(r() * 99999)}`;

const FORMS = ["slash", "dash", "short", "name", "words"];
/** The kinds that the rules were written with. */
export const KINDS = [
  (r) => { const shop = pick(r, SHOPS.food); const d = dated(r, FORMS); const list = things(r, "food", 2 + Math.floor(r() * 5)); const sub = add(list); const tax = Math.round(sub * 2.5) / 100; const all = Math.round(sub + 2 * tax);
    return { shop, date: d.date, total: all, category: "Food", html: mid(shop, "b") + mid(pick(r, PLACES)) + mid(`Ph: ${phone(r)}`) + mid(`GSTIN: ${gst(r)}`) + line + row(`Bill No: ${100 + Math.floor(r() * 9000)}`, `Table: ${1 + Math.floor(r() * 20)}`) + row(`Date: ${d.shown}`, `Time: ${clock(r)}`) + line + row("Item", "Qty", "Rate", "Amount") + list.map((x) => row(x.name, x.qty, money(x.rate), money(x.sum))).join("") + line + row("Sub Total", money(sub)) + row("CGST @2.5%", money(tax)) + row("SGST @2.5%", money(tax)) + row("Round Off", money(all - sub - 2 * tax)) + line + `<div class="b">${row("Grand Total", money(all))}</div>` + line + mid("Thank You Visit Again") }; },
  (r) => { const shop = pick(r, SHOPS.market); const d = dated(r, FORMS); const list = things(r, "market", 3 + Math.floor(r() * 7)); const net = add(list); const cash = Math.ceil(net / 500) * 500;
    return { shop, date: d.date, total: net, category: "Groceries", html: mid(shop, "b") + mid(pick(r, PLACES)) + mid("TAX INVOICE") + line + row(`Inv: MB${10000 + Math.floor(r() * 9999)}`, `${d.shown} ${clock(r)}`) + row("Cashier: 04", `Counter: ${1 + Math.floor(r() * 6)}`) + line + row("Description", "Qty", "MRP", "Amt") + list.map((x) => `<div>${x.name}</div>${row("", x.qty, money(x.rate + 5), money(x.sum))}`).join("") + line + row(`Items: ${list.length}`, `Qty: ${list.reduce((s, x) => s + x.qty, 0)}`) + `<div class="b">${row("NET AMOUNT", comma(net))}</div>` + row("Cash Tendered", comma(cash)) + row("Change", comma(cash - net)) + line + mid(`You have saved Rs. ${money(list.length * 5)}`) }; },
  (r) => { const shop = pick(r, SHOPS.fuel); const d = dated(r, FORMS); const rate = 95 + Math.round(r() * 1500) / 100; const sum = pick(r, [100, 200, 300, 500, 1000, 1500, 2000]);
    return { shop, date: d.date, total: sum, category: "Transport", html: mid(shop, "b") + mid(pick(r, PLACES)) + line + `<div>Receipt No : ${1000 + Math.floor(r() * 90000)}</div><div>Date : ${d.shown}  ${clock(r)}</div><div>Pump No : 0${1 + Math.floor(r() * 8)}   Nozzle : 2</div><div>Product : PETROL</div>` + row("Rate/Ltr", `Rs. ${money(rate)}`) + row("Volume(L)", money(sum / rate)) + `<div class="b">${row("Amount", `Rs. ${money(sum)}`)}</div>` + line + mid("Thank You! Visit Again") }; },
  (r) => { const shop = pick(r, SHOPS.medicine); const d = dated(r, FORMS); const list = things(r, "medicine", 1 + Math.floor(r() * 4)); const sum = add(list); const off = Math.round(sum * 10) / 100; const net = Math.round((sum - off) * 100) / 100;
    return { shop, date: d.date, total: net, category: "Health", html: mid(shop, "b") + mid(pick(r, PLACES)) + mid(`DL No: AP/${1000 + Math.floor(r() * 9000)}/2019`) + line + `<div>Patient: Self</div>` + row(`Bill: ${1000 + Math.floor(r() * 9000)}`, `Dt: ${d.shown}`) + line + row("Product", "Batch", "Exp", "Amt") + list.map((x) => row(x.name, `B${100 + Math.floor(r() * 900)}`, "08/28", money(x.sum))).join("") + line + row("Total", money(sum)) + row("Discount 10%", `-${money(off)}`) + `<div class="b">${row("Net Payable", money(net))}</div>` + line + mid("Get well soon") }; },
  (r) => { const shop = pick(r, SHOPS.shop); const d = dated(r, FORMS); const list = things(r, "shop", 1 + Math.floor(r() * 3)).map((x) => ({ ...x, sum: x.sum * 5, rate: x.rate * 5 })); const all = add(list);
    return { shop, date: d.date, total: all, category: "Shopping", wide: true, html: `<div class="b">${shop}</div><div>${pick(r, PLACES)}</div><div>GSTIN ${gst(r)}</div>` + line + row(`Invoice No. ${1000 + Math.floor(r() * 9000)}`, `Invoice Date: ${d.shown}`) + line + row("Description", "Qty", "Rate", "Total") + list.map((x) => row(x.name, x.qty, comma(x.rate), comma(x.sum))).join("") + line + row("Taxable Value", comma(Math.round(all / 1.12 * 100) / 100)) + row("GST 12%", comma(Math.round((all - all / 1.12) * 100) / 100)) + `<div class="b">${row("TOTAL (incl. of all taxes)", `₹ ${comma(all)}`)}</div>` + row("Paid by", "UPI") + line + `<div>Goods once sold will be exchanged within 7 days</div>` }; },
];
const FONTS = ["'Courier New', monospace", "Consolas, monospace", "'Lucida Console', monospace", "Arial, sans-serif", "Verdana, sans-serif"];

/** One page to photograph, and what is on it. `level`: 0 is a clean scan, 1 an ordinary photo, 2 a bad one. */
export function receipt(seed, level, kinds = KINDS) {
  const r = chance(seed * 7919 + level);
  const { html, wide, ...truth } = kinds[seed % kinds.length](r);
  const strong = [0, 1, 2.2][level];
  const swing = () => (r() - 0.5) * 2;
  const ink = level === 2 ? 90 + Math.floor(r() * 40) : 20 + Math.floor(r() * 50);
  const page = `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; width: 900px; height: 1200px; overflow: hidden; background: ${level ? `linear-gradient(${Math.floor(r() * 360)}deg, hsl(${20 + r() * 20} 25% ${30 + r() * 25}%), hsl(30 20% ${20 + r() * 20}%))` : "#fff"}; display: grid; place-items: center; }
    .p { width: ${wide ? 640 : 400}px; padding: 26px 22px; box-sizing: border-box; background: ${level ? `hsl(45 ${10 + r() * 20}% ${88 + r() * 8}%)` : "#fff"}; color: rgb(${ink} ${ink} ${ink + 8}); font: ${wide ? 17 : 16}px/1.45 ${pick(r, FONTS)}; transform: perspective(1400px) rotateX(${swing() * 7 * strong}deg) rotateY(${swing() * 6 * strong}deg) rotateZ(${swing() * 4 * strong}deg) scale(${wide ? 1.15 : 1.35}); filter: blur(${level ? 0.25 + r() * 0.35 * strong : 0}px); box-shadow: 0 6px 24px #0006; }
    .c { text-align: center; } .b { font-weight: 700; font-size: 1.15em; } .l { border-top: 1px dashed currentColor; margin: 6px 0; } .r { display: flex; justify-content: space-between; gap: 12px; } .r span { white-space: pre; } .r:has(span:nth-child(3)) span:first-child { flex: 1; } .r:has(span:nth-child(3)) span:not(:first-child) { width: ${wide ? 90 : 66}px; text-align: right; }
    .s { position: fixed; inset: 0; background: linear-gradient(${Math.floor(r() * 360)}deg, rgb(0 0 0 / ${level ? 0.12 * strong : 0}), transparent 60%); } .n { position: fixed; inset: 0; opacity: ${level ? 0.05 * strong : 0}; }
  </style><div class="p">${html}</div><div class="s"></div><svg class="n" width="900" height="1200"><filter id="f"><feTurbulence type="fractalNoise" baseFrequency="0.9" seed="${seed}"/></filter><rect width="900" height="1200" filter="url(#f)"/></svg>`;
  return { ...truth, level, page, quality: [92, 75, 50][level] };
}
