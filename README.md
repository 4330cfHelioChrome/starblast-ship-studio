![Starblast Ship Studio](images/readme.png)

# Starblast Ship Studio

An unofficial ship editor for [Starblast.io](https://starblast.io): edit ship editor code and watch the 3D model, the ship color and the
cannon fire follow as you type. A static site on GitHub Pages. No server to run, nothing uploaded.

Part of a small family of tools: the [Starblast Ship Index](https://github.com/4330cfHelioChrome/starblast-ship-index) (browse and compare
every ship) and the [Starblast Sector Index](https://github.com/4330cfHelioChrome/starblast-sector-index) (which sectors are open now).

## Features

- **Live preview**: the code and the 3D model sit side by side (two tabs on a phone). About a third of a second after you stop typing the model is
  rebuilt. The camera angle, the zoom and **Fire** stay as they are, so you can tweak a number and see the result from the same view.
- **Fire**: the cannons shoot from the positions the code gives, at their own rate, speed and damage (bigger damage, bigger shot), as the real game
  draws them. The motion is illustrative.
- **Ship color**: eight swatches and a slider; the color-based textures and the flames follow it. Remembered per browser.
- **Find ship** (Ctrl+K): search every ship of the Ship Index (vanilla and mods) and load its code. The code is read live from the original source (pmgl's Starblast modding repository, or the mod's own script) and is never stored here; the models belong to their authors.
- **Starts from the Fly**, read live the same way (a small built-in example ship is used if it cannot be read). **New ship** goes back to it.
- **One screen**: on a wide, tall window the whole Studio fits without page scrolling; each panel scrolls inside itself.
- **Workspace** (like Roblox Studio's Explorer): a list of every body, wing and ring with hide / show, mirror, cannon and booster tags; filter, rename (F2 or double-click), add, copy, delete.
- **Select in the 3D view**: click a part (Shift+click adds, Ctrl+click toggles, Ctrl+A all, Alt+A none, Ctrl+I invert). The selection is outlined and shows move / rotate / scale handles.
- **Number keys**: 1 Select, 2 Move, 3 Rotate, 4 Scale (also Q / W / E / T). **Invert up/down** (next to the view buttons) turns the drag direction of the camera around; it is remembered.
- **Names first**: in the Workspace the name always comes first and the tags are small letters (M mirror, C cannon, B booster; hover for the meaning). Click the name at the top of Properties (or press F2) to rename the selected part.
- **A camera you can move**: right drag turns the camera, Shift+right drag moves it sideways (touch: one finger turns, two fingers move); a left drag draws a selection box; the wheel zooms towards the cursor; Numpad . frames the selection; Home resets. With the view focused, arrow keys move the camera and + / - zoom. **Ctrl+wheel** sets how fast the wheel zooms (remembered).
- **While Alt is held**, the section a click would pick is outlined in yellow (dashed) and named in the corner of the 3D view.
- **Number boxes calculate**: type `20 + 60 * 2` (also `( )`, `/`, `%`, `^`, `pi`) in any number box and press Enter: it becomes 140. In lists, separate the entries with commas: `10 + 5, 20 * 2`.
- **Alt shows every point**: while Alt is held, all the model's points are drawn (Alt+click picks a section).
- **Devices**: the Studio and the Ship Index adapt to phones, tablets, laptops and big screens (touch targets, safe areas, landscape). On a touch screen the **Multi** and **Section** buttons act like Shift and Alt for the next taps.
- **Fire** is always in the tool row (shortcut Ctrl+F; F alone frames the selection, or fills an end in Edit mode). It is greyed out, with a tooltip, when the ship has no cannon. Properties shows two clearly different modes for a part: **Whole part** (amber) and **Section N** (cyan box); switch with the tabs at the top.
- **X-ray** (button under the 3D view, Alt+Z): see through the hull, with the edges of every face drawn.
- **Hiding**: the eye in the Workspace or H hides a part, **Isolate** (Shift+H) hides everything but the selection, **Show all** (Alt+H) brings everything back. The **Show** menu under the 3D view hides a whole kind (bodies, wings, rings) or just the **booster flames** for a moment; hidden parts are only hidden in the preview and the picture, the code is not changed (OBJ / FBX / modding exports always contain the whole ship).
- Colors stay in the page's navy / gray / white theme (selection, section box and Fire button included).
- **Free editing, not tied to symmetry**: the game builds every wing, and every body that sits off center (offset.x not 0), twice. For **bodies** there is a way the game itself shows one-sided ships: a body whose offset.x is 0 is not mirrored, and its sections (`position.x`) can lie to one side. **Mirror off** and **Separate into two** (P, or the Workspace button) therefore write exactly that: ordinary single bodies (`name` and `name_L`) with offset.x = 0 and their sideways place in the sections, so what you see here is what the game shows, also after Save / export. Moving such a body sideways (G, handles) shifts its sections, and Mirror on makes it a mirrored pair again. **Wings** cannot be one-sided in the game (it always builds both sides): turning Mirror off for a wing only works in this Studio's preview (`mirror: false`), and the modding export says so; use a body for one-sided wing shapes.

- **Mirrored parts do not split**: moving mirrored parts sideways (G, handles, a typed number) separates them first (see Separate), so the halves travel together: Ctrl+A, Ctrl+D, G, X moves a whole copy of the ship sideways.
- **Snap**: the Snap button (Shift+Tab) with a step of 1 / 2 / 5 / 10 / 25 units snaps moves to the step, turns to 5° and scales to 0.1; holding Ctrl while dragging switches snapping for a moment.
- **Array** (Alt+D or the Workspace button): repeat the selected parts N times, each copy moved by an offset (X / Y / Z) from the one before.
- **Camera**: you can now turn all the way under the ship (there is a Bottom view button, Ctrl+Numpad 7). Hovering a move / turn / scale handle highlights it and says which one it is, and the locked axis of a G / R / S operation is drawn as a dashed guide line.
- **Groups**: select parts and press **Ctrl+G** (or Group) to bind them; **Ctrl+Shift+G** / Alt+G ungroups. A group shows as a folder in the Workspace (fold it, hide it with its eye, rename it by double-clicking). Clicking a grouped part in the 3D view selects the whole group, so moving, turning or scaling treats it as one; click a single row in the Workspace to pick just one part. Copies and arrays of a group become groups of their own. (The group is stored as a `group` key on each part; the game ignores it.)
- **Scale per axis**: S then X / Y / Z, or dragging one handle of the Scale tool, scales only that direction (X: width, Y: length, Z: height; a wing's X is its span and Y its chord); the center box or plain S scales everything. The Scale box in Properties has All / X / Y / Z factors. Scaling several parts together also scales the gaps between them.
- **The camera stays put while you edit**: scaling or moving a part, undo, hiding and code edits no longer re-fit the view, so zoom, position and angle stay as you left them until you move the camera yourself. A new ship (Find ship, New ship, Open code) fits the view once; **Home** fits it again.
- **G / R / S like Blender**: G moves freely in the plane of the screen (all three axes can change); **X / Y / Z** locks one axis, **Shift+X / Y / Z** moves in the other two (the plane without that axis); a typed number sets the exact value; the mouse drives it as soon as you press the key. S scales all axes, X / Y / Z scales only that one, Shift+X / Y / Z all but that one. The locked axes are drawn as dashed guide lines.
- **Axes in the view**: faint X (red), Y (green) and Z (blue) lines through the ship and a small compass in the corner that turns with the view (the Axes button turns them off).
- **Unsaved changes warning**: reloading or closing the page with changes made since the ship was loaded asks first. Copy code, Download, or Export modding code counts as saving. (Your work is also autosaved in this browser and restored on the next visit.)
- **Selection highlight**: the selected part is shown with a light outline (its border and silhouette) instead of every edge, and the highlight hides itself while you hover or edit a texture. View menu → Selection highlight: Outline / All edges / Off.
- **Floor grid and endless axes**: a grid on the floor (the X / Y plane) and the X, Y, Z axes now run across the whole view. The grid cell follows the zoom, or the snap step when Snap is on (the cell size is written in the corner). The Grid and Axes buttons switch them.
- **Active axes stand out**: during G / R / S, the axes in use (one for X / Y / Z, two for Shift+X / Y / Z) are drawn bright and glowing through the middle of the selection, the others fade.
- **Smoother scaling**: S follows the distance of the mouse from the middle linearly, so starting close to the middle no longer makes the size jump about.
- **Perspective and axis views**: the 3D view is in perspective by default. The compass in the top right has six balls (both ends of X, Y and Z): hover one to highlight it (it says what it does), click it to look along that axis. The number pad does the same (Numpad 1 front, 3 right, 7 top; with Ctrl the opposite side). A view along an axis is orthographic (flat, like Blender); turning the camera by hand (dragging, or Numpad 4 / 6 / 8 / 2) brings perspective back. Numpad 5 switches by hand, Numpad 0 goes back to the angled view. The floor grid follows the perspective.
- **Resizable panels**: drag the gap between the Workspace, the 3D view and Properties / Code to change their widths (double-click a gap to reset; the gaps also take the arrow keys). The sizes are remembered.
- **Speed**: the 3D view is only redrawn when something changes (the booster flames flicker only while Fire is on, or with Options → Animate booster flames); the picture uses at most 1.5 pixels per screen pixel in Auto (Options → Picture: Fast / Always sharp); the code text is written when the Code tab is shown or the browser is idle; a move only rebuilds the parts it touches and keeps the texture buffers; the canvas box is read once instead of after every change; the selection outline is cached; the 3D view draws with fewer pixels when pictures come slowly.
- **Field of view**: zooming with the wheel now moves the camera (a dolly) and leaves the field of view alone; the closer you get, the stronger the perspective, as with a real camera. The field of view is its own setting (View menu → Field of view, 10°–120°, default 35°, remembered). Orthographic views are not affected.
- **Mod ships with a team ring or compiled cannons** (the Prototypes mod): the `teamMarker` bodies (the ring drawn under a ship in team modes) start hidden when a ship is loaded (the eye in the Workspace shows them), and ships whose cannons exist only in the game-compiled form get them as a `lasers` list, so Fire works.
- **Parent and children**: select the children, then the parent last, and press **Ctrl+P** (or Parent); **Alt+P** makes parts free again. Children are listed under their parent, and moving, turning or scaling a parent moves its children with it (turning or scaling several parts works about their common middle). Copying a parent copies its children too. (Stored as a `parent` key; the game ignores it.)
- **Save** (top bar, Ctrl+S): downloads the ship as ship editor code (.txt), ready for the editor's Load ship.
- **Less lag over time**: the 3D view no longer piles up unused graphics-card buffers on every edit (this was what made the page slow down until it was reloaded), and the selection overlay is no longer redrawn on every frame of the flame animation.
- **Loop cut (Ctrl+R)**: like Blender: point at a body or wing, the new section lines are previewed; the mouse **wheel** adds or removes cuts; **click** cuts, **Esc** cancels. Every list of the part (widths, heights, positions, textures ...) gets the in-between values, so the shape stays the same and you get new sections to edit (Alt+click picks one). Works on bodies and wings.
- **Drag and drop in the Workspace**: drag a part onto another part to make it its child (drop on the ship's name to free it again). Selected parts move together.
- **Snap step keys**: **[** and **]** step the snap size down and up (1, 2, 5, 10, 25).
- **Decimal textures** (3.9, 10.24, 12.9 ...): the game reads the texture sheet at `number * 1/8` across, so the decimal part slides the sampling window sideways over the sheet: 3.9 shows (almost) texture 4, 10.5 the right half of 10 beside the left half of 11. The 3D view, the chips and the picker (Decimal part slider) do the same. (Exactly 15 is shown as 13; 15.1 is the real 15.)
- **Program for Windows and Linux**: `download.html` (linked in the footer) finds the newest release of the desktop program on GitHub and offers the installer, the portable file and the AppImage, with install steps. It links only files of that project's releases.
- **Ship materials (preview)**: the *Look* box under the 3D view shows the ship in the materials of the Elite Commander Pass: Zinc (standard: matte, light steel-blue cockpit), Alloy, Carbon, Titanium, Gold. Each has its own grey tones, shine and cockpit colour (Alloy: wide bright white reflections; Carbon: nearly matte and black, with a paler ship colour; Titanium: dark with small hard highlights; Gold: wide yellow bands, red parts turn orange and yellow). Set from pictures and a recording of the game. A Laser selector (Single, Double, Digital, Lightning) lays a laser picture over every shot and its trailing pieces. A preview only (not in the ship code, not in exports; a PNG picture of the 3D view shows it); approximations made from pictures of the game, and no game files are used. Lit dashes of the colour-based textures (10, 11, 18) are drawn as glowing dashes.
- **Help and guide**: a short description under the title, a **Help** button (quick cards for the main controls) and a **Guide** page (`guide.html`) with every tool and shortcut. The guide is also in Korean, Spanish, Russian, Portuguese and French (`guide-ko.html`, `guide-es.html`, `guide-ru.html`, `guide-pt.html`, `guide-fr.html`; linked at the top of every guide).
- **Tidier Workspace buttons**: + Add ▾ (Body, Wing, Ring), Copy, Delete, Link ▾ (Parent, Unparent, Group, Ungroup) and More ▾ (Separate mirror, Array, Isolate, Show all); the shortcuts are written in the menus.
- **Grid in axis views**: in a view along an axis (compass ball or number pad) the view is orthographic and the grid is drawn on the plane you are looking at (e.g. the Y / Z plane from the right). Turning the camera by hand brings back perspective and the floor grid.
- **Speed**: the 3D view is only redrawn when something changes (the booster flames flicker only while Fire is on, or with Options → Animate booster flames); the picture uses at most 1.5 pixels per screen pixel in Auto (Options → Picture: Fast / Always sharp); the code text is written when the Code tab is shown or the browser is idle; a move only rebuilds the parts it touches and keeps the texture buffers; the canvas box is read once instead of after every change; the selection outline is cached; the 3D view draws with fewer pixels when pictures come slowly.
- **The selected part in the code**: the code box draws an outline around the lines of the selected parts (and scrolls to them when you pick a part).
- **A new ship keeps your camera**: loading another ship (Find ship, New ship, Open code) fits it in the view but keeps your angle, zoom, position and perspective / orthographic mode.
- **More Blender keys**: Shift+A add menu, Shift during G / R / S for fine control (a tenth), Shift+G select same kind, { / } add parent / children, Numpad / local view, Z X-ray, Shift+F / Shift+E grid / axes, Shift+C reset camera, Ctrl+O open, Ctrl+E export. In Edit mode: X delete rings, Shift+D copy rings, Numpad + / - select more / fewer rings.
- **Ramming ships**: Basics → Attack → Ramming (dash) edits the ship's `specs.ship.dash` (rate, burst speed, speed, acceleration, initial energy, energy), as in the Barracuda's code. **F** fills an open end, **M** merges rings at their middle (Edit mode).
- **Speed**: the 3D view is only redrawn when something changes (the booster flames flicker only while Fire is on, or with Options → Animate booster flames); the picture uses at most 1.5 pixels per screen pixel in Auto (Options → Picture: Fast / Always sharp); the code text is written when the Code tab is shown or the browser is idle; a move only rebuilds the parts it touches and keeps the texture buffers; the canvas box is read once instead of after every change; the selection outline is cached; the 3D view draws with fewer pixels when pictures come slowly.
- **Fast with big ships**: like Blender, only what changed is built and sent to the graphics card again (one part while you drag it), and the coloured code only draws the lines in sight.
- **Blender-like layout**: a menu bar (File, Edit, Add, View, Help), a two-line header on the 3D view with the mode (Object / Edit), tools, Pivot, Snap, Proportional, Camera ▾ and Look ▾ (material, laser, ship colour), a status bar with the keys for what you are doing, panel gaps you can drag, and Properties sections that fold.
- **More editing**: proportional editing (O), mirror editing, bevel (Ctrl+B) in Edit mode; pivot and snap-to-points in Options; Align / Distribute; a Check button for likely problems. The buttons under the 3D view are grouped into Edit, Show and Camera.
- **Textures out**: Export → Texture map (PNG) and 3D model with textures (OBJ + MTL + PNG, UVs point into the 8 × 8 sheet; tinted tiles are saved in the current ship color); OBJ and FBX now carry those UVs.
- **Guide with pictures** (guide-img/): the screen, every tool, Edit mode, options, devices and a shortcut table by topic, with pictures of the current Studio.
- **Code folding**: lines that end with `:` get a margin arrow to fold their block; Fold parts / Unfold buttons in the Code tab. Folds are for reading (the whole code is kept; typing or a Workspace change opens them).
- **Floating windows** dock with Roblox-style guides: drag one and targets appear at the edges and between docked windows, a blue preview shows where it will go; tear the Workspace, the 3D view or the Properties / Code column off (the ⧉ button or drag the title), move, resize and dock them back; the layout is remembered.
- **Join (Ctrl+J)** makes the selected bodies (same number of sides) one body; **right-click** a part (or a Workspace row) for a menu of the tools with their keys, including the ring tools in Edit mode.
- **Reference images**: add with + Add → Reference image… or by dropping a file on the 3D view. They are listed in the Workspace (under References), picked, moved (G) and scaled (S) like other elements, shown in the front, side or top view over or behind the ship, and belong to nothing: not in the ship code, not in any export. They stay in this browser.
- **Basic shapes**: Shift+A (or + Add) adds a cube, sphere, cylinder or plane as a body. In Edit mode E extrudes the selected rings. Optional (Options → Wrap the pointer): during G / R / S the pointer wraps round the view (browser pointer lock, which shows the browser's own Esc note; Esc cancels).
- **Edit mode (Tab)**: select a body, wing or ring and press Tab (or the Edit button). The other parts turn see-through and the part shows its sections as rings of points. Click a ring (Shift adds, A selects all) and G / S move or scale the selected rings; Alt+click one point and G pulls just that point (the ring stretches towards it, the opposite side stays). Tab or Esc leaves.
- **One value at a time**: Alt+click a part in the 3D view to pick a single section of it (one entry of each list: width, height, position, texture, ...). The section is outlined, Properties shows only that entry, and G / S move or scale just that section. Alt+click it again or press Esc to go back to the whole part.
- **Blender-style editing**: **G** move, **R** rotate, **S** scale; then **X / Y / Z** locks an axis, a typed number sets the exact value, Enter or click applies, Esc or right click cancels, Ctrl snaps. Tools on the bar: Select (Q), Move (W), Rotate (E), Scale (T). Shift+D copies, X / Delete deletes, H hides (Alt+H shows all), Numpad 1 / 3 / 7 / 5 change the view, Ctrl+Z / Ctrl+Shift+Z undo and redo.
- **Textures you can see**: every texture entry in Properties is shown as a small picture with its number; click one to pick another from a grid of all 64 textures, "+" adds one for the next section, × removes one.
- **Upgrades none vs full**: with nothing selected, Properties shows the ship's basics (name, tier, model, size, scale, mass) and every stat as two boxes, no upgrade and full upgrade, with the change in percent. Damage and DPS of all cannons are worked out for both. A cannon's damage and speed are two boxes the same way. Number boxes also take Up / Down (Shift ×10, Alt ×0.1). The **Upgrade** switch above the 3D view (None / Full / Range) shows the cannon preview and its figures at no upgrade, full upgrade, or anything between. The None / Full / Change header shares the rows' columns, so Change stays aligned and is not cut off in a narrow panel.
- **Properties**: location, angle, shape arrays, texture, propeller (booster) and the cannon (damage, rate, type, speed, number, error, angle, recoil) of the selected part; with nothing selected, the ship's name, tier, size, scale and specs. Edits apply to all selected parts of the same kind.
- **Export** (menu): modding code (`.js`, the ship as a JSON string in a mod's `ships` list), PNG (also with a transparent background), OBJ and binary FBX (X = sideways, Y = up, Z = along the ship; the nose points to -Z; one mesh, UVs included, no textures).
- **Turning picture / video**: Export → Turning picture (GIF) or Turning video (WebM) saves the ship turning one full circle. **New ship ▾** offers templates (fighter, interceptor, gunship, ram); **Report a bug ↗** opens a prefilled GitHub issue.
- Edits in the workspace rewrite the code box (comments are not kept) and can be undone with Ctrl+Z (outside the code box).
- **Editor features**: code is colored like in VS Code (keys, numbers, strings, keywords, comments). **Tab** indents (Shift+Tab outdents, also for several selected lines), **Enter** keeps the indentation and goes one level deeper after a `:`. **Brackets and quotes close themselves (typing the closing one steps over it, Backspace between a pair removes both, a selection is wrapped). Autocomplete** suggests the ship keys that fit the place (Ctrl+Space opens the list; Up/Down, Tab or Enter accept, Esc closes). Press Esc, then Tab, to move the focus out of the box.
- **Find and replace** (Ctrl+F in the code): matches are highlighted; Enter / Shift+Enter for the next / previous one, Replace, Replace all,
  match case. The model follows every replacement.
- **Open code**: paste ship editor code (CoffeeScript, or JavaScript that sets `model`), a ship object (JSON) or a modding script. The page works
  out which it is; a script with several ships gives a list to pick from. Ships from a script or JSON become editor code you can edit.
- **Copy, Download, New ship**: copy the code, save it as a `.txt` (for the ship editor's *Load ship*), or start again from the example ship.
- **Autosave**: your code is kept in this browser (local storage) and comes back on the next visit. It never leaves the browser.
- Works on phones: pinch to zoom, double tap to reset the view, larger touch targets.

## How it works

The page reads the code on every change: CoffeeScript is compiled in the page (CoffeeScript, MIT), then the result is run in a Web Worker, which has no
access to the page or its storage and is stopped after 3 seconds. The ship object it returns goes to `model.js`, a port of the ship editor's
geometry (bodies, wings, tori, mirrored parts, booster flames and cannons) drawn with WebGL, with a 2D canvas fallback.

The model is an approximation: the shape follows the ship editor, but the textures are new drawings in the same style (cut out of the wiki's
texture chart at run time where the browser can read it), not the game's own files. To use a ship in the game, load it in the
[official ship editor](https://starblast.io/shipeditor/).

## Development

```
node --test      # unit tests (node:test, no packages to install)
node build.js    # writes the site to dist/
```

`index.html` is the whole app (one inline script); `model.js`, `textures.js` and `parse.js` are plain scripts that also work as Node modules, so
the tests can load them. `.github/workflows/pages.yml` tests, builds and deploys to GitHub Pages on every push; a weekly run keeps the workflow
from being switched off. In the repository settings, set Pages to deploy from **GitHub Actions**.

## Credits and licenses

Unofficial; not affiliated with Neuronality. Starblast is a game by Neuronality; the ship editor's file format and the texture chart belong to
their authors. This project is MIT licensed (see `LICENSE`). Bundled in `vendor/`: [JSON5](https://github.com/json5/json5),
[js2coffee](https://github.com/js2coffee/js2coffee) and [CoffeeScript](https://coffeescript.org) (all MIT), and IBM Plex Sans (SIL Open Font
License). Pages use no cookies and no analytics.

## Releasing (website and desktop program together)

Work goes to the `dev` branch (preview at `/preview/`). To release both at once: **Actions → Release both → Run workflow**, enter the version (for example `0.1.4`), and run it first as a **dry run** (the default). Notes come from `release-notes/<version>.md` on `dev` (or the short text field). Untick *Dry run* to publish: the website's `main` gets `dev`, the Pages site is rebuilt, and the desktop repository gets the new Studio, the version and the tag, which starts its installer build and release.

One-time setup: create a fine-grained personal access token with **Contents: read and write** for the `starblast-ship-studio-desktop` repository only, and save it in this repository as the Actions secret `DESKTOP_TOKEN`. The workflow file must be on `main` to appear in Actions (it arrives with the first release).
