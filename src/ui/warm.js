// A device needs several milliseconds to work out a picture like 🛒 for the first time, and again in each size. A window
// or a page with many of them stood still for a moment. So those of the next taps are measured while nothing else happens.
import { CATEGORIES, INCOME_TYPES } from "../lib/summary.js";
import { GROUPS } from "../routes.jsx";
import { emojiOf } from "./emoji.jsx";

const idle = window.requestIdleCallback ?? ((run) => setTimeout(() => run({ timeRemaining: () => 8 }), 50));

export function warm() {
  const kinds = CATEGORIES.map(emojiOf);
  const list = Object.entries({
    "400 1rem": [...kinds, "➕", "🏦", "💵", "📲", "🧳", "🏡"], // the lists of Quick Add
    "600 0.8125rem": ["💸", "💰", "✨", "📷", "🖼️", ...kinds], // its buttons, and the filters of the entries
    "600 0.875rem": ["💾", "☑️", "⚙️", "📊", "📄", "🖨️", "🚪"],
    "400 1.25rem": [...kinds, ...INCOME_TYPES.map(emojiOf)],
    "400 0.875rem": ["✏️", "🗑️"],
    "500 1.125rem": GROUPS.flatMap(([, links]) => links.map(([, , picture]) => picture)),
  }).flatMap(([font, pictures]) => pictures.map((picture) => [font, picture]));
  const place = document.createElement("span");
  place.setAttribute("aria-hidden", "true");
  place.style.cssText = "position:fixed;visibility:hidden;contain:layout style;pointer-events:none";
  const next = (time) => {
    if (!place.isConnected) document.body.append(place);
    while (list.length && time.timeRemaining() > 4) {
      const [font, picture] = list.shift();
      [place.style.fontWeight, place.style.fontSize] = font.split(" ");
      place.textContent = picture;
      place.getBoundingClientRect(); // measures it now
    }
    if (list.length) idle(next); else place.remove();
  };
  idle(next);
}
