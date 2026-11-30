# Hardware v2 handoff: Chrome cards and Halo rings (Nov 30, 2026)

Rollout phase 6 (hardware). This adds a second art set beside the approved illustrated marks in `../HANDOFF.md`.
Every rule in that file still applies: data rules, points, tiers, permanence of grants and the admin
enabled / disabled / archived states. This file only covers how the awards are drawn.

> **Status (Nov 30, 2026):** Eric approved the v2 art and asked for it to be built. Steps 1 to 5 below are done:
> the art lives in `src/components/hardware/` (the export script imports it from there), Barlow Condensed is loaded,
> `site_settings` holds the look (`cards` by default) and whether guests see points (hidden by default), and
> Admin › Hardware switches both and sets each award's enabled / disabled / archived status, all audited. The data
> model changes in step 6 are in `drizzle/0008_hardware_v2.sql`. The award rules themselves (grants) are still to come.

## What's here

```
hardware-design/v2/
  art/hardware-art.ts           the art: data + renderCard() / renderRing() → SVG strings (no DOM, no React)
  art/HardwareMark.tsx          React client component: one award as a card or a ring, with pointer tilt
  scripts/export-hardware.ts    checks the art against awards-spec.json, writes the files below
  svg/cards/{file}.svg          C2 Chrome trading cards, animated (70 files)
  svg/rings/{file}.svg          D2 Halo rings, animated (70 files)
  png/cards/{file}.png          still cards, 440 px wide, transparent (for social cards, email, print)
  png/rings/{file}.png          still rings, 440 px, transparent
  manifest.json                 every file: award id, name, tier, step, points, ring stone
  preview.html                  every mark on one page, with a Cards / Rings switch (open in a browser)
```

`{file}` is the award id (`the-champs-cup`). Milestone ladders also have `{id}-bronze`, `{id}-silver` and
`{id}-gold`; the bare `{id}` file is the same art as `{id}-gold`. 58 awards + 12 steps = 70 files per style.
Heartbreaker is `heartbreaker` (the old art called it `robbed`).

Regenerate everything after any change to the art or the spec:

```bash
npx tsx hardware-design/v2/scripts/export-hardware.ts          # SVGs, manifest, preview
npx tsx hardware-design/v2/scripts/export-hardware.ts --png    # also PNGs (uses Edge or Chrome; BROWSER_PATH to override)
```

The script stops before writing anything if an award id, name, tier, points value or milestone step differs from
`hardware-design/awards-spec.json`. The art can't drift from the spec.

`npm run typecheck` already covers these files (the tsconfig includes `**/*.ts`); they pass today.

## The two looks

Both looks cover all 58 awards, and the admin chooses which one the whole site shows.

| | C2 Chrome cards | D2 Halo rings |
|---|---|---|
| Tier shown by | frame metal, art colour, foil, 9-pip rank meter, "TIER n OF 9" | stone and cut (canary diamond … coal), enamel band colour |
| Award shown by | large icon, name on the band, points in the hex badge | white inlaid icon on the stone, name engraved round the band |
| Shape | 110 : 152 (portrait) | square |
| Readable down to | about 80 px wide (text), icon to ~48 px | about 32 px (icon); band text needs 120 px |
| Best for | trophy shelves, award pages, the moment an award is granted | rankings tables, chips, dense grids, owner headers |

Tiers (keys match `awards-spec.json`): `dynasty`, `allpro`, `legendary`, `contender`, `starter`, `rookie`,
`bench`, `practicesquad`, `waiverwire`.

### Motion

Motion is SVG SMIL inside the art, so it plays inline and inside a plain `<img>`. Only **earned** marks move.

- Every card: the foil drifts (top four tiers, silver and gold steps), and a sweep of light crosses the card every 5 s.
- Every ring: the halo turns slowly while a sparkle chases round it, a glint crosses the stone, and the main sparkle pulses.
- Dynasty (cards and rings): gold lights travel round the edge, plus turning gold rays, a glowing crown and rising
  embers on the card, and a breathing gold aura on the ring.
- All-Pro: marquee lights round the edge and a pulse ring, plus sweeping spotlights and falling confetti on the card.
- Gold milestone cards: twinkling sparkles.
- `HardwareMark` adds a 3D tilt and glare that follow the pointer (mouse and pen, not touch; marks 80 px and wider).
- Visitors with *reduce motion* turned on get still art (the component checks `prefers-reduced-motion`).

### States

These match the admin rules in `../HANDOFF.md`. Earned marks are never removed.

| `state` | When | Look |
|---|---|---|
| `earned` | the owner holds it and the award is enabled | full colour, animated |
| `locked` | catalog view of an award the viewer's owner hasn't earned | darkened, padlock |
| `paused` | the owner holds it, but the award is **disabled** | grey, pause badge, still |
| `retired` | the owner holds it, but the award is **archived** | greyed, "RETIRED" band, still |

## Using it in the app

### 1. Copy the art in

```
hardware-design/v2/art/hardware-art.ts  →  src/components/hardware/hardware-art.ts
hardware-design/v2/art/HardwareMark.tsx →  src/components/hardware/HardwareMark.tsx
```

Then change `export-hardware.ts` to import from `src/components/hardware/hardware-art` so there's one copy, or keep the
`hardware-design` copy as the source and re-copy after changes. One copy is better.

### 2. Load the display font

The cards print their text in Barlow Condensed. `globals.css` names it in `--font-display`, but nothing loads it
yet. Load it once in `src/app/layout.tsx`:

```tsx
import { Barlow_Condensed } from "next/font/google";
const display = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-barlow" });
// <html lang="en" className={display.variable} style={theme}>
```

and in `globals.css` set `--font-display: var(--font-barlow), "Barlow Condensed", ui-sans-serif, system-ui, sans-serif;`.
The SVGs ask for `'Barlow Condensed','Arial Narrow',Arial`. If you use `next/font`'s generated family name instead,
make sure the font-face name stays "Barlow Condensed" (or change `FONT` in `hardware-art.ts`).
Inside an `<img>`, a browser can't use page fonts, so the exported `.svg` files fall back to Arial Narrow / Arial.
The component draws inline, so it gets the real font.

### 3. Store the admin's choice (cards or rings)

Add a small settings table to `src/db/schema.ts`:

```ts
/** Site-wide settings an admin can change. One row per key. */
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text("updated_by"),
});
```

Run `npm run db:generate` (this makes `drizzle/0008_*.sql`), then `npm run db:migrate`. Seed the default in
`src/db/seed-defaults.ts`, so a fresh install shows cards:

```ts
await db.insert(siteSettings).values({ key: "hardware_style", value: "cards" }).onConflictDoNothing();
```

Read and write it in `src/lib/settings.ts`:

```ts
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { siteSettings } from "@/db/schema";
import type { HardwareStyle } from "@/components/hardware/hardware-art";

export async function getHardwareStyle(db: Db): Promise<HardwareStyle> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.key, "hardware_style"));
  return row?.value === "rings" ? "rings" : "cards";
}

export async function setHardwareStyle(db: Db, style: HardwareStyle, actor: string) {
  await db
    .insert(siteSettings)
    .values({ key: "hardware_style", value: style, updatedBy: actor })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value: style, updatedBy: actor, updatedAt: new Date() } });
}
```

Add a test beside the others (`src/lib/settings.test.ts`, using the in-memory PGlite as `db.test.ts` does): the
default is `cards`, and setting `rings` then reading it returns `rings`.

### 4. The admin control

Add a page, `src/app/admin/(secure)/hardware/page.tsx`, and an action, `actions.ts`. Editors and owners can change it
(`edit-content`); viewers see it read-only. Every change goes in the audit log.

```ts
// actions.ts
"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { audit } from "@/lib/auth/accounts";
import { requireAdmin } from "@/lib/auth/web";
import { getHardwareStyle, setHardwareStyle } from "@/lib/settings";

export async function setHardwareStyleAction(form: FormData) {
  const me = await requireAdmin("edit-content");
  const style = form.get("style") === "rings" ? "rings" : "cards";
  const db = await getDb();
  const before = await getHardwareStyle(db);
  await setHardwareStyle(db, style, me.username);
  await audit(db, me.username, "hardware-style-changed", "hardware_style", { from: before, to: style });
  revalidatePath("/", "layout"); // every public page re-renders with the new look
}
```

The page shows the current choice as two large radio cards. Each shows a sample (The Champs Cup and The Sacko,
drawn with `HardwareMark` in that style) and a Save button that posts to the action. Add
`<a href="/admin/hardware">Hardware</a>` to the nav in `src/app/admin/(secure)/layout.tsx`. Use real
`<input type="radio">` + `<label>` elements so the control works by keyboard.

Put the per-award **enabled / disabled / archived** controls from `../HANDOFF.md` on the same page later. They decide
`state` (see below), not the look.

### 5. Draw the marks

Public pages are server components. Read the style once and pass it down; `HardwareMark` is the only client part.

```tsx
import { HardwareMark } from "@/components/hardware/HardwareMark";
import { getHardwareStyle } from "@/lib/settings";

const style = await getHardwareStyle(db);
// for each grant the owner holds:
<HardwareMark
  style={style}
  award={{ id: award.id, name: award.name, tier, pts }}  // tier: one of the 9 keys; pts: "+100" / "−40"
  step={grant.step ?? null}                                // "bronze" | "silver" | "gold" for ladder grants
  state={stateFor(award, grant)}                           // see the table above
  width={style === "cards" ? 150 : 112}
/>
```

- **Points label:** use the award's points with a real minus sign (`−40`, not `-40`). On cards it must be four
  characters or fewer, so ladders use the step's points and Landlord shows `+8` (the "per rival" belongs in the
  caption). Read the number from the data, never type it.
- **State:** `earned` if the award is enabled, `paused` if disabled, `retired` if archived. In the catalog, use
  `locked` for awards the selected owner hasn't earned.
- **Sizes:** cards at 110–180 px on shelves and award pages. In tables and chips, use rings at 32–56 px, or cards
  with `animate={false}`. A card under 80 px can't show its text.
- **Many on one page:** 70 animated marks run smoothly on a desktop. For long tables, pass `animate={false}`, or
  animate only the first screenful.
- **Accessibility:** each SVG has `role="img"` and an `aria-label` with the award, tier, and stone or step. The
  points are drawn as part of the art, so also print the name and points as text beside or under each mark (screen
  readers and search need them), as `preview.html` does.

### 6. Data model notes for phase 6

These are needed for the art, but are not part of it.

- `awards.tier` is still the old 5-value enum (`championship`, `season`, …). Phase 6 replaces it with the 9 tier keys
  above, from `awards-spec.json`.
- `awards.art_key`: set it to the award id. `HardwareMark` uses `award.id` to pick the icon.
- Ladder grants need a step: add `step text` (null, `bronze`, `silver`, `gold`) to `award_grants`. Each step is its
  own grant with its own points, as `../HANDOFF.md` says.
- Award status: `awards.active` (boolean) can't express enabled / disabled / archived. Replace it with a status enum.

## Using the files instead of the component

- `svg/cards/*.svg` and `svg/rings/*.svg` work in `<img src>`, and they animate there. Text falls back to Arial
  Narrow (see step 2).
- `png/` is still art for places that can't take SVG: Open Graph images, email, Slack, printing.
- `manifest.json` lists every file with its award, tier, step and points, for anything that needs to look them up.

## Checklist before calling it done

- [ ] Eric has approved the v2 art.
- [ ] `npx tsx hardware-design/v2/scripts/export-hardware.ts` passes the spec check.
- [ ] Admin › Hardware switches the public site between cards and rings, and the change is in the audit log.
- [ ] A viewer-role admin can see the setting but can't change it.
- [ ] Earned, locked, paused and retired all render, and only earned marks move.
- [ ] With *reduce motion* on (OS setting), nothing moves.
- [ ] Barlow Condensed is loaded, so the card text isn't in a fallback font.
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.
