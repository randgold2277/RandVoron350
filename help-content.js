const HELP_META = { updated: "2026-12-29", checked: "2026-12-29" };

registerHelp({
  id: "start", title: "Start here", order: 1,
  paragraphs: [
    "This is a static, browser-based project organizer. The starter project is an example; rename categories, parts, trackers, and the project title to suit any project.",
    "Use the ? button beside Index from any page or mode. It opens the most relevant manual section and returns to the page you came from. The table of contents stays available throughout this long manual.",
    "Last updated: " + HELP_META.updated + ". Last checked: " + HELP_META.checked + ". Device coverage below distinguishes viewport testing from physical-device testing."
  ],
  links: [{ id: "home", label: "Home and navigation" }, { id: "editing", label: "Editing a category" }, { id: "storage", label: "Saving and portability" }]
});

registerHelp({
  id: "devices", title: "Devices and screen sizes", order: 90,
  paragraphs: [
    "The layout is responsive and uses touch targets, safe-area spacing, scrollable toolbars, and pinch/zoom controls where appropriate. Desktop and touch layouts are both supported.",
    "Coverage is verified in Chromium viewport emulation across 23 representative sizes, not on physical hardware. Safari on Apple devices and vendor browsers on Android/Windows may differ; no physical-device claim is made."
  ],
  groups: [
    { title: "Phones", items: [
      "Apple iPhone: 320, 360, 375, 390, 393, 414, 430, and 440 CSS-pixel widths; portrait and landscape layouts.",
      "Samsung Galaxy phones, Google Pixel, OnePlus, and generic Android phones: 360, 390, 412, 430, and 480 CSS-pixel widths.",
      "Small screens: 320–480 CSS pixels; controls wrap and the tracker chart can scroll horizontally."
    ] },
    { title: "Tablets and small laptops", items: [
      "Apple iPad mini, iPad, iPad Air, iPad Pro 11-inch (4th Gen, M2), and iPad Pro 12.9-inch: 768×1024, 820×1180, 834×1194, 1024×1366, and landscape equivalents.",
      "Samsung Galaxy Tab, Lenovo tablets, and generic Android/Windows tablets: 768–1200 CSS-pixel widths, portrait and landscape.",
      "MacBook Air/Pro, Samsung Galaxy Book, Lenovo laptops, and generic 11–15-inch laptops: 1024×768, 1280×800, 1366×768, 1440×900, 1512×982, and 1536×864. OnePlus laptop layouts, where available, use the same generic laptop targets."
    ] },
    { title: "Monitors and larger laptops", items: [
      "15.6-inch and 17-inch: 1366×768, 1536×864, 1600×900, and 1920×1080.",
      "19-inch, 20-inch, and 21-inch: 1280×1024, 1600×900, 1600×1200, and 1680×1050.",
      "23.5-inch and 25-inch: 1920×1080 and 1920×1200.",
      "27-inch and 32-inch: 2560×1440, 2560×1600, and 3840×2160; ultrawide 3440×1440 is also covered.",
      "These are representative viewport sizes, not claims that every physical model was tested."
    ] }
  ]
});

registerHelp({
  id: "changelog", title: "Changelog", order: 100,
  paragraphs: ["Dates below reflect the work recorded in this conversation. Earlier milestones are grouped because their exact dates were not recorded."],
  groups: [
    { title: "2026-12-29", items: [
      "Integrated Cloudinary photo storage for Cloudflare Pages deployments: visitors can browse public project photos, while shared-password sessions authorize signed uploads and permanent deletion.",
      "Restored a dedicated Photos page with recent/largest/name sorting, dynamic tag filtering, quick multi-select, card aliases, downloads, uploads, and permanent deletion.",
      "Compacted the site header: Edit controls only appear where View/Edit can be toggled, Photos is available from Home or photo blocks, and Site Outline/Change Password moved into Help breadcrumbs.",
      "Merged Add Category and delete controls into the Subcategories header; removed the obsolete Piece/Branch choice because hierarchy type is derived automatically.",
      "Added four tracker-summary detail levels for built-in and custom trackers, from full descriptions through a compact value-only display based on available header space.",
      "Stabilized tracker-summary detail after navigation and resizing so the wrapped mobile header uses full detail instead of temporarily selecting the minimum level before layout completes.",
      "Moved Add/View Photos beside the Photos heading, removed global Photos navigation from category cards, and added a compact lock control beside Edit Mode on editable pages.",
      "Unified the Include photos from child pages control: View and Edit Mode now both use the same bubbled toggle beside the Photos header actions.",
      "Removed the duplicate Photos-page Back button and standardized unset tracker goals and budgets as Not Set.",
      "Cleaned the Help manual: consolidated Saving and portability, removed deprecated storage/photo workflow wording, and updated navigation, Edit Mode, reset, and publishing instructions.",
      "Added a dedicated Reset Entire Site section to Help with Edit Mode, password, checkbox, and typed RESET safeguards; it restores the starter outline and unlinks Cloudinary photos without deleting source assets.",
      "Changed the Help navigation list to scroll naturally with the webpage instead of using a separate sticky, independently scrolling panel.",
      "Added a floating circular up-arrow on Help pages; it appears after scrolling and returns smoothly to the Help heading.",
      "Added shared project publishing through Cloudflare KV. Protected edits save to the shared record, and viewers refresh every 60 seconds or immediately when the tab regains focus to conserve Workers request usage.",
      "Enforced Edit Mode for Photos management and whiteboard/layout changes: View Mode can browse, preview, download, and inspect, while upload, assignment, rename, tagging, deletion, and persisted layouts are hidden and blocked.",
      "Added shared-save revision checks so simultaneous editors receive a conflict warning instead of silently overwriting newer project data.",
      "Changed shared project storage to Cloudflare KV. Failed saves now show one throttled status notice and retain local edits instead of alerting on every change.",
      "Moved the one-time shared photo/sync password request into the site's Edit Authorization modal instead of a browser alert. The authorization remains active for the tab.",
      "Made protected edits transactional: leaving Edit Mode is blocked until shared authorization and publishing succeed. Failed or cancelled saves remain in place while the user stays in Edit Mode, with a clear warning and a browser close warning.",
      "After denied shared authorization, normal navigation remains available and preserves Edit Mode so unsynced edits stay active; only explicit View Mode, locking, or browser exit is guarded by the shared save.",
      "Pending unsynced edits receive a durable browser marker so reloads and browser restarts preserve them instead of replacing them with the older shared project. Navigation is redirected into a Keep Editing / Authorize & Publish / Revert Changes guard, and Revert restores the last shared revision.",
      "All page/tab exits are guarded: closing or refreshing restores the last shared revision after the browser leave confirmation, and hiding the tab restores pending edits so unsynced state is never treated as saved.",
      "Prepared Cloudflare Pages deployment with Pages Functions, Cloudflare KV shared project state, Cloudinary photo hosting, and /api frontend endpoints.",
      "Documented the Cloudflare architecture: the browser uploads photo binaries directly to Cloudinary with a signed request, while Pages Functions and KV synchronize the small shared project JSON for multiple editors and viewers.",
      "Removed project-changing tracker sorting and visibility controls from View Mode; tracker configuration is now consistently available only while editing.",
      "Added a destination-page selector to the global Photos page so Add selected photos works when Photos is opened from the Home header.",
      "Simplified photo-card selection: removed per-card checkboxes, kept the Select button, made unused card space toggle selection, and made clicking the image open a large preview.",
      "Changed photo tag entry from a browser prompt to an inline card editor with Save, Cancel, Enter, and Escape controls.",
      "Added protected hover/focus × controls for removing individual photo tags without affecting the photo's other tags.",
      "Changed photo display-name editing from a browser prompt to an inline card editor with Save, Cancel, Enter, and Escape controls.",
      "Simplified every photo block to Add/View Photos: it opens the library in View or Edit Mode, with a login prompt when editing is locked, and supports selecting multiple photos at once.",
      "Added Cloudinary photo tags: direct category assignments automatically add that category name, custom tags can be added from each library card, inherited child-photo display does not add parent tags, and assigned-photo tags participate in global search.",
      "Kept Include photos from child pages available in both View and Edit Mode and aligned library card actions into a stable single row.",
      "Added high-quality automatic Cloudinary optimization on upload, preserving aspect ratio while limiting new images to a 2560-pixel maximum edge and an efficient delivery format.",
      "Added Cloudflare Pages Functions for public listing, short-lived tab-scoped upload authorization, signed direct Cloudinary uploads, and folder-scoped deletion.",
      "Added a hidden, machine-readable AI project context block to index.html with architecture notes, review status, validation evidence, and tracked open issues.",
      "Completed a full-folder review: all 41 JavaScript files and all local HTML references passed validation, and the main public and editing screens rendered without runtime errors.",
      "Documented open follow-up work for category-hash restoration, direct-delete confirmation, managed document uploads, safe URL schemes, persistence error handling, and navigation-state cleanup.",
      "Identified the remaining starter-outline placeholders and Tier 3 typo, and reaffirmed that the shipped edit lock is a browser convenience rather than server-side authorization."
    ] },
    { title: "2026-12-27", items: [
      "Added this contextual Help & Manual, a global ? button, feature-local documentation, device coverage, credits, and a changelog.",
      "Added a device-validation matrix and responsive checks for phones, tablets, laptops, and monitors.",
      "Added a shared Photo Library, optimized uploads, portable project snapshots, and full project ZIP export."
    ] },
    { title: "2026-12-26", items: [
      "Added a 32-tier maximum depth, with Root at Tier 0; blocked additions and moves that would exceed it.",
      "Fixed the Outline delete preview: the confirmation is no longer nested in the hidden edit-auth dialog, and the preview no longer has a Home button.",
      "Added tracker removal with confirmation, and removed preset Add Time/Add Parts shortcuts; custom trackers remain available.",
      "Changed tracker units to precede amounts, and updated top summaries to show total/goal or spent & shipping/budget.",
      "Made the top tracker bubble size to its longest rotating label and wrap instead of clipping.",
      "Combined Cost and Shipping in cards and breakdown panels; Shipping can be shown separately or included in Cost.",
      "Added touch-friendly controls, outline Move Up/Down buttons, pinch zoom for Family Canvas and photos, and larger touch targets.",
      "Removed unused Installed/Not Installed labels and renamed the starter example category to Future Parts."
    ] },
    { title: "Earlier milestones (dates not recorded)", items: [
      "Refactored the original one-page BOM site into a static project organizer with separate feature modules.",
      "Added browser-local project data, editable hierarchy, photos and documents, supplier links, tags, notes, and specifications.",
      "Added password-protected edit mode, tab-scoped unlock, password recovery, and deletion confirmation.",
      "Added Home, Index, breadcrumbs, overflow navigation, color inheritance, and an optional Family Canvas preview.",
      "Added the editable Outline draft, save/cancel confirmation, and a 32-child limit per parent."
    ] }
  ]
});

registerHelp({
  id: "credits", title: "Credits and ownership", order: 110,
  paragraphs: [
    "The site uses native browser APIs and system fonts; no third-party JavaScript library or external font is bundled.",
    "The home icon and interface SVGs are drawn in this project. Emoji and symbols are rendered by the device’s own font.",
    "Voron Trident is referenced as the starter project name. Product names in the example outline, such as BTT, Raspberry Pi, and Phaetus, belong to their respective owners; this site does not imply endorsement.",
    "No printer CAD or third-party design files are bundled. Photos, documents, and links you add remain yours; verify rights before publishing them."
  ]
});

registerHelp({
  id: "site-reset", title: "Reset entire site", order: 130,
  paragraphs: ["Use Reset Entire Site only to restore the shared project to the original outline in project-outline.js and remove all page/photo assignments. The reset publishes to all viewers after the protected checks complete."],
  groups: [
    { title: "What is reset", items: [
      "Project hierarchy and custom pages return to the starter outline.",
      "Tracker values, settings, notes, tags, links, specifications, and local layout state are cleared.",
      "Every photo is unlinked from project pages; Cloudinary source files and the Photos library remain intact.",
      "The edit password is kept."
    ] },
    { title: "Safety checks", items: [
      "Edit Mode must be unlocked.",
      "The edit password must be entered again.",
      "The acknowledgement checkbox must be checked.",
      "RESET must be typed exactly."
    ] },
    { title: "Publishing", items: [
      "The reset is saved to the shared Cloudinary project record, so viewers receive it on their next refresh.",
      "Download a snapshot first if an emergency backup of the previous project is desired."
    ] }
  ]
});

registerHelp({
  id: "maintenance", title: "Maintaining this manual", order: 120,
  paragraphs: [
    "Feature documentation is registered beside the feature code with registerHelp({...}) calls at the end of the relevant JavaScript module. The Help page assembles those entries at runtime; it does not scrape comments or require a build.",
    "Keep global information in help-content.js: device coverage, changelog, credits, and this maintenance guide. Keep feature-specific instructions beside the feature they describe.",
    "When adding or changing a feature, add or update its registerHelp entry with a stable id, title, order, paragraphs, items, and related links. Update the changelog and checked date when behavior or device coverage changes.",
    "The hidden ai-project-context JSON block in index.html records compact architecture, validation, and open-review information for future AI-assisted work. Keep it factual and never add credentials or private project data.",
    "Project changes publish automatically through the shared Cloudinary JSON record. Download snapshot is now a backup/fallback workflow rather than the normal publishing step.",
    "Cloudinary credentials and the shared photo upload password belong only in Cloudflare Pages encrypted environment variables: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, PHOTOS_UPLOAD_PASSWORD, and optional CLOUDINARY_FOLDER. Never put them in frontend JavaScript."
  ],
  items: [
    "Use stable section ids so contextual ? links continue to work.",
    "Avoid project-specific names in instructions; use generic examples such as a category, part, or tracker.",
    "Do not put passwords, recovery codes, or private project data in documentation."
  ]
});
