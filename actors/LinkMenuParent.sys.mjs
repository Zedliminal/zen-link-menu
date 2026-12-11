/* Link Menu - browser side bridge.
 * Receives messages from the page-side helper and hands them to the menu
 * controller (window.gZenLinkMenu, created by js/link-menu.uc.js in each
 * browser window).
 */

export class ZenLinkMenuParent extends JSWindowActorParent {
  // Finds the browser window (and the tab's <browser>) this page belongs to.
  _controller() {
    let browser = null;
    let win = null;
    try {
      browser = (this.browsingContext && this.browsingContext.top && this.browsingContext.top.embedderElement) || null;
    } catch (e) {
      browser = null;
    }
    try {
      win = (browser && browser.ownerGlobal) || null;
    } catch (e) {
      win = null;
    }
    let ctl = win && win.gZenLinkMenu;
    let how = "tab's own window";

    if (!ctl) {
      // Fallback: the most recently used browser window that has the mod loaded.
      how = "fallback to most recent window";
      try {
        const recent = Services.wm.getMostRecentWindow("navigator:browser");
        if (recent && recent.gZenLinkMenu) {
          win = recent;
          ctl = recent.gZenLinkMenu;
          if (!browser) browser = recent.gBrowser.selectedBrowser;
        }
      } catch (e) {
        /* ignore */
      }
    }
    if (!ctl) {
      console.log(
        "[ZenLinkMenu] could not find the menu controller (tab browser found: " +
          !!browser +
          ", window found: " +
          !!win +
          ")"
      );
      return null;
    }
    if (how !== "tab's own window") console.log("[ZenLinkMenu] window lookup used: " + how);
    return { ctl, browser };
  }

  receiveMessage(msg) {
    const found = this._controller();
    if (!found) return msg.name === "LinkMenu:Config" ? { enabled: false } : undefined;
    const { ctl, browser } = found;
    try {
      switch (msg.name) {
        case "LinkMenu:Config":
          return ctl.getConfig();
        case "LinkMenu:Open":
          console.log("[ZenLinkMenu] opening menu for " + (msg.data && msg.data.url));
          ctl.open(this, browser, msg.data);
          break;
        case "LinkMenu:Move":
          ctl.onRemoteMove(browser, msg.data);
          break;
        case "LinkMenu:Up":
          ctl.onRemoteUp(browser, msg.data);
          break;
      }
    } catch (e) {
      console.error("[ZenLinkMenu] error handling " + msg.name + ":", e);
    }
    return undefined;
  }
}
