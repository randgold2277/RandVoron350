// Start of colors.js
//
const SCHEME_OPTIONS = [
  // These are the selectable colors in Outline; scheme1 is the first row, scheme2 the second, etc.
  ["Ocean Blue", "#172554", "#3b82f6"],
  ["Sky Blue", "#1e3a8a", "#60a5fa"],
  ["Slate Blue", "#1e293b", "#94a3b8"],
  ["Indigo", "#312e81", "#818cf8"],
  ["Violet", "#4c1d95", "#a78bfa"],
  ["Purple", "#581c87", "#c084fc"],
  ["Magenta", "#701a75", "#e879f9"],
  ["Rose", "#881337", "#fb7185"],
  ["Red", "#7f1d1d", "#f87171"],
  ["Orange", "#7c2d12", "#fb923c"],
  ["Amber", "#78350f", "#fbbf24"],
  ["Yellow", "#713f12", "#facc15"],
  ["Lime", "#365314", "#a3e635"],
  ["Green", "#14532d", "#4ade80"],
  ["Emerald", "#065f46", "#34d399"],
  ["Teal", "#134e4a", "#2dd4bf"],
  ["Cyan", "#155e75", "#22d3ee"],
  ["Steel", "#0f3a4a", "#38bdf8"],
  ["Navy", "#0f172a", "#64748b"],
  ["Graphite", "#1f2937", "#9ca3af"],
  ["Warm Gray", "#292524", "#a8a29e"],
  ["Stone", "#44403c", "#d6d3d1"],
  ["Copper", "#431407", "#d97706"],
  ["Bronze", "#451a03", "#b45309"],
  ["Wine", "#4c0519", "#be123c"],
  ["Berry", "#500724", "#db2777"],
  ["Lavender", "#3b0764", "#d8b4fe"],
  ["Periwinkle", "#3730a3", "#a5b4fc"],
  ["Mint", "#064e3b", "#6ee7b7"],
  ["Aqua", "#164e63", "#67e8f9"],
  ["Ice", "#334155", "#bae6fd"],
  ["Silver", "#374151", "#d1d5db"]
];

function colorScheme(key) {
  if (key === "none") key = "Graphite";
  key = canonicalColorKey(key);
  const named = String(key || "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const option = SCHEME_OPTIONS.find(function (scheme) {
    return scheme[0].toLowerCase().replace(/[^a-z0-9]+/g, "-") === named;
  });
  if (option) return { fill: option[1], stroke: option[2], ink: "#ffffff" };
  const schemeIndex = /^scheme(\d+)$/i.exec(String(key || ""));
  if (schemeIndex) {
    const scheme = SCHEME_OPTIONS[Number(schemeIndex[1]) - 1];
    if (scheme) return { fill: scheme[1], stroke: scheme[2], ink: "#ffffff" };
  }
  return { fill: "#1f2937", stroke: "#6b7280", ink: "#d1d5db" };
}

function canonicalColorKey(style) {
  if (!style || style === "none") return "none";
  if (style === "root") return "scheme9";
  if (/^scheme\d+$/i.test(style)) return style.toLowerCase();
  const alias = LEGACY_COLOR_NAMES[style];
  if (alias) {
    const index = SCHEME_OPTIONS.findIndex(function (scheme) { return scheme[0] === alias; });
    return index >= 0 ? "scheme" + (index + 1) : "none";
  }
  return style;
}

function colorName(style) {
  const key = canonicalColorKey(style);
  if (key === "none") return "No Color";
  const match = /^scheme(\d+)$/i.exec(key);
  const option = match ? SCHEME_OPTIONS[Number(match[1]) - 1] : null;
  return option ? option[0] : String(style || "No Color");
}

// Legacy names are stored in older project data and in project-outline.js.
// The *Cat suffix was used when an old parser turned a node into a category/group.
const LEGACY_COLOR_NAMES = {
  frame: "Ocean Blue",
  // Old category/group style for Frame; resolves to Ocean Blue.
  frameCat: "Ocean Blue",
  motion: "Emerald",
  // Old category/group style for Motion and Steppers; resolves to Emerald.
  motionCat: "Emerald",
  elec: "Amber",
  // Old category/group style for Electronics Bay; resolves to Amber.
  elecCat: "Amber",
  th: "Purple",
  // Old category/group style for the toolhead; resolves to Purple.
  thCat: "Purple",
  enc: "Cyan",
  // Old category/group style for Enclosure and Air; resolves to Cyan.
  encCat: "Cyan",
  future: "Graphite",
  // Old category/group style for Future Parts; resolves to Graphite.
  futureCat: "Graphite"
};

// End of colors.js
//-----------------

registerHelp({
  id: "colors", title: "Colors and hierarchy rules", order: 45,
  paragraphs: ["Colors are editable in Outline Edit Mode. The picker shows a swatch for each available scheme and filters colors already used by other root branches."],
  items: ["Root must have a color and wins conflicts. Duplicate colors between branches resolve to No Color.", "A branch color is inherited by descendants. No Color branches are hidden outside Outline.", "Legacy color names are mapped to the current palette when old data is loaded."]
});
