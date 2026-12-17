# Plan: our own graph viewer

Goal: replace `public/vendor/graph-render/` with code and icons that are ours, then delete the folder.

## Status (2026-12-16)
The old viewer and `public/vendor/` are deleted (phase 5), on the owner's request that no code be copied.
First slice is in and is the default since the owner asked for it (`?viewer=old` for the previous one): shared parser, function/pure/event/cast/branch/variable/comment/reroute
nodes, typed wires, pan, zoom, reset. Compact math nodes and engine images are in. Not yet: cast shapes, selection, subgraphs, save as
image, per-graph-type looks, and checks against editor screenshots beyond the first function node.

## Engine values
`scripts/sync-engine-style.ts` generates `public/js/viewer/engine-style.js`, `public/css/engine-style.css` and
`public/img/engine/`. Do not edit those by hand. Layout stays hand-written in `viewer.css`.

## Rules
- Write from the Unreal clipboard text and from our own screenshots of the editor.
- Do not open, copy or translate anything in `public/vendor/`. That keeps the new code free of their licence.
- Engine images are allowed (owner's decision, 2026-12-16), only in `public/img/engine/`. Epic owns them.
- No build step: plain ES modules, served as they are, allowed by the current `script-src 'self'`.
- Paste text is hostile input: set it with `textContent` only, and cap nodes, pins, links and nesting.

## Design
| File (`public/js/viewer/`) | Job |
| --- | --- |
| `parse.js` | Clipboard text to nodes, pins, links and nested graphs. Keeps each node's raw block for copying. |
| `kinds.js` | Node class to title, subtitle, header colour, icon and shape. One table per graph type. |
| `view.js` | Draws nodes as HTML and wires as SVG, on one layer moved by a CSS transform. |
| `input.js` | Pan, wheel and pinch zoom, selection, copy, keyboard. |
| `image.js` | Save as image, drawn on a canvas from the measured layout. |
| `main.js` | `mount(element, text, options)`: the only thing pages call. |

- **One parser.** `parse.js` takes over from `parseNodes` in `src/functions/graph.ts`, so the page, version diff,
  summary and thumbnail agree. Types come from JSDoc (`allowJs` in `tsconfig.json`).
- **HTML plus SVG, not canvas:** text stays sharp and selectable, and our theme CSS applies directly.
- **Fallback node:** any unknown class draws as a title plus its pins, so no paste comes out blank.

## Main risk: node size and spacing
The text stores node positions but not node sizes (comment boxes excepted). If our nodes are wider or taller than
Unreal's, they overlap. So the grid, row height, fonts and padding have to be tuned against editor screenshots
of the same graph. This is most of the visual work.

## Needed from the owner
Only two tiny samples exist (3 Blueprint nodes, 1 Material node). For each graph type, save to `test/fixtures/`:
- the copied nodes as `.txt`, from your own project (no third-party or marketplace content);
- a screenshot of the same selection in the editor, at 1:1 zoom.

Blueprint samples should cover: events, function calls, pure nodes, variables, branch, sequence, loops, casts,
make/break struct, array/map pins, reroutes, comments, timelines, a collapsed graph and a macro.

## Phases
Each phase ends with tests passing and a browser check. `?viewer=old` opens the previous viewer until phase 5.

1. **Parser.** `parse.js`, used by the server too. Done when existing tests pass, plus tests for nested graphs and hostile input.
2. **Blueprint.** Nodes, pins, typed wires, reroutes, comments, default values, pan and zoom.
   Done when the samples match the screenshots with no overlaps.
3. **Page features.** Selection and copy, Reset, fullscreen, resize, subgraph breadcrumbs, touch, keyboard,
   embed, save as image.
4. **Switch.** Material, then Animation, Behavior Tree, Niagara, MetaSound and PCG as samples arrive; types without
   samples use the fallback node.
5. **Remove the old one.** Delete `public/vendor/graph-render/`, its CSS and script tags, the `bue-render`
   selectors, and the "mirrors the vendored viewer" comment in `detect.ts`. Update README, CHANGELOG, FEATURES and guides.

Later, not in this plan: draw version diffs on the graph itself (added, removed and changed nodes highlighted).

## Limits of "no ties"
- Earlier commits still hold the old files, with their licence. Removing them means rewriting git history.
- The session that wrote this plan read parts of the old viewer's zoom code. Build in a fresh session.
