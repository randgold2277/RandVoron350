// Start of project-views.js
//
// Renders cards, navigation, and small recursive branch views.
function h(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach(function (key) {
    if (key === "class") node.className = attrs[key];
    else if (key === "text") node.textContent = attrs[key];
    else if (key.slice(0, 2) === "on") node.addEventListener(key.slice(2), attrs[key]);
    else if (attrs[key] === null || attrs[key] === undefined) node.removeAttribute(key);
    else if (typeof attrs[key] === "boolean") node.toggleAttribute(key, attrs[key]);
    else node.setAttribute(key, attrs[key]);
  });
  (children || []).forEach(function (child) {
    if (child !== null && child !== undefined) node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  });
  return node;
}

function labeled(text, control) { return h("label", { class: "field" }, [text, control]); }

function goBackOneStep(node) {
  if (helpOpen) { closeHelp(); return; }
  if (breakdownOpen) { closeBreakdown(); return; }
  if (backToIndexOrigin) {
    backToIndexOrigin = false;
    navigateTo("ROOT", false, "view", true);
    return;
  }
  const parent = node && node.id !== "ROOT" ? node.parent : null;
  if (!parent || parent === "ROOT") {
    navigateTo("ROOT", false, mode === "edit" ? "view" : mode, false);
    return;
  }
  navigateTo(parent, false, mode, false);
}

function makeCard(node) {
  const pal = node.style === "none" || canonicalColorKey(node.style) === "scheme20"
    ? colorScheme("scheme20")
    : colorScheme(node.style);
  const card = h("div", {
    class: "node-card",
    onclick: function (event) {
      event.stopPropagation();
      if (node.id === "ROOT") navigateTo("ROOT", true, "view", false);
      else navigateTo(node.id, false, "view", false);
    }
  }, [
    h("div", { class: "node-title", text: node.title }),
    h("div", { class: "node-meta" }, [
      h("span", { class: "badge", text: node.kind === "group" ? "Group" : "Part" }),
      trackerBubbles(node, false)
    ])
  ]);
  const tags = inheritedTags(node);
  if (tags.length) card.appendChild(h("div", { class: "tag-row" }, tags.slice(0, 3).map(function (tag) {
    return h("span", { class: "tag-chip mini", text: "#" + tag });
  })));
  card.style.setProperty("--node-fill", pal.fill);
  card.style.setProperty("--node-stroke", pal.stroke);
  card.style.setProperty("--node-ink", pal.ink);
  return card;
}

function renderBranch(node, depth) {
  const wrap = h("div", { class: "branch" }, [makeCard(node)]);
  const kids = childrenOf(node.id).filter(matchesSearch);
  if (!kids.length) return wrap;
  const box = h("div", { class: (kids.every(function (kid) { return kid.kind === "part"; }) || depth >= 2) ? "children-col" : "children-row" });
  kids.forEach(function (kid) { box.appendChild(renderBranch(kid, depth + 1)); });
  wrap.appendChild(box);
  return wrap;
}

function renderNextViews(kids, controls) {
  const wrap = h("div", { class: "detail-subcategory-list" });
  const heading = h("div", { class: "detail-subcategory-header" }, [
    h("h2", { class: "detail-subcategory-title", text: "Subcategories" })
  ]);
  if (controls) heading.appendChild(controls);
  wrap.appendChild(heading);
  const grid = h("div", { class: "detail-subcategory-grid" });
  kids.slice(0, 32).forEach(function (kid) {
    const item = h("div", {
      class: "detail-subcategory-row",
      onclick: function () { navigateTo(kid.id, false, mode === "edit" ? "edit" : "view", false); }
    });
    let depthNode = kid;
    let depth = 0;
    while (depthNode.parent) {
      depthNode = byId(depthNode.parent);
      if (!depthNode) break;
      depth += 1;
    }
    item.style.opacity = String(Math.max(0.84, 1 - depth * 0.004));
    item.style.setProperty("--node-stroke", colorScheme(kid.style).stroke);
    item.style.setProperty("--node-fill", colorScheme(kid.style).fill);
    const nameBlock = h("span", { class: "detail-subcategory-name-block" }, [
      h("button", { class: "detail-subcategory-name", text: kid.title, onclick: function (event) { event.stopPropagation(); navigateTo(kid.id, false, mode === "edit" ? "edit" : "view", false); } })
    ]);
    const directKids = childrenOf(kid.id).slice(0, 32);
    if (directKids.length) {
      const childNames = h("span", { class: "detail-subcategory-children" });
      directKids.forEach(function (child) {
        childNames.appendChild(h("span", { class: "detail-subcategory-child-bubble", text: child.title }));
      });
      nameBlock.appendChild(childNames);
    }
    item.appendChild(nameBlock);
    item.appendChild(h("span", { class: "detail-subcategory-count", text: directKids.length ? directKids.length + " children" : "" }));
    item.appendChild(trackerBubbles(kid, mode === "edit"));
    grid.appendChild(item);
  });
  wrap.appendChild(grid);
  if (!kids.length) grid.appendChild(h("span", { class: "muted", text: "No subcategories yet." }));
  return wrap;
}

function appendBreadcrumbTrail(container, items, options) {
  const max = options.max || 7;
  if (items.length <= max) {
    items.forEach(function (item) { container.appendChild(options.button(item)); });
    return;
  }
  const pinned = options.pinFirst ? [items[0]] : [];
  const hidden = items.slice(pinned.length, items.length - (max - pinned.length));
  const recent = items.slice(items.length - (max - pinned.length));
  pinned.forEach(function (item) { container.appendChild(options.button(item)); });
  const overflow = h("span", { class: "breadcrumb-overflow" });
  const toggle = h("button", { class: "breadcrumb-ellipsis", text: "...", title: "Show earlier levels", "aria-expanded": "false" });
  const menu = h("div", { class: "breadcrumb-overflow-menu" });
  menu.hidden = true;
  hidden.forEach(function (item) { menu.appendChild(options.button(item)); });
  toggle.onclick = function (event) {
    event.stopPropagation();
    menu.hidden = !menu.hidden;
    toggle.setAttribute("aria-expanded", String(!menu.hidden));
  };
  overflow.appendChild(toggle);
  overflow.appendChild(menu);
  container.appendChild(overflow);
  recent.forEach(function (item) { container.appendChild(options.button(item)); });
}

document.addEventListener("click", function (event) {
  if (event.target.closest && event.target.closest(".breadcrumb-overflow")) return;
  document.querySelectorAll(".breadcrumb-overflow-menu").forEach(function (menu) { menu.hidden = true; });
  document.querySelectorAll(".breadcrumb-ellipsis").forEach(function (button) { button.setAttribute("aria-expanded", "false"); });
});
document.addEventListener("keydown", function (event) {
  if (event.key !== "Escape") return;
  document.querySelectorAll(".breadcrumb-overflow-menu").forEach(function (menu) { menu.hidden = true; });
  document.querySelectorAll(".breadcrumb-ellipsis").forEach(function (button) { button.setAttribute("aria-expanded", "false"); });
});

function renderBreadcrumbs(focusNode) {
  const nav = document.getElementById("breadcrumbs");
  nav.innerHTML = "";
  if (helpOpen) {
    nav.style.display = "flex";
    nav.appendChild(h("button", { class: "back-red", text: "Back", onclick: closeHelp }));
    nav.appendChild(h("span", { class: "tracker-breadcrumb", text: "Help & Manual" }));
    nav.appendChild(h("span", { class: "spacer" }));
    nav.appendChild(h("button", {
      class: "mode-edit",
      text: "Site Outline",
      onclick: openOutline
    }));
    nav.appendChild(h("button", {
      text: "Change Password",
      onclick: function () {
        if (!isEditUnlocked()) {
          changePasswordAfterUnlock = true;
          openEditAuth();
          return;
        }
        setAuthFields("Change Edit Password", ["editPassword", "editNewPassword", "editConfirmPassword"], "change");
        document.getElementById("editAuthModal").hidden = false;
        document.getElementById("editPassword").focus();
      }
    }));
    return;
  }
  if (breakdownOpen) {
    nav.style.display = "flex";
    nav.appendChild(h("button", { class: "back-red", text: "Back", onclick: closeBreakdown }));
    const root = byId("ROOT");
    if (root) nav.appendChild(h("button", { class: "return-parent-button", text: root.title, onclick: function () { navigateTo("ROOT", true, "view", false); } }));
    nav.appendChild(h("span", { class: "tracker-breadcrumb", text: "Project Breakdown" }));
    return;
  }
  const canGoBack = Boolean(focusNode.parent) ||
    (focusNode.id === "ROOT" && rootDetailOpen);
  nav.style.display = canGoBack ? "flex" : "none";
  if (!canGoBack) return;
  if (focusNode.id !== "ROOT" || rootDetailOpen) {
    const back = h("button", {
      class: "back-red",
      text: "Back",
      onclick: function () { goBackOneStep(focusNode); }
    });
    nav.appendChild(back);
  }
  const trail = [];
  let node = focusNode.id === "ROOT" ? focusNode : byId(focusNode.parent);
  const seen = new Set();
  while (node && !seen.has(node.id)) {
    seen.add(node.id);
    trail.unshift(node);
    node = node.parent ? byId(node.parent) : null;
  }
  const root = trail.shift();
  if (root) {
    const homeButton = h("button", { class: "return-parent-button home-return-button", title: root.title });
    const rootPal = colorScheme(root.style);
    homeButton.appendChild(h("span", { text: root.title }));
    homeButton.style.setProperty("--parent-fill", rootPal.fill);
    homeButton.style.setProperty("--parent-stroke", rootPal.stroke);
    homeButton.onclick = function () { navigateTo("ROOT", true, "view", false); };
    nav.appendChild(homeButton);
  }
  appendBreadcrumbTrail(nav, trail, {
    button: function (ancestor) {
      const button = h("button", {
        class: "return-parent-button",
        title: ancestor.title,
        onclick: function () { navigateTo(ancestor.id, false, "view", false); }
      }, [h("span", { text: ancestor.title })]);
      const pal = colorScheme(ancestor.style);
      button.style.setProperty("--parent-fill", pal.fill);
      button.style.setProperty("--parent-stroke", pal.stroke);
      return button;
    }
  });
}
// End of project-views.js
//------------------------
