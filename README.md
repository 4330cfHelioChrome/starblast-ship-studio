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
- **Editor features**: code is colored like in VS Code (keys, numbers, strings, keywords, comments). **Tab** indents (Shift+Tab outdents, also for several selected lines), **Enter** keeps the indentation and goes one level deeper after a `:`. **Autocomplete** suggests the ship keys that fit the place (Ctrl+Space opens the list; Up/Down, Tab or Enter accept, Esc closes). Press Esc, then Tab, to move the focus out of the box.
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
