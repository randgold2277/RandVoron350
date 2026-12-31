const TRACKERS = [
  { key: "cost", field: "price", label: "Cost", short: "Cost" },
  { key: "shipping", field: "shipping", label: "Shipping", short: "Shipping" }
];

const OPTIONAL_TRACKERS = [
  { key: "time", field: "timeHours", label: "Time spent", short: "Time" },
  { key: "parts", field: "parts", label: "Total parts", short: "Parts" }
];

const TRACKER_CURRENCIES = [
  ["USD", "US Dollar", "$"], ["EUR", "Euro", "€"], ["GBP", "British Pound", "£"],
  ["CAD", "Canadian Dollar", "CA$"], ["AUD", "Australian Dollar", "A$"],
  ["NZD", "New Zealand Dollar", "NZ$"], ["JPY", "Japanese Yen", "¥"],
  ["CHF", "Swiss Franc", "CHF"], ["CNY", "Chinese Yuan", "CN¥"],
  ["INR", "Indian Rupee", "₹"], ["KRW", "South Korean Won", "₩"],
  ["MXN", "Mexican Peso", "MX$"], ["BRL", "Brazilian Real", "R$"],
  ["SEK", "Swedish Krona", "kr"], ["NOK", "Norwegian Krone", "kr"],
  ["DKK", "Danish Krone", "kr"], ["ZAR", "South African Rand", "R"]
];

function trackerNumber(value, integer) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return integer ? Math.floor(number) : number;
}

function normalizeTrackerSettings(value) {
  const source = value || {};
  const visible = source.visible || {};
  const top = source.top || {};
  const chart = source.chart || {};
  const names = source.names || {};
  const units = source.units || {};
  const goals = source.goals || {};
  const added = Array.isArray(source.added) ? source.added.filter(function (key) { return OPTIONAL_TRACKERS.some(function (item) { return item.key === key; }); }) : [];
  const removed = Array.isArray(source.removed) ? source.removed.filter(function (key) { return TRACKERS.some(function (item) { return item.key === key; }); }) : [];
  const custom = (Array.isArray(source.custom) ? source.custom : []).filter(function (item) {
    return item && /^custom_[a-z0-9_]+$/i.test(item.key);
  }).filter(function (item, index, list) { return list.findIndex(function (entry) { return entry.key === item.key; }) === index; });
  return {
    currency: TRACKER_CURRENCIES.some(function (item) { return item[0] === source.currency; }) ? source.currency : "USD",
    shippingCurrency: TRACKER_CURRENCIES.some(function (item) { return item[0] === source.shippingCurrency; }) ? source.shippingCurrency : null,
    shippingRate: trackerNumber(source.shippingRate),
    budget: trackerNumber(source.budget),
    added: Array.from(new Set(added)),
    removed: Array.from(new Set(removed)),
    visible: Object.assign({ cost: true, shipping: true, time: true, parts: true }, visible),
    top: Object.assign({ cost: true, shipping: true, time: true, parts: true }, top),
    chart: Object.assign({ cost: true, shipping: true, time: true, parts: true }, chart),
    names: names,
    units: Object.assign({ time: "hours", parts: "parts" }, units),
    goals: goals,
    custom: custom.map(function (item) { return { key: item.key, name: String(item.name || "").trim(), unit: String(item.unit || "").trim() }; }),
    sort: typeof source.sort === "string" && (["highest", "lowest", "category", "alphabetical"].includes(source.sort) || /^(shipping|time|parts|custom_[a-z0-9_]+)-(high|low)$/i.test(source.sort)) ? source.sort : "highest"
  };
}

function trackerSettings() {
  if (!state.trackerSettings) state.trackerSettings = normalizeTrackerSettings();
  return state.trackerSettings;
}

function trackerDefinition(key) {
  const base = TRACKERS.concat(OPTIONAL_TRACKERS).find(function (item) { return item.key === key; });
  const settings = trackerSettings();
  const custom = settings.custom.find(function (item) { return item.key === key; });
  if (!base && !custom) return TRACKERS[0];
  const label = String(settings.names[key] || (custom && custom.name) || (base && base.label) || "Custom tracker").trim();
  return { key: key, field: base ? base.field : key, label: label, short: settings.names[key] || (custom && custom.name) || (base && base.short) || label };
}

function allTrackers() {
  const settings = trackerSettings();
  const optional = OPTIONAL_TRACKERS.filter(function (item) { return settings.added.includes(item.key); });
  return TRACKERS.filter(function (item) { return !settings.removed.includes(item.key); }).concat(optional, settings.custom).map(function (item) { return trackerDefinition(item.key); });
}

function enabledTrackers() {
  const visible = trackerSettings().visible;
  return allTrackers().filter(function (item) {
    return visible[item.key] !== false && (item.key !== "shipping" || visible.cost !== false);
  });
}

function topTrackers() {
  return enabledTrackers().filter(function (item) { return item.key !== "shipping" && trackerSettings().top[item.key] !== false; });
}

function chartTrackers() {
  return enabledTrackers().filter(function (item) {
    return trackerSettings().chart[item.key] !== false && (item.key !== "shipping" || trackerSettings().chart.cost !== false);
  });
}

function shippingSeparate(surface) {
  const settings = trackerSettings();
  return settings.visible.cost !== false && settings.visible.shipping !== false &&
    (surface === "top" ? settings.top.cost !== false && settings.top.shipping !== false :
      (surface === "chart" ? settings.chart.cost !== false && settings.chart.shipping !== false : true));
}

function trackerUnit(key) {
  const settings = trackerSettings();
  if (key === "cost") return settings.currency;
  if (key === "shipping") return settings.shippingCurrency || settings.currency;
  const custom = settings.custom.find(function (item) { return item.key === key; });
  return String((custom && custom.unit) || settings.units[key] || (key === "time" ? "hours" : (key === "parts" ? "parts" : ""))).trim();
}

function trackerGoal(key) {
  return trackerNumber(key === "cost" ? trackerSettings().budget : trackerSettings().goals[key], key === "parts");
}

function trackerProgress(total, goal) {
  return goal ? Math.min(100, total / goal * 100) : (total && goal === 0 ? 100 : 0);
}

function shippingConversionRate() {
  const settings = trackerSettings();
  if (trackerUnit("shipping") === trackerUnit("cost")) return 1;
  return settings.shippingRate > 0 ? settings.shippingRate : null;
}

function shippingRateMissing() {
  return shippingConversionRate() === null && state.nodes.some(function (node) {
    return trackerBaseOwn(node, "shipping") > 0;
  });
}

function setTrackerGoal(key, value) {
  if (key === "cost") trackerSettings().budget = trackerNumber(value);
  else trackerSettings().goals[key] = trackerNumber(value, key === "parts");
  persist();
}

function trackerTimeFactor(unit) {
  return ({ hours: 1, minutes: 1 / 60, days: 24, weeks: 168 })[unit] || 1;
}

function trackerDisplayNumber(node, key) {
  const value = trackerBaseOwn(node, key);
  return value === null ? null : (key === "time" ? value / trackerTimeFactor(trackerUnit(key)) : value);
}

function setTrackerInput(node, key, value) {
  const parsed = trackerNumber(value, key === "parts");
  setTrackerValue(node, key, parsed === null || key !== "time" ? parsed : parsed * trackerTimeFactor(trackerUnit(key)));
}

function trackerBaseOwn(node, key) {
  if (!node) return null;
  const field = trackerDefinition(key).field;
  return trackerNumber(key.startsWith("custom_") ? (node.trackerValues || {})[field] : node[field], key === "parts");
}

function trackerBaseTotal(key) {
  return state.nodes.reduce(function (sum, node) { return sum + (trackerBaseOwn(node, key) || 0); }, 0);
}

function trackerOwn(node, key) {
  const own = trackerBaseOwn(node, key);
  if (key !== "cost") return own;
  const shipping = trackerBaseOwn(node, "shipping");
  const rate = shippingConversionRate();
  if (shipping === null || rate === null) return own;
  return (own || 0) + shipping * rate;
}

function trackerHasValue(node, key) {
  return trackerOwn(node, key) !== null;
}

function trackerValue(node, key, nodes) {
  if (!node) return 0;
  const list = node.id === "ROOT" ? (nodes || state.nodes) : [node].concat(descendantsOf(node.id, nodes));
  return list.reduce(function (sum, item) { return sum + (trackerOwn(item, key) || 0); }, 0);
}

function trackerTotal(key) {
  return state.nodes.reduce(function (sum, node) { return sum + (trackerOwn(node, key) || 0); }, 0);
}

function setTrackerValue(node, key, value) {
  const field = trackerDefinition(key).field;
  if (key.startsWith("custom_")) {
    if (!node.trackerValues) node.trackerValues = {};
    node.trackerValues[field] = trackerNumber(value);
  } else node[field] = trackerNumber(value, key === "parts");
  persist();
}

function removeTracker(key) {
  const settings = trackerSettings();
  if (!allTrackers().some(function (tracker) { return tracker.key === key; })) return;
  const keys = key === "cost" ? ["cost", "shipping"] : [key];
  keys.forEach(function (item) {
    const definition = trackerDefinition(item);
    if (TRACKERS.some(function (tracker) { return tracker.key === item; })) {
      if (!settings.removed.includes(item)) settings.removed.push(item);
    } else {
      settings.added = settings.added.filter(function (entry) { return entry !== item; });
      settings.custom = settings.custom.filter(function (entry) { return entry.key !== item; });
    }
    state.nodes.forEach(function (node) {
      if (item.startsWith("custom_")) {
        if (node.trackerValues) delete node.trackerValues[item];
      } else delete node[definition.field];
    });
    ["visible", "top", "chart", "names", "units", "goals"].forEach(function (group) { delete settings[group][item]; });
    if (item === "cost") settings.budget = null;
    if (item === "shipping") { settings.shippingCurrency = null; settings.shippingRate = null; }
    if (settings.sort === (item === "cost" ? "highest" : item + "-high") || settings.sort === (item === "cost" ? "lowest" : item + "-low")) settings.sort = "alphabetical";
  });
  persist();
}

function restoreTracker(key) {
  const settings = trackerSettings();
  if (!TRACKERS.some(function (item) { return item.key === key; })) return;
  if (key === "shipping" && settings.removed.includes("cost")) restoreTracker("cost");
  settings.removed = settings.removed.filter(function (item) { return item !== key; });
  ["visible", "top", "chart"].forEach(function (group) { settings[group][key] = true; });
  persist();
}

function trackerMoney(value, key) {
  const currency = trackerUnit(key || "cost");
  const parts = new Intl.NumberFormat(undefined, { style: "currency", currency: currency }).formatToParts(value || 0);
  const unit = parts.find(function (part) { return part.type === "currency"; });
  const minus = parts.some(function (part) { return part.type === "minusSign"; }) ? "-" : "";
  const amount = parts.filter(function (part) { return part.type !== "currency" && part.type !== "minusSign" && part.type !== "literal"; }).map(function (part) { return part.value; }).join("");
  return minus + (unit ? trackerWithUnit(unit.value, amount, true) : amount);
}

function trackerWithUnit(unit, amount, currency) {
  if (!unit) return String(amount);
  const separator = currency ? (/^[A-Za-z]+$/.test(unit) ? " " : "") : (unit.length <= 2 && !/\s/.test(unit) ? "" : " ");
  return unit + separator + amount;
}

function formatTracker(key, value) {
  if (key === "cost" || key === "shipping") return trackerMoney(value, key);
  if (key !== "time") {
    const unit = trackerUnit(key);
    const prefix = key === "parts" && unit === "parts" && value === 1 ? "part" : unit;
    return trackerWithUnit(prefix, (value || 0).toLocaleString());
  }
  if (trackerUnit(key) !== "hours") {
    const unit = trackerUnit(key);
    const converted = (value || 0) / trackerTimeFactor(unit);
    const prefix = ({ minutes: "min", days: "days", weeks: "weeks" })[unit] || unit;
    return trackerWithUnit(prefix, Number(converted.toFixed(2)).toLocaleString());
  }
  const totalMinutes = Math.round((value || 0) * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? trackerWithUnit("h", hours.toLocaleString()) + (minutes ? " " + trackerWithUnit("m", minutes) : "") : trackerWithUnit("m", minutes);
}

function trackerSummary(key) {
  const total = trackerTotal(key);
  if (key === "cost") {
    const name = trackerSettings().names.cost ? trackerDefinition(key).short + ": " : "";
    const separate = shippingSeparate("top");
    const spent = separate ? trackerBaseTotal("cost") : total;
    const shippingLabel = trackerSettings().names.shipping ? trackerDefinition("shipping").short : "shipping";
    return name + formatTracker(key, spent) + " spent" +
      (separate ? " & " + formatTracker("shipping", trackerTotal("shipping")) + " " + shippingLabel : "") +
      " | " + (trackerGoal(key) === null ? "Budget Not Set" : formatTracker(key, trackerGoal(key)) + " budget") +
      (shippingRateMissing() ? " (shipping rate needed)" : "");
  }
  const goal = trackerGoal(key);
  return trackerDefinition(key).short + ": " + formatTracker(key, total) + " total | " +
    (goal === null ? "Goal Not Set" : formatTracker(key, goal) + " goal");
}

function trackerCompactSummary(key, level) {
  if (level === 0) return trackerSummary(key);
  const definition = trackerDefinition(key);
  const total = trackerTotal(key);
  const goal = trackerGoal(key);
  if (key !== "cost") {
    const current = formatTracker(key, total);
    if (level === 3) return current;
    const target = goal === null ? "Not Set" : formatTracker(key, goal);
    if (level === 2) return current + " | " + target;
    return definition.short + " " + current + " | " + (goal === null ? "Not Set" : target);
  }
  const separate = shippingSeparate("top");
  const cost = separate ? trackerBaseTotal("cost") : total;
  const shipping = trackerTotal("shipping");
  const currentMoney = level >= 2 ? trackerMoney(Math.round(cost), "cost") : formatTracker("cost", cost);
  const shippingMoney = level >= 2 ? trackerMoney(Math.round(shipping), "shipping") : formatTracker("shipping", shipping);
  const conversionRate = shippingConversionRate();
  const fullTotal = cost + (separate && conversionRate !== null ? shipping * conversionRate : 0);
  if (level === 3) return level >= 2 ? trackerMoney(Math.round(fullTotal), "cost") : formatTracker("cost", fullTotal);
  const target = goal === null ? "Not Set" : (level >= 2 ? trackerMoney(Math.round(goal), "cost") : formatTracker("cost", goal));
  return currentMoney + (separate ? " & " + shippingMoney : "") + " | " + target;
}

function trackerPath(node) {
  const parts = [];
  let current = node && node.parent ? byId(node.parent) : null;
  const seen = new Set();
  while (current && current.id !== "ROOT" && !seen.has(current.id)) {
    seen.add(current.id);
    parts.unshift(current.title);
    current = current.parent ? byId(current.parent) : null;
  }
  return parts;
}

function trackerCategory(node) {
  return trackerPath(node)[0] || (node.id === "ROOT" ? "Project" : node.title);
}

function sortTrackerRows(rows, sort) {
  const alphabetical = function (a, b) { return a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true }); };
  const path = function (node) { return trackerPath(node).concat(node.title).join(" / "); };
  if (sort === "category") return rows.slice().sort(function (a, b) { return path(a).localeCompare(path(b), undefined, { sensitivity: "base", numeric: true }); });
  if (sort === "alphabetical") return rows.slice().sort(alphabetical);
  const key = sort === "highest" || sort === "lowest" ? "cost" : sort.replace(/-(high|low)$/, "");
  const ascending = sort === "lowest" || sort.endsWith("-low");
  return rows.slice().sort(function (a, b) {
    const av = trackerOwn(a, key), bv = trackerOwn(b, key);
    if (av === null && bv !== null) return 1;
    if (bv === null && av !== null) return -1;
    if (av !== bv) return ascending ? av - bv : bv - av;
    return alphabetical(a, b);
  });
}

function trackerRows() {
  const visible = chartTrackers();
  const sort = trackerSettings().sort;
  const key = sort === "highest" || sort === "lowest" ? "cost" : sort.replace(/-(high|low)$/, "");
  const sortable = ["category", "alphabetical"].includes(sort) || visible.some(function (tracker) { return tracker.key === key; });
  return sortTrackerRows(state.nodes.filter(function (node) {
    return visible.some(function (tracker) { return trackerHasValue(node, tracker.key); });
  }), sortable ? sort : "alphabetical");
}
