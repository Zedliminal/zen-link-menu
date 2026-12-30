// ==UserScript==
// @name           Link Menu
// @description    Hold a mouse button (middle by default) on a link to get a menu next to the cursor (Glance, Little Zen, split view, ...).
// @include        main
// ==/UserScript==

(function () {
  "use strict";

  if (location.href !== "chrome://browser/content/browser.xhtml") return;
  if (window.gZenLinkMenu) return;

  /* ====================================================================
   * Constants
   * ==================================================================== */
  const HTML_NS = "http://www.w3.org/1999/xhtml";
  const SVG_NS = "http://www.w3.org/2000/svg";

  const PREF = "mod.zen_link_menu.";
  const CONTEXT_PREF = "ui.context_menus.after_mouseup"; // Linux/macOS: context menu on release
  const CONTEXT_MARK = PREF + "changed_context_menu"; // set while we are the ones who turned it on
  const SLOT_COUNT = 12;
  // Keep in sync with preferences.json
  const DEFAULT_SLOTS = [
    "glance", "little", "splitcur", "splitoth", "tab", "bgtab",
    "window", "private", "copy", "bookmark", "space", "none",
  ];

  const RES_NAME = "zen-link-menu";
  const ACTOR_NAME = "ZenLinkMenu";
  const MOD_FOLDER_ID = "zen-link-menu";

  const BTN = 44; // radial button diameter
  const DEAD = 26; // radial dead zone radius (no selection inside)
  const ROW_H = 34;
  const LIST_W = 252;
  const MOVE_MIN = 6; // pointer must travel this far before "release" counts as a choice

  /* ====================================================================
   * Actions (what the menu can do)
   * ==================================================================== */
  const ICONS = {
    glance: [
      ["rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }],
      ["rect", { x: 7, y: 8.5, width: 10, height: 7, rx: 1.5 }],
    ],
    little: [
      ["path", { d: "M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" }],
      ["rect", { x: 8.5, y: 9, width: 7, height: 6, rx: 1 }],
    ],
    splitcur: [
      ["rect", { x: 3, y: 4, width: 18, height: 16, rx: 2 }],
      ["path", { d: "M12 4v16" }],
    ],
    splitoth: [
      ["rect", { x: 3, y: 4, width: 18, height: 16, rx: 2 }],
      ["path", { d: "M10 4v16M14 9h3M14 12h3M14 15h3" }],
    ],
    tab: [
      ["rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }],
      ["path", { d: "M12 9v6M9 12h6" }],
    ],
    bgtab: [
      ["rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }],
      ["path", { d: "M12 9v6M9.5 12.5L12 15l2.5-2.5" }],
    ],
    window: [
      ["rect", { x: 3, y: 4, width: 18, height: 16, rx: 2 }],
      ["path", { d: "M3 9h18" }],
    ],
    private: [
      ["path", { d: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" }],
      ["circle", { cx: 12, cy: 12, r: 2.8 }],
      ["path", { d: "M4 4l16 16" }],
    ],
    copy: [
      ["rect", { x: 8, y: 8, width: 12, height: 12, rx: 2 }],
      ["path", { d: "M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" }],
    ],
    bookmark: [["path", { d: "M6 4h12v17l-6-4-6 4z" }]],
    t_unload: [["path", { d: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.500 10.500z" }]],
    t_pin: [["path", { d: "M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6" }]],
    t_unpin: [["path", { d: "M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6M4 4l16 16" }]],
    space: [
      ["rect", { x: 4, y: 4, width: 7, height: 7, rx: 1.5 }],
      ["rect", { x: 13, y: 4, width: 7, height: 7, rx: 1.5 }],
      ["rect", { x: 4, y: 13, width: 7, height: 7, rx: 1.5 }],
      ["rect", { x: 13, y: 13, width: 7, height: 7, rx: 1.5 }],
    ],
  };

  const ACTIONS = {
    glance: { label: "Open in Glance" },
    little: { label: "Open in Little Zen" },
    splitcur: { label: "Split view with current tab" },
    splitoth: { label: "Split view with another tab\u2026" },
    tab: { label: "Open in new tab" },
    bgtab: { label: "Open in background tab" },
    window: { label: "Open in new window" },
    private: { label: "Open in private window" },
    copy: { label: "Copy link" },
    bookmark: { label: "Bookmark link\u2026" },
    space: { label: "Open in another Space\u2026" },
    // Tab menu (sidebar)
    t_unload: { label: "Unload tab" },
    t_space: { label: "Move to Space\u2026" },
    t_bookmark: { label: "Bookmark tab\u2026" },
    t_little: { label: "Turn into Little Zen" },
    t_pin: { label: "Pin tab" },
    t_unpin: { label: "Unpin tab" },
    t_split: { label: "Split view with another tab\u2026" },
  };
  ICONS.t_space = ICONS.space;
  ICONS.t_bookmark = ICONS.bookmark;
  ICONS.t_little = ICONS.little;
  ICONS.t_split = ICONS.splitoth;

  /* ====================================================================
   * Helpers
   * ==================================================================== */
  function h(tag, attrs, ...kids) {
    const el = document.createElementNS(HTML_NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v === null || v === undefined) continue;
      el.setAttribute(k, v === true ? "" : String(v));
    }
    for (const kid of kids) if (kid !== null && kid !== undefined) el.append(kid);
    return el;
  }

  function svgIcon(name, size) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    for (const [tag, attrs] of ICONS[name] || []) {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      svg.append(el);
    }
    return svg;
  }

  function readPref(name, def) {
    try {
      const p = Services.prefs;
      const t = p.getPrefType(name);
      if (t === p.PREF_INVALID) return def;
      let v;
      if (t === p.PREF_BOOL) v = p.getBoolPref(name);
      else if (t === p.PREF_INT) v = p.getIntPref(name);
      else v = p.getStringPref(name);
      if (typeof def === "boolean") return v === true || v === 1 || String(v).toLowerCase() === "true";
      return String(v);
    } catch (e) {
      return def;
    }
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /* ====================================================================
   * Trigger (which press opens the menu)
   * ==================================================================== */
  const BUTTONS = { left: 0, middle: 1, right: 2 };

  function readTrigger() {
    const choice = readPref(PREF + "trigger", "middle");
    const custom = choice === "custom";
    const name = custom ? readPref(PREF + "trigger_button", "left") : choice;
    const button = Object.hasOwn(BUTTONS, name) ? BUTTONS[name] : custom ? 0 : 1;
    return {
      button,
      ctrl: custom && readPref(PREF + "trigger_ctrl", false),
      alt: custom && readPref(PREF + "trigger_alt", true),
      // Firefox always shows its own menu on Shift+right-click, so Shift is
      // ignored (and its checkbox hidden) with the right button.
      shift: custom && button !== 2 && readPref(PREF + "trigger_shift", false),
      meta: false,
    };
  }

  // Linux and macOS open the context menu as soon as the right button goes down,
  // which leaves no time to hold it. While the trigger uses the right button, ask
  // for the menu on release, and undo that afterwards.
  function syncContextMenuPref() {
    try {
      const p = Services.prefs;
      const on = readPref(PREF + "enabled", true) || readPref(PREF + "tabs", true);
      const want = on && readTrigger().button === 2;
      if (want && !p.getBoolPref(CONTEXT_PREF, false)) {
        p.setBoolPref(CONTEXT_PREF, true);
        p.setBoolPref(CONTEXT_MARK, true);
      } else if (!want && p.getBoolPref(CONTEXT_MARK, false)) {
        p.clearUserPref(CONTEXT_PREF);
        p.clearUserPref(CONTEXT_MARK);
      }
    } catch (e) {
      console.error("[ZenLinkMenu] could not update the context menu setting:", e);
    }
  }

  // Sine draws checkboxes on the left. Put the custom modifier boxes on the right,
  // in line with the dropdown above them.
  function styleSettingsPage() {
    const css = `@-moz-document url-prefix("about:preferences"), url-prefix("about:settings") {
      .sineItemPreferenceCheckbox[id^="mod-zen_link_menu-trigger_"] {
        flex-direction: row-reverse !important;
        justify-content: flex-start !important; /* reversed row: this packs to the right */
        margin-inline-end: 0 !important;
      }
      /* Sine's mod dialog does not apply "conditions" until a value changes, so
         hide the custom rows from the dropdown's current value here as well. */
      .sineItemPreferenceDialogContent:not(:has(#mod-zen_link_menu-trigger menulist[value="custom"]))
        [id^="mod-zen_link_menu-trigger_"],
      .sineItemPreferenceDialogContent:has(#mod-zen_link_menu-trigger_button menulist[value="right"])
        #mod-zen_link_menu-trigger_shift {
        display: none !important;
      }
    }`;
    try {
      const sss = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
      const uri = Services.io.newURI("data:text/css;charset=utf-8," + encodeURIComponent(css));
      if (!sss.sheetRegistered(uri, sss.USER_SHEET)) sss.loadAndRegisterSheet(uri, sss.USER_SHEET);
    } catch (e) {
      console.error("[ZenLinkMenu] could not style the settings page:", e);
    }
  }

  /* ====================================================================
   * The menu controller
   * ==================================================================== */
  class LinkMenu {
    constructor() {
      this.s = null; // state of the menu that is currently open
      this._toastTimer = null;
      this._toastRoot = null;
      this._onKey = this._onKey.bind(this);
      this._onWinBlur = this._onWinBlur.bind(this);
      this._onAnyClose = this._onAnyClose.bind(this);
      this._onResize = this._onResize.bind(this);
    }

    /* ---------------------------------------------------------- settings */
    itemIds() {
      const seen = new Set();
      const out = [];
      for (let i = 1; i <= SLOT_COUNT; i++) {
        const id = readPref(PREF + "slot" + i, DEFAULT_SLOTS[i - 1]);
        if (ACTIONS[id] && !seen.has(id)) {
          seen.add(id);
          out.push(id);
        }
      }
      return out;
    }

    getConfig() {
      const enabled = readPref(PREF + "enabled", true) && this.itemIds().length > 0;
      // Typed by the user, so accept things like " 450 " or "450ms"; anything unreadable falls back to 300.
      const hold = clamp(Math.round(parseFloat(String(readPref(PREF + "hold", "300")).trim())) || 300, 100, 3000);
      return { enabled, hold, trigger: readTrigger() };
    }

    /* ------------------------------------------------------ coordinates */
    toChrome(browser, pt) {
      if (pt && pt.exact) {
        const r = browser.getBoundingClientRect();
        let zoom = 1;
        try {
          zoom = Number((browser.browsingContext && browser.browsingContext.fullZoom) || browser.fullZoom) || 1;
        } catch (e) {
          zoom = 1;
        }
        return { x: r.left + pt.x * zoom, y: r.top + pt.y * zoom };
      }
      // Pointer inside a cross-site frame: approximate through screen coordinates.
      return { x: pt.sx - window.mozInnerScreenX, y: pt.sy - window.mozInnerScreenY };
    }

    /* ---------------------------------------------------------- open/close */
    open(actor, browser, data) {
      if (this.s) this.close();
      const ids = this.itemIds();
      let okUrl = false;
      try {
        okUrl = !!data && ["http:", "https:", "ftp:", "file:"].includes(new URL(String(data.url)).protocol);
      } catch (e) {
        okUrl = false;
      }
      if (!ids.length || !okUrl) {
        try {
          actor.sendAsyncMessage("LinkMenu:Done");
        } catch (e) {
          /* ignore */
        }
        return;
      }
      const p = this.toChrome(browser, data.pt);
      this._show(p, {
        actor,
        browser,
        url: data.url,
        title: data.title || "",
        rect: data.rect || { left: 0, top: 0, width: 1, height: 1 },
        principal: data.principal || null,
        referrerInfo: data.referrerInfo || null,
        ids,
        style: readPref(PREF + "style", "radial"),
        button: [0, 1, 2].includes(data.button) ? data.button : 1, // the trigger button
      });
    }

    openTab(tab, x, y, button) {
      if (this.s) this.close();
      const url = tab.linkedBrowser?.currentURI?.spec || "";
      const web = /^(https?|ftp|file):/.test(url);
      // Essentials belong to every Space and can't be pinned, moved or split here.
      const essential = tab.hasAttribute("zen-essential");
      const ids = [
        !tab.hasAttribute("pending") && "t_unload",
        !essential && "t_space",
        web && "t_bookmark",
        web && "t_little",
        !essential && (tab.pinned ? "t_unpin" : "t_pin"),
        !essential && "t_split",
      ].filter(Boolean);
      if (!ids.length) return;
      document.getElementById("tab-preview-panel")?.hidePopup?.();
      this._show(
        { x, y },
        {
          actor: { sendAsyncMessage() {} }, // no page-side helper involved
          browser: null,
          tab,
          url,
          title: tab.label || "",
          ids,
          style: readPref(PREF + "tabs_style", "list"),
          button,
        }
      );
    }

    _show(p, info) {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const px = clamp(p.x, 0, W);
      const py = clamp(p.y, 0, H);

      this.s = {
        ...info,
        style: info.style === "list" ? "list" : "radial",
        select: readPref(PREF + "select", "release") === "click" ? "click" : "release",
        px,
        py,
        openedAt: Date.now(),
        winW: window.innerWidth,
        winH: window.innerHeight,
        startX: px,
        startY: py,
        moved: false,
        down: true,
        view: "menu",
        hot: null,
        lastUp: 0,
        lastUpBtn: -1,
        root: null,
        geo: null,
        itemEls: [],
        labelEl: null,
      };
      this._build();
      window.addEventListener("keydown", this._onKey, true);
      window.addEventListener("blur", this._onWinBlur, true);
      window.addEventListener("resize", this._onResize, true);
      window.addEventListener("TabSelect", this._onAnyClose, true);
    }

    close() {
      const s = this.s;
      if (!s) return;
      this.s = null;
      window.removeEventListener("keydown", this._onKey, true);
      window.removeEventListener("blur", this._onWinBlur, true);
      window.removeEventListener("resize", this._onResize, true);
      window.removeEventListener("TabSelect", this._onAnyClose, true);
      const hadPicker = s.view === "picker";
      try {
        if (s.root) {
          try {
            s.root.hidePopover();
          } catch (e) {
            /* not shown */
          }
          s.root.remove();
        }
      } catch (e) {
        /* ignore */
      }
      try {
        s.actor.sendAsyncMessage("LinkMenu:Done");
      } catch (e) {
        /* the page may already be gone */
      }
      if (hadPicker) {
        try {
          gBrowser.selectedBrowser.focus();
        } catch (e) {
          /* ignore */
        }
      }
    }

    _onKey(e) {
      if (!this.s) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    }

    _onWinBlur(e) {
      // Ignore a stray focus blip right as the menu appears.
      if (e.target === window && this.s && Date.now() - this.s.openedAt > 300) this.close();
    }

    _onAnyClose() {
      this.close();
    }

    _onResize() {
      const s = this.s;
      // Only react to a real size change, not a stray resize notification.
      if (s && (window.innerWidth !== s.winW || window.innerHeight !== s.winH)) this.close();
    }

    /* ----------------------------------------------------------- building */
    _build() {
      const s = this.s;
      const root = h("div", { id: "zen-linkmenu-root", popover: "manual" });
      root.append(h("style", {}, CSS));
      s.root = root;

      root.addEventListener("mousemove", (e) => this.onMove(e.clientX, e.clientY));
      root.addEventListener("mouseup", (e) => {
        if (!this.s) return;
        if (this.s.view === "picker") {
          this._onPickerUp(e);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        this.onUp(e.button, e.clientX, e.clientY);
      });
      root.addEventListener("mousedown", (e) => {
        if (!this.s) return;
        if (e.target && e.target.localName !== "input") e.preventDefault();
        e.stopPropagation();
        // A press while we still think the trigger button is down means it was
        // released somewhere we did not see: treat it as the release.
        if (this.s.view === "menu" && this.s.down && e.button !== this.s.button) {
          this.onUp(this.s.button, e.clientX, e.clientY);
        }
      });
      root.addEventListener("contextmenu", (e) => e.preventDefault());
      root.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });

      if (s.style === "radial") this._buildRadial(root);
      else this._buildList(root);

      document.documentElement.append(root);
      try {
        root.showPopover();
      } catch (e) {
        console.error("[ZenLinkMenu] could not show overlay:", e);
      }
    }

    _buildRadial(root) {
      const s = this.s;
      const n = s.ids.length;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const R = n < 3 ? 72 : Math.max(72, Math.ceil(54 / (2 * Math.sin(Math.PI / n))));
      const outer = R + BTN / 2 + 12;
      const cx = W < outer * 2 ? W / 2 : clamp(s.px, outer, W - outer);
      const cy = H < outer * 2 ? H / 2 : clamp(s.py, outer, H - outer);
      s.geo = { kind: "radial", n, R, cx, cy, reach: R + BTN / 2 + 50 };

      const wrap = h("div", { class: "zlm-radial" });
      wrap.style.left = cx + "px";
      wrap.style.top = cy + "px";
      const disc = h("div", { class: "zlm-disc" });
      disc.style.width = disc.style.height = outer * 2 + "px";
      disc.style.left = disc.style.top = -outer + "px";
      wrap.append(disc, h("div", { class: "zlm-dot" }));

      s.itemEls = [];
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI / 2 + (2 * Math.PI * i) / n;
        const el = h("div", { class: "zlm-item" });
        el.style.left = Math.cos(ang) * R - BTN / 2 + "px";
        el.style.top = Math.sin(ang) * R - BTN / 2 + "px";
        el.append(svgIcon(s.ids[i], 22));
        wrap.append(el);
        s.itemEls.push(el);
      }

      const below = cy + outer + 40 < H;
      const label = h("div", { class: "zlm-label" });
      label.style.top = below ? outer + 8 + "px" : -(outer + 8 + 30) + "px";
      wrap.append(label);
      s.labelEl = label;
      root.append(wrap);
    }

    _buildList(root) {
      const s = this.s;
      const n = s.ids.length;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const panelH = n * ROW_H + 12;
      let left = s.px + 18;
      if (left + LIST_W > W - 8) left = s.px - 18 - LIST_W;
      left = clamp(left, 8, Math.max(8, W - LIST_W - 8));
      const top = clamp(s.py - ROW_H / 2 - 6, 8, Math.max(8, H - panelH - 8));
      s.geo = { kind: "list", n, left, top, w: LIST_W, panelH };

      const panel = h("div", { class: "zlm-list" });
      panel.style.left = left + "px";
      panel.style.top = top + "px";
      panel.style.width = LIST_W + "px";
      s.itemEls = [];
      for (let i = 0; i < n; i++) {
        const row = h("div", { class: "zlm-row" }, svgIcon(s.ids[i], 18), h("span", {}, ACTIONS[s.ids[i]].label));
        panel.append(row);
        s.itemEls.push(row);
      }
      root.append(panel);
    }

    /* ---------------------------------------------------------- hit tests */
    hit(x, y) {
      const g = this.s && this.s.geo;
      if (!g) return null;
      if (g.kind === "radial") {
        const dx = x - g.cx;
        const dy = y - g.cy;
        const dist = Math.hypot(dx, dy);
        if (dist < DEAD || dist > g.reach) return null;
        const step = (2 * Math.PI) / g.n;
        let a = Math.atan2(dy, dx) + Math.PI / 2; // 0 = straight up, clockwise
        a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        return Math.round(a / step) % g.n;
      }
      if (x < g.left || x > g.left + g.w) return null;
      const rel = y - (g.top + 6);
      if (rel < 0) return null;
      const i = Math.floor(rel / ROW_H);
      return i >= 0 && i < g.n ? i : null;
    }

    setHot(i) {
      const s = this.s;
      if (!s || s.hot === i) return;
      s.hot = i;
      s.itemEls.forEach((el, idx) => el.classList.toggle("hot", idx === i));
      if (s.labelEl) {
        s.labelEl.textContent = i === null ? "" : ACTIONS[s.ids[i]].label;
        s.labelEl.classList.toggle("show", i !== null);
      }
    }

    /* ----------------------------------------------------- pointer events */
    onMove(x, y) {
      const s = this.s;
      if (!s) return;
      if (!s.moved && Math.hypot(x - s.startX, y - s.startY) >= MOVE_MIN) s.moved = true;
      if (s.view !== "menu") return;
      this.setHot(this.hit(x, y));
    }

    onUp(button, x, y) {
      const s = this.s;
      if (!s) return;
      const now = Date.now();
      if (s.lastUpBtn === button && now - s.lastUp < 150) return; // same release reported twice
      s.lastUp = now;
      s.lastUpBtn = button;

      if (s.view !== "menu") {
        if (button === s.button) s.down = false;
        return;
      }
      const hit = this.hit(x, y);
      if (button === s.button && s.down) {
        s.down = false;
        if (s.select === "release") {
          if (s.moved && hit !== null) this.choose(hit);
          else this.close();
        }
        return; // "click" mode: the menu stays open
      }
      if ((button === 0 || button === 1 || button === s.button) && hit !== null) this.choose(hit);
      else this.close();
    }

    onRemoteMove(browser, data) {
      const s = this.s;
      if (!s || s.browser !== browser || !data || !data.pt) return;
      const p = this.toChrome(browser, data.pt);
      this.onMove(p.x, p.y);
    }

    onRemoteUp(browser, data) {
      const s = this.s;
      if (!s || s.browser !== browser || !data || !data.pt) return;
      const p = this.toChrome(browser, data.pt);
      this.onUp(s.button, p.x, p.y);
    }

    /* ------------------------------------------------------------ choosing */
    snapshot() {
      const s = this.s;
      return {
        tab: s.tab,
        url: s.url,
        title: s.title,
        rect: s.rect,
        principal: s.principal,
        referrerInfo: s.referrerInfo,
        px: s.px,
        py: s.py,
      };
    }

    choose(i) {
      const s = this.s;
      if (!s) return;
      const id = s.ids[i];
      if (["splitoth", "space", "t_split", "t_space"].includes(id)) {
        this._showPicker(id);
        return;
      }
      const snap = this.snapshot();
      this.close();
      this.run(id, snap);
    }

    /* -------------------------------------------------------------- picker */
    async _showPicker(id) {
      const s = this.s;
      if (!s) return;
      s.view = "picker";
      s.down = false;

      let rows = [];
      let title = "";
      let empty = "";
      try {
        if (id === "splitoth" || id === "t_split") {
          title = "Split view with\u2026";
          empty = "There are no other tabs to split with.";
          rows = this._tabRows(s.tab);
        } else {
          title = s.tab ? "Move to Space\u2026" : "Open in Space\u2026";
          empty = "There are no other Spaces.";
          rows = await this._spaceRows();
        }
      } catch (e) {
        console.error("[ZenLinkMenu] picker error:", e);
        rows = [];
      }
      if (this.s !== s) return; // closed while we were waiting
      if (!rows.length) {
        this.close();
        this.toast(empty);
        return;
      }

      // Replace the menu with the picker panel.
      for (const child of Array.from(s.root.children)) if (child.localName !== "style") child.remove();
      s.geo = null;
      s.itemEls = [];
      s.labelEl = null;

      const panel = h("div", { class: "zlm-picker" });
      panel.append(h("div", { class: "zlm-head" }, title));
      let input = null;
      if (rows.length > 8) {
        input = h("input", { class: "zlm-filter", type: "text", placeholder: "Filter\u2026", spellcheck: "false" });
        panel.append(input);
      }
      const list = h("div", { class: "zlm-rows" });
      const rowEls = [];
      for (const row of rows) {
        const icon = row.iconEl || h("span", { class: "zlm-ico" });
        const el = h("div", { class: "zlm-row pick" }, icon, h("span", { class: "zlm-rowtext" }, row.label));
        el.zlmPick = row.pick;
        el.zlmText = row.label.toLowerCase();
        list.append(el);
        rowEls.push(el);
      }
      panel.append(list);
      s.root.append(panel);

      // Position next to where the menu was, then keep it fully on screen.
      const W = window.innerWidth;
      const H = window.innerHeight;
      panel.style.left = clamp(s.px + 12, 8, Math.max(8, W - 300)) + "px";
      panel.style.top = clamp(s.py - 20, 8, Math.max(8, H - 120)) + "px";
      const r = panel.getBoundingClientRect();
      panel.style.left = clamp(r.left, 8, Math.max(8, W - r.width - 8)) + "px";
      panel.style.top = clamp(r.top, 8, Math.max(8, H - r.height - 8)) + "px";
      s.panel = panel;

      if (input) {
        input.addEventListener("input", () => {
          const q = input.value.trim().toLowerCase();
          for (const el of rowEls) el.hidden = q !== "" && !el.zlmText.includes(q);
        });
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            const first = rowEls.find((el) => !el.hidden);
            if (first) {
              e.preventDefault();
              this._pickRow(first);
            }
          }
        });
        input.focus();
      }
    }

    _pickRow(el) {
      const s = this.s;
      if (!s || !el.zlmPick) return;
      const snap = this.snapshot();
      const pick = el.zlmPick;
      this.close();
      Promise.resolve()
        .then(() => pick(snap))
        .catch((e) => {
          console.error("[ZenLinkMenu] action failed:", e);
          this.toast("That didn't work: " + (e && e.message ? e.message : e));
        });
    }

    _onPickerUp(e) {
      const s = this.s;
      if (!s) return;
      if (e.button === s.button) s.down = false;
      const row = e.target && e.target.closest ? e.target.closest(".zlm-row.pick") : null;
      if (row && (e.button === 0 || e.button === 1 || e.button === s.button)) {
        e.preventDefault();
        e.stopPropagation();
        this._pickRow(row);
        return;
      }
      const inPanel = e.target && e.target.closest ? e.target.closest(".zlm-picker") : null;
      if (inPanel) return; // header, filter box, scrollbar...
      this.close();
    }

    // forTab: the sidebar tab the menu was opened on, if any.
    _tabRows(forTab) {
      const cur = forTab || gBrowser.selectedTab;
      const all = Array.from(gBrowser.visibleTabs || gBrowser.tabs);
      const tabs = all.filter(
        (t) =>
          t !== cur &&
          !t.closing &&
          !t.hidden &&
          !t.hasAttribute("zen-empty-tab") &&
          !t.hasAttribute("zen-glance-tab") &&
          !(forTab && t.hasAttribute("zen-essential"))
      );
      return tabs.map((tab) => {
        let src = "";
        try {
          src = gBrowser.getIcon(tab) || tab.getAttribute("image") || "";
        } catch (e) {
          src = "";
        }
        const iconEl = src ? h("img", { class: "zlm-ico", src, alt: "" }) : h("span", { class: "zlm-ico" });
        return {
          label: (tab.label || tab.getAttribute("label") || "New Tab").slice(0, 120),
          iconEl,
          pick: (snap) => (snap.tab ? this.splitTabPair(snap.tab, tab) : this.splitWith(snap, tab)),
        };
      });
    }

    async _spaceRows() {
      const zw = window.gZenWorkspaces;
      if (!zw) throw new Error("Spaces are not available");
      let list = zw.getWorkspaces ? zw.getWorkspaces() : [];
      if (list && typeof list.then === "function") list = await list;
      if (!Array.isArray(list)) list = (list && list.workspaces) || [];

      let activeId = null;
      try {
        let a = zw.getActiveWorkspace ? zw.getActiveWorkspace() : zw.activeWorkspace;
        if (a && typeof a.then === "function") a = await a;
        activeId = a && typeof a === "object" ? a.uuid : a || null;
      } catch (e) {
        activeId = null;
      }

      return list
        .filter((ws) => ws && ws.uuid && ws.uuid !== activeId)
        .map((ws) => {
          const ico = typeof ws.icon === "string" ? ws.icon : "";
          const isEmoji = ico && ico.length <= 4 && !/^[\w:/.\-]+$/.test(ico);
          const iconEl = isEmoji ? h("span", { class: "zlm-ico emoji" }, ico) : h("span", { class: "zlm-ico" });
          return {
            label: String(ws.name || "Space").slice(0, 80),
            iconEl,
            pick: (snap) => (snap.tab ? this.moveTab(snap.tab, ws) : this.openInSpace(snap, ws)),
          };
        });
    }

    /* ------------------------------------------------------------- actions */
    _common(snap) {
      const principal = snap.principal || Services.scriptSecurityManager.getSystemPrincipal();
      const params = { triggeringPrincipal: principal };
      if (snap.referrerInfo) params.referrerInfo = snap.referrerInfo;
      return { principal, params };
    }

    async run(id, snap) {
      try {
        const { principal, params } = this._common(snap);
        const tab = snap.tab;
        if (tab && (tab.closing || !tab.isConnected)) return;
        switch (id) {
          case "t_unload":
            await gBrowser.explicitUnloadTabs([tab]);
            break;
          case "t_pin":
            gBrowser.pinTab(tab);
            break;
          case "t_unpin":
            gBrowser.unpinTab(tab);
            break;
          case "t_little": {
            const { ZenLittleWindow } = ChromeUtils.importESModule(
              "resource:///modules/zen/littlewindow/ZenLittleWindow.sys.mjs"
            );
            const win = ZenLittleWindow.open({
              openerWindow: window,
              url: snap.url,
              userContextId: tab.userContextId,
            });
            if (!win) {
              this.toast("Little Zen is turned off in Zen's settings.");
              return;
            }
            // Pinned tabs stay where they are; a normal tab moves into the new window.
            if (!tab.pinned) gBrowser.removeTab(tab);
            break;
          }
          case "glance": {
            if (Services.prefs.getBoolPref("zen.glance.enabled", true) === false) {
              this.toast("Glance is turned off in Zen's settings.");
              return;
            }
            if (!window.gZenGlanceManager) throw new Error("Glance is not available");
            await window.gZenGlanceManager.openGlance({
              url: snap.url,
              triggeringPrincipal: principal,
              clientX: snap.rect.left,
              clientY: snap.rect.top,
              width: snap.rect.width,
              height: snap.rect.height,
            });
            break;
          }
          case "little": {
            const { ZenLittleWindow } = ChromeUtils.importESModule(
              "resource:///modules/zen/littlewindow/ZenLittleWindow.sys.mjs"
            );
            const res = ZenLittleWindow.open({
              openerWindow: window,
              url: snap.url,
              triggeringPrincipal: principal,
            });
            if (res && typeof res.then === "function") await res;
            break;
          }
          case "splitcur": {
            const sv = window.gZenViewSplitter;
            if (!sv || !sv.canSplit) {
              this.toast("Split view isn't available here.");
              return;
            }
            sv.splitLink({ url: snap.url, triggeringPrincipal: principal });
            break;
          }
          case "tab":
            openLinkIn(snap.url, "tab", { ...params, inBackground: false });
            break;
          case "bgtab":
            openLinkIn(snap.url, "tab", { ...params, inBackground: true });
            break;
          case "window":
            openLinkIn(snap.url, "window", { ...params });
            break;
          case "private":
            openLinkIn(snap.url, "window", { ...params, private: true });
            break;
          case "copy":
            Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(snap.url);
            this.toast("Link copied");
            break;
          case "t_bookmark":
          case "bookmark":
            await PlacesUIUtils.showBookmarkDialog(
              {
                action: "add",
                type: "bookmark",
                uri: Services.io.newURI(snap.url),
                title: snap.title || snap.url,
                hiddenRows: ["description", "location", "keyword"],
              },
              window
            );
            break;
        }
      } catch (e) {
        console.error("[ZenLinkMenu] action '" + id + "' failed:", e);
        this.toast("That didn't work: " + (e && e.message ? e.message : e));
      }
    }

    async splitWith(snap, otherTab) {
      const sv = window.gZenViewSplitter;
      if (!sv || !sv.canSplit) {
        this.toast("Split view isn't available here.");
        return;
      }
      const { principal } = this._common(snap);
      const newTab = sv.openAndSwitchToTab(snap.url, {
        skipRoute: true,
        inBackground: false,
        triggeringPrincipal: principal,
      });
      if (!newTab) {
        this.toast("Couldn't open that link.");
        return;
      }
      sv.splitTabs([otherTab, newTab], undefined, 1);
    }

    splitTabPair(tab, other) {
      const sv = window.gZenViewSplitter;
      if (!sv || !sv.canSplit) {
        this.toast("Split view isn't available here.");
        return;
      }
      sv.splitTabs([tab, other], undefined, 0);
    }

    async moveTab(tab, ws) {
      // Moving the tab you're looking at takes you with it, as Zen's own menu does.
      if (tab === gBrowser.selectedTab) await window.gZenWorkspaces.changeTabWorkspace(ws.uuid, [tab]);
      else await window.gZenWorkspaces.moveTabToWorkspace(tab, ws.uuid);
      this.toast("Moved to " + (ws.name || "Space"));
    }

    async openInSpace(snap, ws) {
      const { params } = this._common(snap);
      const opts = { ...params, skipAnimation: true, skipRoute: true };
      if (typeof ws.containerTabId === "number") opts.userContextId = ws.containerTabId;
      const tab = gBrowser.addTab(snap.url, opts);
      await window.gZenWorkspaces.moveTabToWorkspace(tab, ws.uuid);
      this.toast("Opened in " + (ws.name || "Space"));
    }

    /* --------------------------------------------------------------- toast */
    toast(text) {
      try {
        if (this._toastRoot) {
          try {
            this._toastRoot.hidePopover();
          } catch (e) {
            /* ignore */
          }
          this._toastRoot.remove();
          this._toastRoot = null;
        }
        clearTimeout(this._toastTimer);
        const root = h("div", { id: "zen-linkmenu-toast", popover: "manual" });
        root.append(h("style", {}, CSS), h("div", { class: "zlm-toast" }, String(text)));
        document.documentElement.append(root);
        root.showPopover();
        this._toastRoot = root;
        this._toastTimer = setTimeout(() => {
          try {
            root.hidePopover();
          } catch (e) {
            /* ignore */
          }
          root.remove();
          if (this._toastRoot === root) this._toastRoot = null;
        }, 2400);
      } catch (e) {
        console.error("[ZenLinkMenu] toast failed:", e);
      }
    }
  }

  /* ====================================================================
   * Press and hold on a sidebar tab (browser window only, no actor needed)
   * ==================================================================== */
  function watchTabs(menu) {
    const EVENTS = ["mousemove", "mouseup", "click", "auxclick", "dragstart", "contextmenu"];
    let press = null;

    const block = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const end = () => {
      if (!press) return;
      clearTimeout(press.timer);
      for (const type of EVENTS) window.removeEventListener(type, onEvent, true);
      press = null;
    };
    function onEvent(e) {
      const p = press;
      if (!p) return;
      switch (e.type) {
        case "mousemove":
          p.x = e.clientX;
          p.y = e.clientY;
          if (!p.opened && Math.hypot(p.x - p.downX, p.y - p.downY) > 14) end(); // a drag
          break;
        case "mouseup":
          if (e.button !== p.button) break;
          if (!p.opened) end(); // quick click: Zen handles it as usual
          else setTimeout(() => press === p && end(), 80); // after the click events
          break;
        case "click":
        case "auxclick":
          if (p.opened && e.button === p.button) block(e); // e.g. middle click closing the tab
          break;
        case "dragstart":
          if (p.opened) block(e);
          else end();
          break;
        case "contextmenu":
          if (p.opened) block(e);
          else if (p.button !== 2) end();
          break;
      }
    }

    window.addEventListener(
      "mousedown",
      (e) => {
        end(); // leftover from a release we never saw
        if (menu.s || !e.isTrusted || !readPref(PREF + "tabs", true)) return;
        const trigger = readTrigger();
        if (
          e.button !== trigger.button ||
          e.ctrlKey !== trigger.ctrl ||
          e.altKey !== trigger.alt ||
          e.shiftKey !== trigger.shift ||
          e.metaKey !== trigger.meta
        ) {
          return;
        }
        const tab = e.target.closest?.(".tabbrowser-tab");
        if (!tab || tab.hasAttribute("zen-empty-tab") || tab.hasAttribute("zen-glance-tab")) return;
        // Leave the tab's own buttons (close, reset, mute) alone.
        if (e.target.closest(".tab-close-button, .tab-reset-button, .tab-reset-pin-button, .tab-audio-button")) return;

        const p = { button: e.button, downX: e.clientX, downY: e.clientY, x: e.clientX, y: e.clientY, opened: false };
        press = p;
        for (const type of EVENTS) window.addEventListener(type, onEvent, true);
        p.timer = setTimeout(() => {
          if (press !== p || !tab.isConnected || tab.closing) return;
          p.opened = true;
          menu.openTab(tab, p.x, p.y, p.button);
        }, menu.getConfig().hold);
      },
      true
    );
  }

  /* ====================================================================
   * Styles
   * ==================================================================== */
  const CSS = `
    #zen-linkmenu-root, #zen-linkmenu-toast {
      --zlm-bg: color-mix(in srgb, var(--arrowpanel-background, Canvas) 94%, transparent);
      --zlm-fg: var(--arrowpanel-color, CanvasText);
      --zlm-border: var(--arrowpanel-border-color, color-mix(in srgb, CanvasText 22%, transparent));
      --zlm-accent: var(--zen-primary-color, var(--focus-outline-color, #4f8cff));
      --zlm-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
      font: menu;
      font-size: 13px;
      color: var(--zlm-fg);
    }
    #zen-linkmenu-root {
      position: fixed; inset: 0; width: 100vw; height: 100vh; max-width: none; max-height: none;
      margin: 0; padding: 0; border: 0; background: transparent; overflow: visible;
      user-select: none; -moz-window-dragging: no-drag; cursor: default;
    }
    .zlm-radial { position: absolute; width: 0; height: 0; transform-origin: 0 0; animation: zlm-pop 130ms ease-out; }
    .zlm-disc {
      position: absolute; border-radius: 50%;
      background: color-mix(in srgb, var(--zlm-bg) 45%, transparent);
      border: 1px solid var(--zlm-border);
      backdrop-filter: blur(6px);
    }
    .zlm-dot { position: absolute; width: 6px; height: 6px; left: -3px; top: -3px; border-radius: 50%; background: var(--zlm-fg); opacity: 0.35; }
    .zlm-item {
      position: absolute; width: ${BTN}px; height: ${BTN}px; border-radius: 50%; box-sizing: border-box;
      display: flex; align-items: center; justify-content: center;
      background: var(--zlm-bg); border: 1px solid var(--zlm-border); box-shadow: var(--zlm-shadow);
      transition: transform 90ms ease-out, box-shadow 90ms ease-out;
    }
    .zlm-item.hot {
      transform: scale(1.16);
      background: color-mix(in srgb, var(--zlm-accent) 30%, var(--zlm-bg));
      box-shadow: 0 0 0 2px var(--zlm-accent), var(--zlm-shadow);
    }
    .zlm-label {
      position: absolute; left: 0; transform: translateX(-50%); white-space: nowrap; pointer-events: none;
      padding: 5px 12px; border-radius: 999px; background: var(--zlm-bg); border: 1px solid var(--zlm-border);
      box-shadow: var(--zlm-shadow); opacity: 0; transition: opacity 80ms;
    }
    .zlm-label.show { opacity: 1; }
    .zlm-list, .zlm-picker {
      position: absolute; box-sizing: border-box; padding: 6px; border-radius: 12px;
      background: var(--zlm-bg); border: 1px solid var(--zlm-border); box-shadow: var(--zlm-shadow);
      backdrop-filter: blur(8px); animation: zlm-pop 120ms ease-out; transform-origin: top left;
    }
    .zlm-row {
      height: ${ROW_H}px; box-sizing: border-box; display: flex; align-items: center; gap: 10px;
      padding: 0 10px; border-radius: 8px; white-space: nowrap; overflow: hidden;
    }
    .zlm-row span { overflow: hidden; text-overflow: ellipsis; }
    .zlm-row svg { flex: none; }
    .zlm-row.hot, .zlm-row.pick:hover { background: color-mix(in srgb, var(--zlm-accent) 28%, transparent); }
    .zlm-row[hidden] { display: none !important; }
    .zlm-picker { width: 300px; max-height: min(380px, calc(100vh - 16px)); display: flex; flex-direction: column; }
    .zlm-head { padding: 6px 10px 8px; font-weight: 600; opacity: 0.8; }
    .zlm-filter {
      margin: 0 4px 6px; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--zlm-border);
      background: transparent; color: inherit; font: inherit; user-select: text; -moz-user-focus: normal;
    }
    .zlm-rows { overflow-y: auto; min-height: 0; }
    .zlm-ico { flex: none; width: 16px; height: 16px; border-radius: 4px; background: color-mix(in srgb, var(--zlm-fg) 18%, transparent); object-fit: contain; }
    img.zlm-ico { background: none; }
    .zlm-ico.emoji { background: none; width: 18px; text-align: center; line-height: 16px; font-size: 14px; }
    #zen-linkmenu-toast {
      position: fixed; inset: auto; left: 50%; bottom: 56px; top: auto; right: auto; margin: 0; padding: 0;
      border: 0; background: transparent; overflow: visible; transform: translateX(-50%);
      width: max-content; max-width: 70vw; pointer-events: none;
    }
    .zlm-toast {
      padding: 9px 18px; border-radius: 999px; background: var(--zlm-bg); border: 1px solid var(--zlm-border);
      box-shadow: var(--zlm-shadow); animation: zlm-pop 130ms ease-out;
    }
    @keyframes zlm-pop { from { opacity: 0; transform: scale(0.88); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) {
      .zlm-radial, .zlm-list, .zlm-picker, .zlm-toast { animation: none; }
      .zlm-item { transition: none; }
    }
  `;

  /* ====================================================================
   * Page-side actor registration (done once per browser session)
   * ==================================================================== */
  async function findActorsDir() {
    const chromeDir = Services.dirsvc.get("UChrm", Ci.nsIFile).path;
    const modsDir = PathUtils.join(chromeDir, "sine-mods");
    const probe = "LinkMenuChild.sys.mjs";
    const candidates = [PathUtils.join(modsDir, MOD_FOLDER_ID, "actors")];
    try {
      for (const dir of await IOUtils.getChildren(modsDir)) {
        candidates.push(PathUtils.join(dir, "actors"));
      }
    } catch (e) {
      /* fall through to the candidates we have */
    }
    for (const c of candidates) {
      try {
        if (await IOUtils.exists(PathUtils.join(c, probe))) return c;
      } catch (e) {
        /* try the next one */
      }
    }
    return null;
  }

  async function registerActor() {
    const res = Services.io.getProtocolHandler("resource").QueryInterface(Ci.nsIResProtocolHandler);
    const first = !res.hasSubstitution(RES_NAME);
    if (first) {
      const dir = await findActorsDir();
      if (!dir) throw new Error("could not find the mod's 'actors' folder inside chrome/sine-mods");
      const file = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
      file.initWithPath(dir);
      let uri = Services.io.newFileURI(file);
      if (!uri.spec.endsWith("/")) uri = Services.io.newURI(uri.spec + "/");
      res.setSubstitution(RES_NAME, uri);
    }
    if (!first) return; // another window already set everything up
    // Load the browser-side half now so any problem shows up in the console immediately.
    ChromeUtils.importESModule("resource://" + RES_NAME + "/LinkMenuParent.sys.mjs");
    try {
      ChromeUtils.registerWindowActor(ACTOR_NAME, {
        parent: { esModuleURI: "resource://" + RES_NAME + "/LinkMenuParent.sys.mjs" },
        child: {
          esModuleURI: "resource://" + RES_NAME + "/LinkMenuChild.sys.mjs",
          events: { mousedown: { capture: true } },
        },
        allFrames: true,
        matches: ["*://*/*", "file:///*"],
        // Newer Firefox/Zen refuse to load an actor into web pages unless it says it is safe.
        // (The browser side below also re-checks everything the page sends.)
        safeForUntrustedWebProcess: true,
      });
      console.log("[ZenLinkMenu] ready");
    } catch (e) {
      if (!/already|registered/i.test(String(e && e.message))) throw e;
    }
  }

  /* ====================================================================
   * Start
   * ==================================================================== */
  // Make the page-side helper attach to tabs that were already open before it was registered.
  function attachToOpenPages() {
    const visit = (bc) => {
      try {
        const wg = bc.currentWindowGlobal;
        if (wg) {
          try {
            wg.getActor(ACTOR_NAME).sendAsyncMessage("LinkMenu:Ping");
          } catch (e) {
            /* page type the helper does not cover (about:, etc.) */
          }
        }
        for (const child of bc.children) visit(child);
      } catch (e) {
        /* ignore */
      }
    };
    try {
      for (const br of gBrowser.browsers) {
        if (br.browsingContext) visit(br.browsingContext);
      }
    } catch (e) {
      /* ignore */
    }
  }

  window.gZenLinkMenu = new LinkMenu();
  styleSettingsPage();
  watchTabs(window.gZenLinkMenu);
  syncContextMenuPref();
  const prefObserver = { observe: () => syncContextMenuPref() };
  Services.prefs.addObserver(PREF, prefObserver);
  window.addEventListener("unload", () => Services.prefs.removeObserver(PREF, prefObserver), { once: true });
  registerActor()
    .then(() => {
      attachToOpenPages();
      setTimeout(attachToOpenPages, 3000);
      setTimeout(attachToOpenPages, 10000);
    })
    .catch((e) => console.error("[ZenLinkMenu] setup failed:", e));
})();
