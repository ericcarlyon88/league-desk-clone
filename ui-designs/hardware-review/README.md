# Hardware review

**In the admin (Dec 6, 2026):** `/admin/hardware/review` serves `template.html` filled with the live awards table
(`src/lib/hardware/review.ts`), adds a Player pills tab, and a **Save to site** button that applies names, tiers,
points, steps, cadence, rules, status, order and the pill look (audited). New awards, deletions, the Milestone tier and
no-stack groups are reported back, not applied. The standalone `index.html` below is the Dec 5 snapshot.

A standalone page (not a change to the live site) for Eric to review every award and banner and mark up changes:
drag awards between tiers or reorder them, edit name, tier, points, steps, cadence and rule, change status
(Enabled / Paused / Retired), add and delete awards. Edits stay in the browser; the Changes tab turns them into a
change list (and a full JSON list) to copy back to Claude. **Load JSON** (Changes tab: upload, drop or paste)
reads a full list back in, checks every award (id, name, tier, status, whole-number points, three steps), shows what it
changes against the site's list, and replaces the current edits only when confirmed. Nothing here writes to the site or the database.

- `index.html`: the page. Open it in a browser; it needs no server.
- `template.html`: the page source. `data.json`: what only the running site knows. `build.ts`: puts them together.
- Rebuild: `npx tsx ui-designs/hardware-review/build.ts`

## The data

- Names, tiers, points, milestone steps, cadence and rule text: `hardware-design/awards-spec.json`, the file the site
  seeds the `awards` table from.
- Catalog order and status of every award: copied from the test site's `/admin/hardware` on Dec 5, 2026 (all 66
  enabled, points as in the spec).
- Times won and owners per award, and every banner hung (13 league champions, 13 East, 13 West, 5 founding
  members): copied from the test site's `/hardware` catalog and banner pages the same day.

The build stops and writes nothing if the copied list doesn't name exactly the spec's 66 awards, or if the number of
banners copied for a banner award differs from the times won the site shows. The art is the site's own renderer
(`src/components/hardware/hardware-styles.ts`, `division-banner.ts`), bundled into the page, so a trophy redraws
when its tier, name or points change.

## UI Moments patterns used

| Pattern | Where |
|---|---|
| Status Dot (Astryx) | Every award's status, the summary pills, the banner awards, the change counts |
| Leaf Tabs | Hardware / Banners / Changes, the status filter, the art style |
| Drawer (bottom sheet on phones, side panel on desktop) | The award editor; swipe down to close |
| Search as you type | Filter awards by name, rule, cadence, id or tier (press /) |
| Plan Picker (radio cards) | Status and tier in the editor |
| Copy Button + Toast | Copy change list, copy full JSON, and a notice after every move, delete or undo |
| Ripple Pad | Buttons |
| Drag to reorder | The ⠿ handle (mouse, pen or touch); arrow keys on the handle do the same |
