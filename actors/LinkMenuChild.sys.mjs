/* Link Menu - page side (runs inside the web page's process).
 *
 * Watches for "the trigger button pressed and HELD on a link" (middle button by
 * default, configurable). After the hold time it tells the browser window
 * (LinkMenuParent) to show the menu, and it blocks what the click would normally
 * do. A quick click (shorter than the hold time) is left completely alone.
 */

const HTML_NS = "http://www.w3.org/1999/xhtml";
const SVG_NS = "http://www.w3.org/2000/svg";
const ALLOWED_SCHEMES = new Set(["http:", "https:", "ftp:", "file:"]);
const MOVE_CANCEL_PX = 14; // moving further than this before the hold time ends cancels the menu
const PRESS_EVENTS = [
  "mousemove", "mouseup", "auxclick", "click", "dragstart", "selectstart", "contextmenu", "pagehide",
];

export class ZenLinkMenuChild extends JSWindowActorChild {
  _press = null;
  _seq = 0;
  _lastDownKey = "";

  // Pages that were already open when the mod registered do not get the static
  // "mousedown" listener, so also attach one by hand. The duplicate that fresh
  // pages receive is ignored in _onDown.
  actorCreated() {
    try {
      const win = this.contentWindow;
      if (win) win.addEventListener("mousedown", this, true);
    } catch (e) {
      /* ignore */
    }
  }

  /* ---------------------------------------------------------------- events */
  handleEvent(event) {
    try {
      switch (event.type) {
        case "mousedown":
          this._onDown(event);
          break;
        case "mousemove":
          this._onMove(event);
          break;
        case "mouseup":
          this._onUp(event);
          break;
        case "auxclick":
        case "click":
          this._onClick(event);
          break;
        case "dragstart":
          // Once the menu is open, moving with the left button must not drag the link.
          if (this._press && this._press.opened) event.preventDefault();
          else this._end();
          break;
        case "selectstart":
          if (this._press && this._press.opened && !this._press.done) event.preventDefault();
          break;
        case "contextmenu":
          this._onContextMenu(event);
          break;
        case "pagehide":
          if (this._press && !this._press.opened) this._end();
          break;
      }
    } catch (e) {
      console.error("[ZenLinkMenu] page-side error:", e);
      this._end();
    }
  }

  receiveMessage(msg) {
    if (msg.name === "LinkMenu:Done") {
      const press = this._press;
      // Menu closed (Esc, for example) with the button still down: keep blocking,
      // or letting go would follow the link. The release cleans this up.
      if (press && press.opened && !press.released) press.done = true;
      else this._end();
    }
    return undefined;
  }

  didDestroy() {
    this._end();
    try {
      const win = this.contentWindow;
      if (win) win.removeEventListener("mousedown", this, true);
    } catch (e) {
      /* the window is already gone */
    }
  }

  /* ------------------------------------------------------------- mouse down */
  _onDown(event) {
    // The same click can arrive through two listeners: handle it once.
    const key = event.timeStamp + "|" + event.screenX + "|" + event.screenY + "|" + event.button;
    if (key === this._lastDownKey) return;
    this._lastDownKey = key;
    if (this._press) {
      // A leftover from an earlier press that never finished.
      this._end();
    }
    // Which button and modifiers count is a setting, checked in _arm.
    if (event.button > 2 || !event.isTrusted) return;
    const win = this.contentWindow;
    if (!win) return;

    const info = this._linkInfo(event);
    if (!info) return;

    const press = {
      id: ++this._seq,
      info,
      button: event.button,
      mods: { ctrl: event.ctrlKey, alt: event.altKey, shift: event.shiftKey, meta: event.metaKey },
      downX: event.clientX,
      downY: event.clientY,
      last: this._point(event),
      timer: null,
      opened: false,
      released: false,
    };
    this._press = press;
    for (const type of PRESS_EVENTS) {
      win.addEventListener(type, this, true);
    }
    this._arm(press);
  }

  async _arm(press) {
    const startedAt = Date.now();
    let cfg = null;
    try {
      cfg = await this.sendQuery("LinkMenu:Config");
    } catch (e) {
      console.error("[ZenLinkMenu] could not read settings from the browser window:", e);
      cfg = null;
    }
    if (this._press !== press) return; // ended while we waited
    if (!cfg || !cfg.enabled) {
      console.log("[ZenLinkMenu] menu is disabled or has no options (settings reply: " + JSON.stringify(cfg) + ")");
      this._end();
      return;
    }
    const trigger = cfg.trigger;
    if (
      !trigger ||
      trigger.button !== press.button ||
      Object.keys(press.mods).some((k) => press.mods[k] !== trigger[k])
    ) {
      this._end(); // some other kind of click: not ours
      return;
    }
    const win = this.contentWindow;
    if (!win) {
      this._end();
      return;
    }
    const delay = Math.max(0, (Number(cfg.hold) || 300) - (Date.now() - startedAt));
    press.timer = win.setTimeout(() => this._fire(press), delay);
  }

  _fire(press) {
    if (this._press !== press) return;
    press.timer = null;
    press.opened = true;
    const { info } = press;
    console.log("[ZenLinkMenu] hold reached, asking the window to show the menu");
    this.sendAsyncMessage("LinkMenu:Open", {
      button: press.button,
      url: info.url,
      title: info.title,
      rect: info.rect,
      pt: press.last,
      principal: info.principal,
      referrerInfo: info.referrerInfo,
    });
  }

  /* ------------------------------------------------------------- mouse move */
  _onMove(event) {
    const press = this._press;
    if (!press || press.done || !event.isTrusted) return;
    press.last = this._point(event);
    if (!press.opened) {
      if (Math.hypot(event.clientX - press.downX, event.clientY - press.downY) > MOVE_CANCEL_PX) {
        this._end();
      }
      return;
    }
    // Menu is open. If the page process still receives the mouse (the button is
    // held), keep the window informed so the hover highlight keeps working.
    this.sendAsyncMessage("LinkMenu:Move", { pt: press.last });
  }

  /* --------------------------------------------------------------- mouse up */
  _onUp(event) {
    const press = this._press;
    if (!press || event.button !== press.button || !event.isTrusted) return;
    if (!press.opened) {
      // A quick click: do nothing, Firefox handles it as usual.
      this._end();
      return;
    }
    press.released = true;
    press.last = this._point(event);
    if (!press.done) this.sendAsyncMessage("LinkMenu:Up", { pt: press.last });
    // The browser fires "auxclick" right after "mouseup"; clean up shortly after.
    const win = this.contentWindow;
    if (win) {
      win.setTimeout(() => {
        if (this._press === press) this._end();
      }, 80);
    }
  }

  /* ------------------------------------------------------- (aux)click block */
  _onClick(event) {
    const press = this._press;
    if (!press || !press.opened || event.button !== press.button) return;
    if (event.type === "click" && event.detail === 0) return; // keyboard activation
    // Stops the link from also opening (and the page's own click handlers from running).
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  _onContextMenu(event) {
    const press = this._press;
    if (!press) return;
    if (press.button !== 2) {
      if (!press.opened) this._end();
      return;
    }
    // Right-button trigger: a held press replaces the context menu; a quick one
    // is cleaned up by mouseup and keeps the normal menu.
    if (press.opened) event.preventDefault();
  }

  /* ---------------------------------------------------------------- cleanup */
  _end() {
    const press = this._press;
    this._press = null;
    if (!press) return;
    const win = this.contentWindow;
    if (press.timer && win) {
      try {
        win.clearTimeout(press.timer);
      } catch (e) {
        /* ignore */
      }
    }
    if (win) {
      for (const type of PRESS_EVENTS) {
        try {
          win.removeEventListener(type, this, true);
        } catch (e) {
          /* ignore */
        }
      }
    }
  }

  /* ---------------------------------------------------------------- helpers */
  // Where the pointer is, in the coordinates of the top-level page.
  _point(ev) {
    let x = ev.clientX;
    let y = ev.clientY;
    let exact = true;
    try {
      let w = this.contentWindow;
      while (w && w.frameElement) {
        const fe = w.frameElement;
        const r = fe.getBoundingClientRect();
        x += r.left + (fe.clientLeft || 0);
        y += r.top + (fe.clientTop || 0);
        w = fe.ownerGlobal;
      }
      if (!w || w.top !== w) exact = false;
    } catch (e) {
      exact = false;
    }
    return { x, y, sx: ev.screenX, sy: ev.screenY, exact };
  }

  // Finds the link under the pointer. Returns null when it is not a link we handle.
  _linkInfo(event) {
    let node = event.composedTarget || event.target;
    for (; node; node = node.flattenedTreeParentNode || node.parentNode) {
      if (node.nodeType !== 1) continue;
      const name = node.localName;
      if (name !== "a" && name !== "area") continue;

      let href = "";
      try {
        if (node.namespaceURI === HTML_NS) {
          href = typeof node.href === "string" ? node.href : "";
        } else if (node.namespaceURI === SVG_NS && name === "a") {
          const base = node.href && node.href.baseVal;
          if (base) href = new URL(base, node.baseURI).href;
        }
      } catch (e) {
        href = "";
      }
      if (!href) continue;

      let scheme = "";
      try {
        scheme = new URL(href).protocol;
      } catch (e) {
        return null;
      }
      if (!ALLOWED_SCHEMES.has(scheme)) return null;

      let title = "";
      try {
        title = (node.textContent || node.getAttribute("title") || node.getAttribute("aria-label") || "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 200);
      } catch (e) {
        title = "";
      }

      let rect = { left: event.clientX, top: event.clientY, width: 1, height: 1 };
      try {
        const r = node.getBoundingClientRect();
        rect = { left: r.left, top: r.top, width: r.width, height: r.height };
      } catch (e) {
        /* keep the fallback */
      }

      let principal = null;
      try {
        principal = node.ownerDocument.nodePrincipal;
      } catch (e) {
        principal = null;
      }

      let referrerInfo = null;
      try {
        referrerInfo = Cc["@mozilla.org/referrer-info;1"].createInstance(Ci.nsIReferrerInfo);
        referrerInfo.initWithElement(node);
      } catch (e) {
        referrerInfo = null;
      }

      return { url: href, title, rect, principal, referrerInfo };
    }
    return null;
  }
}
