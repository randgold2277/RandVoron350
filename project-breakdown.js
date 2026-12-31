function trackerSortControl(key) {
  const options = key ? [[key === "cost" ? "highest" : key + "-high", "Highest"], [key === "cost" ? "lowest" : key + "-low", "Lowest"]] : [["category", "Category"], ["alphabetical", "Alphabetical"]];
  const select = h("select", { "aria-label": key ? "Sort " + trackerDefinition(key).label : "Sort categories" });
  const active = options.some(function (item) { return item[0] === trackerSettings().sort; });
  const placeholder = h("option", { value: "", text: "Sort by" });
  placeholder.selected = !active;
  placeholder.disabled = true;
  select.appendChild(placeholder);
  options.forEach(function (item) {
    const option = h("option", { value: item[0], text: item[1] });
    option.selected = trackerSettings().sort === item[0];
    select.appendChild(option);
  });
  select.onchange = function () { trackerSettings().sort = select.value; persist(); render(); };
  return h("label", { class: "tracker-sort-bubble" }, [h("span", { text: "Sort by" }), select]);
}

function trackerOption(key, option, label) {
  const settings = trackerSettings();
  return trackerToggle(key, label, settings[option][key] !== false, function (checked) {
    settings[option][key] = checked;
    persist(); render();
  });
}

function trackerColumnSettings(key) {
  const settings = trackerSettings();
  const definition = trackerDefinition(key);
  const box = h("div", { class: "tracker-column-settings" });
  const name = h("input", { type: "text", value: definition.label, "aria-label": definition.label + " name", "data-tracker-name": key });
  name.onchange = function () {
    const value = name.value.trim();
    if (value) settings.names[key] = value;
    else delete settings.names[key];
    persist(); render();
  };
  box.appendChild(labeled("Name", name));
  if (key === "cost" || key === "shipping") {
    const currency = h("select", { "aria-label": key === "cost" ? "Currency" : "Shipping currency" });
    if (key === "shipping") {
      const same = h("option", { value: "same", text: "Same as Cost (" + settings.currency + ")" });
      same.selected = !settings.shippingCurrency;
      currency.appendChild(same);
    }
    TRACKER_CURRENCIES.forEach(function (entry) {
      const option = h("option", { value: entry[0], text: entry[0] + " - " + entry[1] + " (" + entry[2] + ")" });
      option.selected = entry[0] === trackerUnit(key) && (key === "cost" || Boolean(settings.shippingCurrency));
      currency.appendChild(option);
    });
    currency.onchange = function () {
      if (key === "cost") {
        if (settings.currency !== currency.value && settings.shippingCurrency && settings.shippingCurrency !== currency.value) settings.shippingRate = null;
        settings.currency = currency.value;
      } else {
        const next = currency.value === "same" ? null : currency.value;
        if (settings.shippingCurrency !== next) settings.shippingRate = null;
        settings.shippingCurrency = next;
      }
      persist(); render();
    };
    box.appendChild(labeled("Currency / unit", currency));
    if (key === "shipping" && trackerUnit("shipping") !== trackerUnit("cost")) {
      const rate = h("input", { type: "number", min: "0.000001", step: "any", placeholder: "Set conversion rate", "aria-label": "Shipping exchange rate" });
      if (settings.shippingRate !== null) rate.value = String(settings.shippingRate);
      rate.onchange = function () { const value = trackerNumber(rate.value); settings.shippingRate = value > 0 ? value : null; persist(); render(); };
      box.appendChild(labeled("1 " + trackerUnit("shipping") + " = ? " + trackerUnit("cost"), rate));
      box.appendChild(h("p", { class: "muted", text: "Shipping is included in Cost only after a conversion rate is set." }));
    }
  } else if (key === "time") {
    const unit = h("select", { "aria-label": definition.label + " unit" });
    ["hours", "minutes", "days", "weeks"].forEach(function (entry) {
      const option = h("option", { value: entry, text: entry[0].toUpperCase() + entry.slice(1) });
      option.selected = trackerUnit(key) === entry;
      unit.appendChild(option);
    });
    unit.onchange = function () { settings.units[key] = unit.value; persist(); render(); };
    box.appendChild(labeled("Unit", unit));
  } else {
    const unit = h("input", { type: "text", value: trackerUnit(key), "aria-label": definition.label + " unit" });
    unit.onchange = function () {
      const value = unit.value.trim();
      if (key.startsWith("custom_")) settings.custom.find(function (item) { return item.key === key; }).unit = value;
      else settings.units[key] = value;
      persist(); render();
    };
    box.appendChild(labeled("Unit", unit));
  }
  const goal = h("input", { type: "number", min: "0", step: key === "parts" ? "1" : "0.01", "aria-label": key === "cost" ? "Total budget goal" : definition.label + " goal" });
  const currentGoal = trackerGoal(key);
  if (currentGoal !== null) goal.value = String(key === "time" ? Number((currentGoal / trackerTimeFactor(trackerUnit(key))).toFixed(4)) : currentGoal);
  goal.onchange = function () {
    const value = trackerNumber(goal.value, key === "parts");
    setTrackerGoal(key, key === "time" && value !== null ? value * trackerTimeFactor(trackerUnit(key)) : value);
    render();
  };
  box.appendChild(labeled(key === "cost" ? "Budget goal" : "Goal", goal));
  const switches = h("div", { class: "tracker-column-switches" }, [
    trackerOption(key, "visible", "On / off"),
    trackerOption(key, "top", "Show in top"),
    trackerOption(key, "chart", "Show in chart")
  ]);
  box.appendChild(switches);
  if (key === "cost") box.appendChild(h("p", { class: "muted", text: "Cost includes shipping. Enter item cost here; shipping is entered separately. Changing currency relabels amounts." }));
  if (key === "shipping") box.appendChild(h("p", { class: "muted", text: "Shipping is tracked separately and added to Cost. Changing currency relabels amounts." }));
  box.appendChild(h("button", {
    class: "danger tracker-remove", text: "Remove tracker",
    "aria-label": "Remove " + definition.label + " tracker",
    onclick: function () { requestTrackerRemoval(key); }
  }));
  return box;
}

function trackerColumnHeader(key, editable) {
  const header = h("div", { class: "tracker-column-header" });
  if (key) header.appendChild(h("span", { class: "tracker-column-name", text: key === "cost" && (editable || shippingSeparate("chart")) ? trackerDefinition("cost").label + " / " + trackerDefinition("shipping").label : trackerDefinition(key).label }));
  else header.appendChild(h("span", { class: "tracker-column-name", text: "Category / Part" }));
  if (editable) {
    header.appendChild(trackerSortControl(key));
    if (key === "cost") header.appendChild(trackerSortControl("shipping"));
  }
  if (editable && key) {
    header.appendChild(trackerColumnSettings(key));
    if (key === "cost") {
      header.appendChild(h("span", { class: "tracker-column-name tracker-shipping-settings", text: trackerDefinition("shipping").label + " settings" }));
      header.appendChild(trackerColumnSettings("shipping"));
    }
  }
  return header;
}

function trackerChartColumns(editable) {
  return (editable ? allTrackers() : chartTrackers()).filter(function (tracker) { return tracker.key !== "shipping"; });
}

function addCustomTracker() {
  const key = "custom_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  trackerSettings().custom.push({ key: key, name: "Custom tracker", unit: "" });
  persist(); render();
  requestAnimationFrame(function () {
    const input = document.querySelector('[data-tracker-name="' + key + '"]');
    if (input) { input.focus(); input.select(); }
  });
}

function requestTrackerRemoval(key) {
  if (mode !== "edit" || !isEditUnlocked()) return;
  const name = trackerDefinition(key).label;
  const message = key === "cost"
    ? "Remove Cost and Shipping? Their recorded values and goals will be removed from every category."
    : "Remove " + name + "? Its recorded values and settings will be removed from every category.";
  openOutlineConfirm("Remove Tracker", message, function () { removeTracker(key); render(); });
}

function trackerRow(node, editable, columns, visible) {
  const row = h("div", { class: "tracker-row" });
  const title = h("div", { class: "tracker-row-title" }, [
    h("button", { class: "tracker-row-link", text: node.title, onclick: function () { navigateTo(node.id, node.id === "ROOT", editable ? "edit" : "view", false); } })
  ]);
  const path = trackerPath(node);
  if (path.length) title.appendChild(h("span", { class: "muted", text: path.join(" / ") }));
  row.appendChild(title);
  columns.forEach(function (tracker) {
    const cell = h("div", { class: "tracker-row-value" });
    const value = trackerOwn(node, tracker.key);
    if (!visible.some(function (item) { return item.key === tracker.key; })) {
      cell.appendChild(h("span", { class: "muted", text: "Hidden" }));
    } else if (tracker.key === "cost" && shippingSeparate("chart")) {
      const cost = trackerBaseOwn(node, "cost");
      const shipping = trackerBaseOwn(node, "shipping");
      if (editable) {
        const costField = h("div", { class: "tracker-paired-field" }, [h("span", { text: tracker.label }), trackerInput(node, "cost", render, tracker.label + " for " + node.title)]);
        if (cost !== null) costField.appendChild(trackerClear(node, "cost", render));
        const shipField = h("div", { class: "tracker-paired-field" }, [h("span", { text: trackerDefinition("shipping").label }), trackerInput(node, "shipping", render, trackerDefinition("shipping").label + " for " + node.title)]);
        if (shipping !== null) shipField.appendChild(trackerClear(node, "shipping", render));
        cell.appendChild(costField); cell.appendChild(shipField);
      } else {
        cell.appendChild(h("span", { text: tracker.label + ": " + (cost === null ? "—" : formatTracker("cost", cost)) }));
        cell.appendChild(h("span", { text: trackerDefinition("shipping").label + ": " + (shipping === null ? "—" : formatTracker("shipping", shipping)) }));
      }
      if (shipping !== null && cost !== null) cell.appendChild(h("span", { class: "tracker-cost-hint", text: "Total: " + formatTracker("cost", value) }));
    } else if (editable) {
      cell.appendChild(trackerInput(node, tracker.key, render, tracker.label + " for " + node.title));
      if (trackerBaseOwn(node, tracker.key) !== null) cell.appendChild(trackerClear(node, tracker.key, render));
      if (tracker.key === "cost" && trackerBaseOwn(node, "shipping") !== null) {
        cell.appendChild(h("span", { class: "tracker-cost-hint", text: "Total incl. shipping: " + formatTracker("cost", value) }));
      }
    } else {
      cell.appendChild(h("span", { text: value === null ? "—" : formatTracker(tracker.key, value) }));
    }
    row.appendChild(cell);
  });
  return row;
}

function trackerChartTotals(columns, visible) {
  const row = h("div", { class: "tracker-row tracker-totals-row" }, [h("strong", { text: "Totals" })]);
  columns.forEach(function (tracker) {
    const shown = visible.some(function (item) { return item.key === tracker.key; });
    if (shown && tracker.key === "cost" && shippingSeparate("chart")) {
      row.appendChild(h("div", { class: "tracker-paired-total" }, [
        h("strong", { text: tracker.label + ": " + formatTracker("cost", trackerBaseTotal("cost")) }),
        h("strong", { text: trackerDefinition("shipping").label + ": " + formatTracker("shipping", trackerTotal("shipping")) }),
        h("span", { text: "Total: " + formatTracker("cost", trackerTotal("cost")) })
      ]));
    } else row.appendChild(h("strong", { text: shown ? formatTracker(tracker.key, trackerTotal(tracker.key)) : "—" }));
  });
  return row;
}

function trackerVisibilityControls() {
  const wrap = h("div", { class: "tracker-visibility" }, [h("span", { text: "Trackers" })]);
  allTrackers().forEach(function (tracker) {
    wrap.appendChild(trackerToggle(tracker.key, tracker.label, trackerSettings().visible[tracker.key] !== false, function (checked) {
      trackerSettings().visible[tracker.key] = checked;
      persist(); render();
    }));
  });
  return wrap;
}

function trackerBreakdownPanel(key) {
  const definition = trackerDefinition(key);
  const total = trackerTotal(key);
  const separate = key === "cost" && shippingSeparate();
  const goal = trackerGoal(key);
  const details = h("details", { class: "card-box tracker-budget tracker-breakdown-panel" + (breakdownMetric === key ? " selected" : ""), open: true });
  const summary = h("summary", { class: "tracker-breakdown-bubble" }, [
    h("span", { text: definition.label + " breakdown" }),
    h("span", { text: formatTracker(key, total) })
  ]);
  details.appendChild(summary);
  details.appendChild(h("h3", { text: key === "cost" ? "Spent vs Budgeted" : definition.label + " vs Goal" }));
  if (key === "cost" && !separate) details.appendChild(h("p", { class: "muted", text: "Includes recorded shipping." }));
  if (key === "cost" && shippingRateMissing()) details.appendChild(h("p", { class: "muted", text: "Set a shipping exchange rate to include shipping in Cost." }));
  const values = h("div", { class: "tracker-budget-values" }, [
    h("div", { class: "tracker-budget-value" }, [h("span", { text: key === "cost" ? "Spent" : "Recorded" }), h("strong", { text: formatTracker(key, separate ? trackerBaseTotal("cost") : total) })])
  ]);
  if (separate) {
    const shipping = h("div", { class: "tracker-budget-value" }, [h("span", { text: trackerDefinition("shipping").label }), h("strong", { text: formatTracker("shipping", trackerTotal("shipping")) })]);
    if (trackerGoal("shipping") !== null) shipping.appendChild(h("span", { class: "muted", text: "Goal: " + formatTracker("shipping", trackerGoal("shipping")) }));
    values.appendChild(shipping);
  }
  values.appendChild(h("span", { class: "tracker-budget-versus", text: "vs", "aria-hidden": "true" }));
  values.appendChild(h("div", { class: "tracker-budget-value" }, [h("span", { text: key === "cost" ? "Budgeted" : "Goal" }), h("strong", { text: goal === null ? "Not Set" : formatTracker(key, goal) })]));
  details.appendChild(values);
  if (goal !== null) {
    const percent = trackerProgress(total, goal);
    const progress = h("div", { class: "tracker-budget-progress", role: "progressbar", "aria-label": definition.label + " goal used", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(percent)) });
    progress.appendChild(h("span", { style: "width:" + percent + "%" }));
    details.appendChild(progress);
    const remaining = goal - total;
    details.appendChild(h("p", { class: "tracker-budget-remaining" + (remaining < 0 ? " over" : ""), text: (remaining < 0 ? formatTracker(key, -remaining) + " over goal" : formatTracker(key, remaining) + " remaining") }));
  } else {
    details.appendChild(h("p", { class: "muted", text: "No goal set." }));
  }
  return details;
}

function renderBreakdown() {
  const editable = mode === "edit" && isEditUnlocked();
  const wrap = h("div", { class: "overview-wrap tracker-breakdown" });
  wrap.appendChild(h("div", { class: "tracker-page-title" }, [
    h("h1", { text: "Project Breakdown" }),
    h("p", { class: "muted", text: "Only entries with a recorded value are shown; an entered 0 is included." })
  ]));
  const list = h("div", { class: "card-box tracker-list" });
  const listHeading = h("div", { class: "tracker-list-heading" }, [h("h2", { text: "Recorded values" })]);
  if (editable) {
    const add = h("div", { class: "tracker-add-options" }, [h("button", { class: "primary tracker-add", text: "Add tracker", onclick: addCustomTracker })]);
    TRACKERS.forEach(function (tracker) {
      if (trackerSettings().removed.includes(tracker.key) && (tracker.key !== "shipping" || !trackerSettings().removed.includes("cost"))) {
        add.appendChild(h("button", { text: "Restore " + tracker.label, onclick: function () { restoreTracker(tracker.key); render(); } }));
      }
    });
    listHeading.appendChild(add);
  }
  list.appendChild(listHeading);
  const visible = chartTrackers();
  const columns = trackerChartColumns(editable);
  const rows = trackerRows();
  if (rows.length) listHeading.appendChild(h("span", { class: "muted", text: rows.length + (rows.length === 1 ? " entry" : " entries") }));
  list.style.setProperty("--tracker-columns", String(columns.length));
  list.style.setProperty("--tracker-column-min", editable ? "210px" : "115px");
  const header = h("div", { class: "tracker-row tracker-row-header" }, [trackerColumnHeader(null, editable)]);
  columns.forEach(function (tracker) { header.appendChild(trackerColumnHeader(tracker.key, editable)); });
  list.appendChild(header);
  if (columns.length) list.appendChild(trackerChartTotals(columns, visible));
  if (!visible.length) {
    list.appendChild(h("p", { class: "muted", text: editable ? "All chart trackers are off. Turn on a tracker above to show recorded values." : "No trackers are shown in the chart. Enter Edit Mode to turn them on." }));
  } else if (!rows.length) {
    list.appendChild(h("p", { class: "muted", text: "No values recorded yet. Add values on a category or part in Edit Mode." }));
  } else {
    let previousCategory = null;
    rows.forEach(function (node) {
      if (trackerSettings().sort === "category") {
        const category = trackerCategory(node);
        if (category !== previousCategory) {
          list.appendChild(h("h3", { class: "tracker-category-heading", text: category }));
          previousCategory = category;
        }
      }
      const row = trackerRow(node, editable, columns, visible);
      if (editable) columns.forEach(function (tracker, index) {
        if (!visible.some(function (item) { return item.key === tracker.key; })) row.children[index + 1].classList.add("tracker-column-off");
      });
      list.appendChild(row);
    });
  }
  wrap.appendChild(list);
  const panels = h("div", { class: "tracker-breakdowns" });
  enabledTrackers().filter(function (tracker) { return tracker.key !== "shipping"; }).forEach(function (tracker) { panels.appendChild(trackerBreakdownPanel(tracker.key)); });
  if (panels.childElementCount) wrap.appendChild(panels);
  return wrap;
}

registerHelp({
  id: "trackers", title: "Trackers and Project Breakdown", order: 50,
  paragraphs: ["Click a tracker bubble in View Mode or the rotating top tracker to open Project Breakdown. Cost and Shipping are the default trackers; other trackers can be added manually."],
  items: ["The chart shows recorded values, including explicit zeroes. Empty values are not listed. Parents total their own values plus descendants; the chart lists direct recorded entries.", "Cost and Shipping share a column. When Shipping is shown separately, Cost shows item cost and Shipping shows its own amount; when hidden, Shipping is included in Cost. Cards show combined Cost only.", "The top Cost slide uses spent & shipping | budget syntax. Other trackers show total | goal. Progress bars use the current tracker’s goal; no goal means an empty bar.", "The header tracker bar has four automatic detail levels: full description, Cost/item values and goal, compact whole values, and a value-only minimum. The same level rules support every enabled built-in and custom tracker, preserving its name/unit at the available detail level.", "In Edit Mode, each chart column exposes name, unit, goal, on/off, top display, and chart display controls. Sort controls sit above columns. Add tracker creates a custom tracker; Remove tracker confirms before deleting values and settings.", "Units precede amounts, for example dd0. Currency uses locale formatting with the currency before the amount. Changing currency relabels values; it does not convert them. Shipping can use its own currency with a manual exchange rate into Cost.", "Removing Cost also removes Shipping because they are linked. Restore controls appear in Edit Mode for removed built-in trackers."],
  links: [{ id: "editing", label: "Editing a category" }, { id: "storage", label: "Saving and portability" }]
});
