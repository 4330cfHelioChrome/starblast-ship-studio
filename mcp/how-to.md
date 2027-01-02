# How a Starblast ship is written

A ship is one object. write_ship takes it as JSON, or as ship editor code (CoffeeScript that returns `model`).

    { "name": "Arrow", "level": 1, "model": 1, "size": 1.2,
      "specs": {
        "shield":    { "capacity": [75, 100], "reload": [2, 3] },
        "generator": { "capacity": [40, 60],  "reload": [10, 15] },
        "ship":      { "mass": 60, "speed": [125, 145], "rotation": [110, 130], "acceleration": [100, 120] } },
      "bodies": { "main": { ... } }, "wings": { "main": { ... } } }

- A pair [a, b] is the stat without upgrades and with all of them. `level` is the tier (1 to 7); tier 7 ships have no upgrades. `size` scales the whole ship in the game.
- generator = energy: a shot costs its damage in energy, so capacity decides the burst and reload the damage per second that can be kept up.

## Axes
x: sideways (right is +), y: along the ship (NEGATIVE is the nose, positive the tail), z: up. Lengths are free units; a ship is usually 100 to 250 long from nose to tail.

## bodies
A tube through a row of sections from front to back. All lists have one entry per section and the same length.

    "main": { "section_segments": 12, "offset": { "x": 0, "y": 0, "z": 0 },
      "position": { "x": [0,0,0,0,0], "y": [-80,-70,-20,40,60], "z": [0,0,0,0,0] },
      "width": [0,10,24,20,12], "height": [0,8,16,14,10], "texture": [4,10,2,17], "propeller": true }

- `position.y` is measured from `offset.y`. width and height are half sizes (radii). Start or end with width 0 and height 0 to close an end.
- `section_segments`: the number of sides (6 to 16), or a list of angles such as [45,135,225,315] for a box.
- `offset.x` other than 0: the game builds the body twice, mirrored left and right. Write only one side.
- `propeller: true`: an engine flame at the rear. `vertical: true`: the body stands upright. `angle`: turned by degrees.
- `laser`: a cannon at the first section, shooting ahead:
  { "damage": [6,8], "rate": 3, "type": 1, "speed": [140,170], "number": 1, "recoil": 0, "error": 0 }
  type 1 = stream (light, quick), 2 = pulse (heavy, slow). rate: volleys per second. number: shots at once; with number > 1, angle is the width of the fan in degrees. A mirrored body has two cannons. recoil: 0 to 200, pushes the ship back.

## wings
Always built on both sides. n lengths need n + 1 widths and positions.

    "main": { "length": [50,20], "width": [60,35,15], "angle": [-10,10], "position": [0,15,40],
      "doubleside": true, "offset": { "x": 12, "y": 10, "z": 0 }, "bump": { "position": 30, "size": 10 }, "texture": [11,63] }

length: outwards per segment. width: from front to back at each joint. angle: up or down in degrees. position: how far each joint is swept back. bump: the thickness.

## Ramming ships
A ship without cannons can have a dash: specs.ship.dash = { "rate": 2, "burst_speed": [160,200], "speed": [120,150], "acceleration": [70,70], "initial_energy": [50,75], "energy": [20,30] }. The generator must hold more than initial_energy.

## Textures (a number per strip between two sections, or one number for all)
0 to 5: greys from light to black (1, 2 hull; 3, 4 dark metal). 6: sand. 7: dark blue. 8: windows on grey. 9: cockpit glass. 12: light bars. 13: pale stripes. 14: blue lenses. 15: near black. 62: red.
In the ship colour: 63 plain, 10 and 11 panels with lights, 18 dark panels with lights, 16 dark with dashes, 17 engine glow (good for the last strip of an engine). 111: rainbow.

## Exact colors, lights and zones (optional, beside texture; one value, or a list with one value per segment; null = nothing)
- `color`: "#ff8800" paints the segment in that exact color and hides its texture. Not for cockpit glass.
- `glow`: "#40e0ff" is the color of its lights instead of the ship colour; only textures 10, 11, 16, 17 and 18 and the liveries with lights have any.
- `zone`: what the surface is: hull (main surfaces), trim (secondary, wing fronts), accent (parts in the ship colour), glass (cockpit), metal (frames), gun, nozzle (engine exhausts). hull, trim and accent get fine panel lines. Ship skins of the game are painted zone by zone, so give every part a zone.
- `livery`: the new, detailed textures, shown instead of `texture` (-1 keeps the texture; keep the texture list filled in). The top of a picture points to the front of a body; on a wing the left edge touches the ship and the bottom is the front.
  Hull plates: 0 white with rivets, 1 grey, 2 dark, 13 white and worn, 14 dark and scratched, 17 white for wings. Ship colour: 3 plates, 4 and 18 with arrows, 19 with black stripes, 23 with an emblem.
  Markings: 5 dark stripe along, 6 hazard stripes at the front, 7 number 47, 22 emblem. Technical: 8 vents, 9 mesh, 20 bolted panel, 12 hot metal for engines, 15 cockpit glass.
  Lights: 10 row of round lights across, 11 and 21 line of lights along, 16 wing with lights at its front edge, 36 light strip, 37 many windows, 38 three lights, 39 bright window.
  With a band in the ship colour: on white 40 along, 41 front part, 42 arrow; worn white 43 along, 44 across, 45 front part; grey 46 along, 47 front part, 48 across; dark 49 along, 50 front part, 51 across; wings 52 front edge, 53 tip, 54 both, 55 tip and lights; dark wings 56 tip, 57 front edge.
- Keep some of the ship colour (63) visible from the top: it tells friends from foes in team games.

### Painting a ship (paint_ship)
Shape first, paint afterwards: a ship with plain textures alone looks unfinished. looks_chart shows every livery with its number.
1. `guess_zones: true` gives every segment a zone. Correct it where it is wrong: { "parts": ["fin"], "zone": "accent" }.
2. One stroke per zone: { "on_zone": "hull", "livery": 0 }, { "on_zone": "trim", "livery": 2 }, { "on_zone": "accent", "livery": 3 }, { "on_zone": "glass", "livery": 15 }, { "on_zone": "nozzle", "livery": 12 }. Keep to one family of plates (white 0, 13, 17, 40 to 45, 52 to 55; grey 1, 46 to 48; dark 2, 14, 49 to 51, 56, 57) and one contrast.
3. A few details: one or two markings (5, 6, 7, 22, 42), vents or mesh (8, 9) near the engines, lights (10, 11, 21, 36 to 38) with a `glow`, the edges of the wings (52 to 57). Not on every part.
4. `color` only for what must have one exact color in every team; it hides the plates, so use little of it.

## What looks good
- Many smaller bodies make a ship: hull, cockpit (texture 9, on top: z above 0), 2 engines (propeller, last texture 17), cannons with slim barrels, then wings and small fins.
- Let parts overlap a little, so that nothing floats beside the hull. Look at it with view_ship after every larger change.
- Mix greys (1 to 4), panels (10, 11) and a little plain ship colour (63) at wing tips.

## A good way to work
Build in steps, not in one go: write_ship with the hull and the specs, then edit_ship for one group of parts at a time (cockpit, engines, cannons, wings, details), two to five parts per call. If the Starblast Ship Studio program is running on this computer, the user sees every part grow there as you add it. Do not open a browser to build.

start_ship or write_ship, view_ship, edit_ship, view_ship ..., then paint_ship, then test_flight, fly_ship, fight_aliens and duel (against a ship of the same tier; about half of the rounds won is balanced), then edit the specs and test again, then open_in_studio.

## Folders and series
- A ship in a folder is called "Folder/Ship". make_folder makes one (also with a color and an icon), move_ship moves or renames. With the Studio program they are in its ship library, where the user sees them.
- A series is an upgrade tree: a folder with Tier 1 to Tier 7. make_series makes it and can copy ships into it; build new ones in place with the name "Series/Tier 2/Ship". The number of a ship is its tier and its place there: 101, 201, 202 ... edit_series orders the ships and chooses upgrades (at most two each; without a choice the game takes the two at about the same place in the next tier).
- Every ship but the first needs an upgrade that leads to it. Usual are 1 ship in tier 1, 2 in tier 2, 3 to 5 in tiers 3 to 6, a few in tier 7.
- Give the ships of a series something in common (shape of the cockpit, livery family, glow) and let size, mass, shield and damage grow from tier to tier: read_series with figures compares them. At the end export_series writes the mod.
