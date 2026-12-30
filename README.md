<div align="center">

# Link Menu

Hold the **middle mouse button** (or the trigger you pick) on any link and a menu appears right at your cursor. Slide to an option and let go (or click it) — the link opens exactly how you chose.

A quick click still works the normal way. The menu only appears when you **hold** the button for a moment (300 ms by default).

<a href="https://zen-browser.app/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/heyitszenithyt/zen-browser-badges/fb14dcd72694b7176d141c774629df76af87514e/light/zen-badge-light.png" />
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/heyitszenithyt/zen-browser-badges/0f5b49cb097c80a21607c90b97cbca2752182c5b/dark/zen-badge-dark.png" />
    <img alt="Made for Zen Browser" src="https://raw.githubusercontent.com/heyitszenithyt/zen-browser-badges/0f5b49cb097c80a21607c90b97cbca2752182c5b/dark/zen-badge-dark.png" width="150" />
  </picture>
</a>


<p>
  <a href="https://github.com/CosmoCreeper/Sine"><img src="https://img.shields.io/badge/Install%20With-Sine-f76f53?style=flat-square&labelColor=18181b" alt="Install With Sine" /></a>
  <a href="https://github.com/Zedliminal/zen-link-menu/blob/main/LICENSE"><img src="https://img.shields.io/github/license/adam-adrian/zen-tab-archive?style=flat-square&color=f4f4f5&labelColor=18181b" alt="MIT License" /></a>
</p>

</div>

> [!WARNING]
> **Coded by AI.** All of the code in this repo is written by AI. So far I only manually review the design, behavior, UI, and UX.

## What the menu can do

| Option | What it does |
|---|---|
| Open in Glance | Opens the link in Zen's Glance overlay |
| Open in Little Zen | Opens the link in a Little Zen window |
| Split view with current tab | Opens the link in a new tab and splits it with the tab you're on |
| Split view with another tab… | Shows a small tab picker at the cursor, then splits the new link tab with the tab you pick |
| Open in new tab / background tab | Normal new tab, focused or not |
| Open in new window / private window | |
| Copy link | Copies the link address |
| Bookmark link… | Opens Zen's bookmark dialog for the link |
| Open in another Space… | Shows a Space picker, then opens the link there without switching Spaces |

## Tab menu

Hold the same trigger on a tab in the sidebar to get: Unload tab, Move to Space, Bookmark tab, Turn into Little Zen, Pin/Unpin tab and Split view with another tab. It uses the List style by default, which fits better at the screen edge, and can be turned off in the settings.

- Turn into Little Zen reloads the page in the new window. Normal tabs are closed afterwards; pinned tabs and Essentials stay.
- Essentials only offer Unload, Bookmark and Little Zen.
- With a left-click trigger, pressing a tab also selects it.

## Settings

Open **Zen Settings → Sine → Link Menu → settings (gear)**:

- **Open the menu by holding** – *Middle mouse button* (default), *Left click*, *Right click*, or *Custom*
- **Custom trigger** – pick Left, Middle or Right, and tick any of Control, Alt and Shift. Shift isn't offered with Right (Firefox reserves it), and some desktops grab certain modifier + drag combos. Side buttons aren't supported.
- **Menu style** – *Radial* (a circle of icons around the cursor) or *List* (a panel next to the cursor)
- **How to choose** – *Release the button over an option*, or *keep the menu open, then click an option*
- **Hold time** – type a number of milliseconds (100 to 3000, default 300)
- **Option 1–12** – pick which action goes in each position (radial: option 1 is at the top, then clockwise; list: top to bottom). Set a position to *(empty)* to hide it. An action used twice only shows once.

Press **Esc** (or click outside the menu) to close it without doing anything.

> [!NOTE]
> With a right-button trigger on Linux or macOS, the mod turns on `ui.context_menus.after_mouseup`, so context menus open when you release the button. Picking another trigger (or disabling the menu in its settings) restores it. If you uninstall the mod while using a right-button trigger, reset that pref in `about:config`.

## Install

1. Zen Settings → Sine → turn on **Allow unsafe JS** (this mod needs it) and restart if asked.
2. In Sine, choose **Install from GitHub** and paste this repository's address, `Zedliminal/zen-link-menu`.
3. **Restart Zen** once after installing (the mod registers a small helper that watches for the button hold).

## Troubleshooting

Press **Ctrl+Shift+J** to open the Browser Console. After a restart you should see `[ZenLinkMenu] ready`. If you see `[ZenLinkMenu] setup failed`, copy that line when asking for help.
