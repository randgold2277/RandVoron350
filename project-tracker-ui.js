let trackerSummaryIndex = 0;
let trackerSummaryTimer = null;
let trackerSummaryCurrent = "cost";

function trackerSummaryButton() {
  const button = h("button", { class: "tracker-summary-button", title: "Open project breakdown", "aria-label": "Open project breakdown" });
  button.appendChild(h("span", { class: "tracker-summary-labels" }, [h("span", { class: "tracker-summary-text" })]));
  const progress = h("span", { class: "tracker-summary-progress", "aria-hidden": "true" }, [h("span")]);
  button.appendChild(progress);
  button.onclick = function () { openBreakdown(trackerSummaryCurrent); };
  return button;
}

function refreshTrackerSummary() {
  const button = document.querySelector(".tracker-summary-button");
  if (!button) return;
  const visible = topTrackers();
  trackerSummaryCurrent = visible.length ? visible[trackerSummaryIndex % visible.length].key : "cost";
  const level = summaryPillLod(button);
  button.querySelector(".tracker-summary-text").textContent = visible.length ? trackerCompactSummary(trackerSummaryCurrent, level) : "Project Breakdown";
  const labels = button.querySelector(".tracker-summary-labels");
  labels.querySelectorAll(".tracker-summary-measure").forEach(function (item) { item.remove(); });
  (visible.length ? visible.map(function (tracker) { return trackerSummary(tracker.key); }) : ["Project Breakdown"]).forEach(function (text) {
    labels.appendChild(h("span", { class: "tracker-summary-measure", "aria-hidden": "true", "data-text": text }));
  });
  const progress = button.querySelector(".tracker-summary-progress");
  progress.hidden = !visible.length;
  const goal = trackerGoal(trackerSummaryCurrent);
  const total = trackerTotal(trackerSummaryCurrent);
  const percent = trackerProgress(total, goal);
  progress.firstChild.style.width = percent + "%";
}

function summaryPillLod(button) {
  const pill = button.closest("#summaryPill");
  if (pill && getComputedStyle(pill).position === "static") return 0;
  const rect = pill ? pill.getBoundingClientRect() : null;
  const available = rect ? Math.max(rect.width, button.getBoundingClientRect().width) : window.innerWidth;
  if (available >= 520) return 0;
  if (available >= 300) return 1;
  if (available >= 180) return 2;
  return 3;
}

function renderTrackerSummary(summary) {
  summary.appendChild(trackerSummaryButton());
  refreshTrackerSummary();
  requestAnimationFrame(function () {
    requestAnimationFrame(refreshTrackerSummary);
  });
  if (trackerSummaryTimer === null) {
    trackerSummaryTimer = window.setInterval(function () {
      if (topTrackers().length < 2) return;
      trackerSummaryIndex++;
      refreshTrackerSummary();
    }, 4000);
  }
  if (!window.trackerSummaryResizeObserver && typeof ResizeObserver === "function") {
    window.trackerSummaryResizeObserver = new ResizeObserver(function () {
      requestAnimationFrame(refreshTrackerSummary);
    });
    window.trackerSummaryResizeObserver.observe(summary);
  }
}

window.addEventListener("resize", function () {
  requestAnimationFrame(refreshTrackerSummary);
});

function trackerToggle(key, label, checked, change) {
  const name = key ? trackerDefinition(key).label : "";
  const input = h("input", { type: "checkbox", "aria-label": key && label !== name ? name + " " + label : label });
  input.checked = checked;
  input.onchange = function () { change(input.checked); };
  const track = h("span", { class: "bubble-switch-track", "aria-hidden": "true" });
  return h("div", { class: "tracker-toggle" }, [
    h("span", { text: label }),
    h("label", { class: "bubble-switch", title: label }, [input, track])
  ]);
}

function trackerInput(node, key, onChange, label) {
  const def = trackerDefinition(key);
  const input = h("input", {
    type: "number", min: "0", step: key === "parts" ? "1" : "0.01",
    placeholder: key === "cost" || key === "shipping" ? "0.00" : (key === "time" ? trackerUnit(key) : "0"),
    "aria-label": label || def.label + " for " + node.title
  });
  if (key === "time") input.title = trackerUnit(key) + " (for example, 1.5 hours = h1 m30)";
  if (key === "cost") input.title = "Item cost excluding shipping; shipping is added to the total.";
  const value = trackerDisplayNumber(node, key);
  input.value = value === null ? "" : String(Number(value.toFixed(4)));
  input.onchange = function () {
    setTrackerInput(node, key, input.value);
    if (onChange) onChange();
  };
  return input;
}

function trackerClear(node, key, onChange) {
  return h("button", {
    type: "button", class: "tracker-clear", text: "Clear",
    title: "Clear " + trackerDefinition(key).label.toLowerCase() + " for " + node.title,
    "aria-label": "Clear " + trackerDefinition(key).label.toLowerCase() + " for " + node.title,
    onclick: function () { setTrackerValue(node, key, null); if (onChange) onChange(); }
  });
}

function trackerBubbles(node, editable) {
  const wrap = h("div", { class: "tracker-bubbles" });
  enabledTrackers().forEach(function (tracker) {
    const key = tracker.key;
    if (key === "shipping") return;
    if (editable) {
      const field = h("div", { class: "tracker-edit-bubble" }, [
        h("span", { text: tracker.short }),
        key === "cost" ? trackerCardCostInput(node) : trackerInput(node, key, render)
      ]);
      if (key === "cost" && childrenOf(node.id).length && trackerValue(node, "cost") !== (trackerOwn(node, "cost") || 0)) {
        field.appendChild(h("span", { class: "tracker-cost-hint", text: "Total: " + formatTracker("cost", trackerValue(node, "cost")) }));
      }
      field.onclick = function (event) { event.stopPropagation(); };
      wrap.appendChild(field);
      return;
    }
    const button = h("button", {
      type: "button", class: "tracker-bubble",
      title: "Open project breakdown: " + tracker.label,
      "aria-label": tracker.label + ": " + formatTracker(key, trackerValue(node, key)) + ". Open project breakdown.",
      text: tracker.short + ": " + formatTracker(key, trackerValue(node, key)),
      onclick: function (event) { event.stopPropagation(); openBreakdown(key); }
    });
    wrap.appendChild(button);
  });
  return wrap;
}

function trackerCardCostInput(node) {
  const input = h("input", { type: "number", min: "0", step: "0.01", title: "Own cost including shipping; children are added to the total.", "aria-label": trackerDefinition("cost").label + " total for " + node.title });
  const value = trackerOwn(node, "cost");
  input.value = value === null ? "" : String(Number(value.toFixed(2)));
  input.onchange = function () {
    const entered = trackerNumber(input.value);
    const shipping = trackerBaseOwn(node, "shipping");
    const rate = shippingConversionRate();
    const converted = shipping !== null && rate !== null ? shipping * rate : 0;
    if (entered !== null && entered < converted) {
      input.setCustomValidity("Total cost cannot be less than recorded shipping.");
      input.reportValidity();
      return;
    }
    input.setCustomValidity("");
    if (entered === null) {
      setTrackerValue(node, "cost", null);
      if (shipping !== null) setTrackerValue(node, "shipping", null);
    } else setTrackerValue(node, "cost", entered - converted);
    render();
  };
  return input;
}

function trackerEditor(node) {
  const box = h("div", { class: "card-box tracker-editor" }, [h("h3", { text: "Project trackers" })]);
  const row = h("div", { class: "tracker-editor-fields" });
  enabledTrackers().forEach(function (tracker) {
    const field = h("div", { class: "tracker-editor-field" }, [
      labeled(tracker.label + (trackerUnit(tracker.key) ? " (" + trackerUnit(tracker.key) + ")" : ""), trackerInput(node, tracker.key, render))
    ]);
    if (trackerBaseOwn(node, tracker.key) !== null) field.appendChild(trackerClear(node, tracker.key, render));
    row.appendChild(field);
  });
  if (!row.childElementCount) row.appendChild(h("p", { class: "muted", text: "All trackers are off. Turn them on in Project Breakdown." }));
  box.appendChild(row);
  return box;
}

function renderOutlineModeSwitch() {
  const wrap = h("span", { class: "outline-mode-buttons" });
  wrap.appendChild(h("button", { class: "outline-mode-button" + (outlineViewMode === "twoPane" ? " primary" : ""), text: "Two-Pane", "aria-pressed": String(outlineViewMode === "twoPane"), onclick: function () { outlineViewMode = "twoPane"; render(); } }));
  wrap.appendChild(h("button", { class: "outline-mode-button" + (outlineViewMode === "canvas" ? " primary" : ""), text: "Family Canvas", "aria-pressed": String(outlineViewMode === "canvas"), onclick: function () { outlineViewMode = "canvas"; render(); } }));
  return wrap;
}

registerHelp({
  id: "tracker-bubbles", title: "Tracker bubbles and totals", order: 55,
  paragraphs: ["Tracker bubbles in View Mode are clickable and open Project Breakdown. The top tracker rotates through enabled top trackers and sizes itself to the longest label."],
  items: ["In a category’s Edit Mode, the Project trackers box edits that category’s own values. It does not show total pills or a separate breakdown button.", "Card totals include descendants. Shipping is not shown as a separate card bubble; it is included in Cost.", "A blank tracker value is unset; entering 0 records a real zero. Clear removes that value from the category."]
});
