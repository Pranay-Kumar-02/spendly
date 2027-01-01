// The small pictures and colours of categories and pages.
const OF = {
  Groceries: ["🛒", "#10B981"], Rent: ["🏠", "#EF4444"], Transport: ["🚗", "#F59E0B"], Food: ["🍕", "#EC4899"], Health: ["💊", "#3B82F6"], Entertainment: ["🎬", "#8B5CF6"],
  Education: ["📚", "#06B6D4"], Shopping: ["🛍️", "#F97316"], Utilities: ["💡", "#6B7280"], Other: ["💰", "#7C3AED"],
  Salary: ["💼", "#10B981"], Freelance: ["💻", "#3B82F6"], Business: ["🏢", "#F59E0B"], Investment: ["📈", "#8B5CF6"],
  Pets: ["🐶", "#F59E0B"], Kids: ["🧒", "#EC4899"], Parents: ["👵", "#8B5CF6"], Gifts: ["🎁", "#EF4444"], Donations: ["🙏", "#F97316"], Travel: ["✈️", "#06B6D4"], Beauty: ["💇", "#EC4899"], Fitness: ["🏋️", "#10B981"],
  Insurance: ["🛡️", "#3B82F6"], Subscription: ["🔁", "#8B5CF6"], EMI: ["🏦", "#F59E0B"],
};
/** A category that a person named gets a label as its picture. */
export const emojiOf = (name) => OF[name]?.[0] || (name ? "🏷️" : "💰");
export const colourOf = (name) => OF[name]?.[1] || "#7C3AED";
/** The colours of the rings, in their order. */
export const RING = ["#7C3AED", "#EC4899", "#10B981", "#F59E0B", "#3B82F6", "#EF4444", "#8B5CF6", "#06B6D4"];
/** An emoji beside words that already say the same. */
export const Emoji = ({ children }) => <span aria-hidden="true">{children}</span>;
export const Tile = ({ of, colour, children }) => <span className={`tile ${colour ? "own-tile" : ""}`} style={colour && { "--own": colour }} aria-hidden="true">{of ? emojiOf(of) : children}</span>;
