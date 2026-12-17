# Changelog

## Unreleased

- Engine enum pins are dropdowns with the editor's names, and SpawnActor is titled as in the editor.
- Click a value on an unwired pin (text, number, name, colour, vector) to change it on the graph.
- Self references are drawn as the editor draws them, and nodes without a colour of their own take the
  engine's pure or function colour.
- Click a bool's checkbox on a node, such as a Branch condition, to tick or untick it.
- Double-click a variable node to see or set its default value; "What this graph needs" lists it.
- The double right-click window lets you edit a node's raw text and apply it to the graph.
- Longer terms of service and privacy policy, without the draft notices.
- **Feedback** now opens a GitHub issue form instead of the built-in form. `FEEDBACK_URL` changes where it goes.
- **Save as image**: the picture icon on a graph downloads all of it as a PNG.
- Maintainers enrol at `/admin/setup` with a deployment `ADMIN_KEY` and sign in with a two-factor code.
  Existing maintainers must enrol before the admin pages open again. `admin:reset-2fa` covers a lost phone.
- Email is configured with `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM`
  (replaces `SMTP_URL` and `MAIL_FROM`).
- The default port is 3024, and data lives in `blueprinthub` instead of `data` (Docker volume included).
  Move your old folder before starting.
- Drag over empty space to select nodes (right-drag now pans), Ctrl+A to select all, Delete to remove.
- Create and Edit: paste nodes straight onto a graph; the raw text is folded away below it.
- Ctrl+V over your own graph works without pressing the pencil.
- "Target is …" now shows for real copies of calls to your own events.
- Parent calls, interface messages and event dispatcher nodes are named and laid out as in the editor.
- Development: open pages reload by themselves when code changes.
- A call to your own function or event now says "Target is …", shows `self` on its free Target pin, and a
  call to an event has the event icon.
- C++ files can be added to a blueprint: coloured, copyable, compared between versions, and linked from the
  nodes that call their functions or use their variables.
- Double-click a call to your own custom event to jump to its node, in the same graph or another one.
- One blueprint now holds all its graphs: event graphs, functions, macros and the widget designer, with a
  "My Blueprint" list, tabs, breadcrumb and back and forward. Double-click a function or macro call to open it.
- Widget Blueprint support: a `widget-blueprint` type and the Designer's widget hierarchy.
- The Create and Edit pages have one paste box per graph; comparisons name the graph that changed.
- Removed the third-party graph viewer (`public/vendor/`, `?viewer=old`). Only our own viewer is left.
  Its "Save as image" button went with it.
- Pasting a link to any page now shows a preview picture, not only links to blueprints.
- The README shows how the site works, with screenshots.
- Settings now has **Download my data** (one JSON file) and **Delete my account**.
- Blueprint cards and the sections under a graph can be folded; they start folded on phones.
- Better layout on small screens.
- The How to page lists every graph control, and the home page shows the graph editor and node links.
- Removed the third-party footer credit and notice file; the graph viewer now lives in `public/vendor/graph-render/` with its MIT licence.
- Scrolling over a graph now zooms it, with no Ctrl key needed.
- Right-clicking a graph no longer opens the browser menu.
- Pin tooltips on hover, node comment bubbles, variable nodes drawn like the editor, and a mark on replicated events.
- Double right-click a node to read and copy its raw text; a collapsible "Raw text" card shows the whole paste.
- Delete buttons now ask for a second click, so they work in browsers that show no confirmation dialogs.
- The whole blueprint card opens the blueprint.
- The graph's kind is written in its corner, and a button switches wires between curved and angled.
- Fullscreen, reset view and wire style are icon buttons at the top right of the graph; embed code allows fullscreen.
- Editors can link calls and casts to another blueprint (double-click opens it in a new tab) and mark variables as replicated, from the node's popup.
- "What this graph needs" lists casts and shows node links.
- Star and fork are icon buttons with their counts, shown to everyone.
- SET sits between the execution pins.
- Graph editor for owners and collaborators: move, connect (by dragging, or Shift+click on two pins), disconnect, delete and paste nodes, undo and redo, save as a new version.
- A "?" button on the graph lists the controls.
- Right-click an operator node to convert the comparison or the pin type, as in Unreal's menu.
- A variable can be marked Replicated or RepNotify; RepNotify links the blueprint holding its OnRep function.
- Macros from a project's own library can be linked like functions and casts.
- New graph types: function, function library and macro library.
- Five images per blueprint (was six); they can be inserted into the description. Guests are told why there is no upload button.
- Nodes can be dragged without entering edit mode (not saved unless you may edit); selected nodes get the editor's orange outline.
- Double-clicking an unlinked call or cast node now says so instead of doing nothing.
- `npm run sync:engine-style` pulls the viewer's colours, icons, symbols, sizes and images from an installed engine.
- A "Replicated variables" field: list them and their Get and Set nodes show the replication mark.
- Our own graph viewer is now the default (`?viewer=old` shows the previous one): engine-style nodes with a "Target is …" line.
- The viewer follows the editor's colours, text sizes and node and pin images (`public/img/engine/`, Epic Games); comparisons, math and array functions draw as compact nodes.

## 0.2.0: social (2026-12-16)

- Stars and forks, filed in your own categories; comments; most starred and most discussed lists.
- Collaborators who can edit a blueprint with you, with a node-by-node comparison between versions.
- Related blueprints, suggested from shared assets or linked by hand.
- Images, video links, embed code, save as image and link preview cards with a picture of the graph.
- A list of the variables, functions and assets a graph needs, and the oldest engine that takes it.
- Shareable collections; follow authors and tags and get notifications.
- Fixed: a multipart form could skip the anti-forgery check on forms that take no file.

## 0.1.0: core site (2026-12-16)

- Paste Unreal graphs and view them in the browser: Blueprint, Material, Animation, Behavior Tree, Niagara, MetaSound, PCG.
- Accounts, guest access and optional Google sign-in.
- Workspaces and projects, with public, unlisted and private visibility.
- Version history with protection against overwriting someone else's save.
- Search by text, type, engine, class, tag and author.
- Dark and light themes with your own accent and icon colors.
- Maintainer tools: bans, reports, cleanup, backups.
- Rate limiting on every page, with tighter limits on forms.
