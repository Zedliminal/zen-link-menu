# Link Menu — a mod for Zen Browser

Hold the **middle mouse button** on any link and a menu appears right at your cursor. Slide to an option and let go (or click it) — the link opens exactly how you chose.

A quick middle click still works the normal way (opens the link in a background tab). The menu only appears when you **hold** the button for a moment (300 ms by default).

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

## Settings

Open **Zen Settings → Sine → Link Menu → settings (gear)**:

- **Menu style** – *Radial* (a circle of icons around the cursor) or *List* (a panel next to the cursor)
- **How to choose** – *Release the button over an option*, or *keep the menu open, then click an option*
- **Hold time** – type a number of milliseconds (100 to 3000, default 300)
- **Option 1–12** – pick which action goes in each position (radial: option 1 is at the top, then clockwise; list: top to bottom). Set a position to *(empty)* to hide it. An action used twice only shows once.

Press **Esc** (or click outside the menu) to close it without doing anything.

## Install

1. Zen Settings → Sine → turn on **Allow unsafe JS** (this mod needs it) and restart if asked.
2. In Sine, choose **Install from GitHub** and paste this repository's address, `Zedliminal/zen-link-menu`.
3. **Restart Zen** once after installing (the mod registers a small helper that watches for the middle-button hold).

## Troubleshooting

Press **Ctrl+Shift+J** to open the Browser Console. After a restart you should see `[ZenLinkMenu] ready`. If you see `[ZenLinkMenu] setup failed`, copy that line when asking for help.
