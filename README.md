# Garden Letters

A word left in the grass for a friend — a fast, dependency-free recreation of
[garden.koshish.dev](https://garden.koshish.dev/).

Type a word (≤48 chars), pick **Cut grass** or **Flowers** (white / pink / yellow /
lilac / mixed), optionally drag on the lawn to draw by hand, then send the link.
Whoever opens it sees only the lawn, and the word grows/cuts itself in left-to-right
order, with **Watch again** and **Write one back** afterwards.

Layout: controls live in a left panel (desktop) / bottom sheet (mobile), the lawn
fills the stage. The panel’s **Punjab map** row is a stamp tool: tap the map, then
tap the lawn to stamp Punjab’s outline there — as a cut swathe or a ring of flowers,
following the selected style/colour (a ghost preview follows your cursor while it
is armed). It is an ordinary stroke, so Undo removes it and share links carry it
(in gift links it traces itself after the word). Outline simplified from district
boundaries in [udit-001/india-maps-data](https://github.com/udit-001/india-maps-data)
(CC-BY-SA); dots mark Amritsar and Ludhiana.

**Settings** (in the panel, under the map) configure the letter itself: the word
font for the active mode (Script / Serif / Sans / Mono — flowers and cut grass each
keep their own), font weight (Regular/Bold), and flower size or cut width,
whichever applies to the mode. Settings persist on the device and
travel inside share links (as an `fn` field; older links simply use defaults), so
the recipient sees the letter exactly as styled.

How the text appears (as in the reference video): every change — typing (300 ms
after the last keystroke), switching style or colour, opening a gift link (after
1.4 s of plain lawn), *Watch again* — restarts one left-to-right sweep of
`0.7 s + 0.17 s/char` (max 2.6 s). Cut grass mows in behind a soft, ghosting front
(≈0.9 s feather); flowers sprout at the leftmost tip and bloom in a moving front,
each flower unfurling rim→heart over 0.6 s with a small overshoot pop.

## Run

No build step, no dependencies — just static files:

```sh
npx serve .            # or:  python -m http.server 5173
```

Then open the printed localhost URL. Serve over http(s), not `file://`
(module scripts and clipboard/share need a real origin).

## Links

- Copy-link / share produces `?m=…`. Plain links are base64url JSON in the same
  format as the original site, so letters you copy there open here and vice versa.
  Busy letters (long hand-drawn strokes, map stamps) would otherwise make very
  long URLs, so the sender first simplifies cut strokes (Douglas–Peucker — invisible
  at swathe width), thins dense flower points, and deflates the JSON (`?m=v2.…`),
  tightening further only until the link fits ~1800 characters — comfortable for
  chat apps. No server or database is involved; older and plain links still decode
  here exactly as before. (A `v2.` link opened on the original site shows a plain
  lawn, since it only understands the plain format.)
- Plain links also work: `?say=For%20you&s=flowers&c=Pink` (`s=cut` is the default style).
- Extras: `?still` freezes the wind, `?t=12.5` freezes a moment in time.

## Performance notes

- WebGL2 grass: every blade is a springy rod simulated on the GPU (transform feedback,
  ping-pong state), bent by the same procedural gusts that drive the drifting leaf light.
- Blade count adapts to device (cores, memory, mobile, software rasterizer) and the
  frame loop sheds blades / pixels if the frame rate drops, restoring them when it recovers.
- Flowers are single instanced quads shaded procedurally (three petal rings + heart)
  instead of dozens of instances per flower.
- The leaf-shadow light is computed in-shader — no 180 KB image asset to download.
- Rendering pauses naturally when the tab is hidden; the sim catches up with a capped
  number of substeps, and `prefers-reduced-motion` starts the wind calm.
- If WebGL2 is unavailable, a 2D-canvas fallback renders the same lawn, words and drawing.

Known difference from the original: the little “how many people are here” counter needs a
backend endpoint, so it is omitted rather than faked on a static page.

## Files

- `index.html` — page, controls, gift/edit modes
- `style.css` — paper-and-serif styling matching the reference
- `app.js` — word layout, flower planting, cut painting, link packing, WebGL2 + 2D renderers
