/* Link Menu - browser side bridge.
 * Receives messages from LinkMenuChild and hands them to the menu controller
 * (window.gZenLinkMenu, created by js/link-menu.uc.js in each browser window).
 */

export class ZenLinkMenuParent extends JSWindowActorParent {
  _controller() {
    const browser = this.browsingContext && this.browsingContext.top && this.browsingContext.top.embedderElement;
    const win = browser && browser.ownerGlobal;
    const ctl = win && win.gZenLinkMenu;
    return ctl ? { ctl, browser } : null;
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
