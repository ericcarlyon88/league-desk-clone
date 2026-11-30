/**
 * Writes ui-designs/design-system.html and one folder per page, each with a standalone mockup.
 *
 *   npx tsx ui-designs/_build/build.ts            # HTML only
 *   npx tsx ui-designs/_build/build.ts --shots    # also phone.png (390 px) and desktop.png (1280 px) per page
 *
 * Screenshots need Microsoft Edge or Chrome (BROWSER_PATH to override). All data is SAMPLE (see data.ts).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as P from "./pages";

const ui = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const PAGES: { folder: string; build: () => string }[] = [
  { folder: "home", build: P.home },
  { folder: "seasons", build: P.seasons },
  { folder: "season", build: P.seasonPage },
  { folder: "owners", build: P.owners },
  { folder: "owner", build: P.ownerPage },
  { folder: "hardware", build: P.hardware },
  { folder: "articles", build: P.articles },
  { folder: "article", build: P.article },
  { folder: "playoff-chances", build: P.playoffChances },
  { folder: "admin", build: P.adminHome },
  { folder: "admin-health", build: P.adminHealth },
  { folder: "admin-schedule", build: P.adminSchedule },
  { folder: "admin-hardware", build: P.adminHardware },
  { folder: "admin-admins", build: P.adminAdmins },
  { folder: "admin-audit", build: P.adminAudit },
];

const written: { file: string; kb: number }[] = [];
const ds = P.designSystem();
writeFileSync(join(ui, "design-system.html"), ds);
written.push({ file: "design-system.html", kb: Math.round(ds.length / 1024) });
for (const p of PAGES) {
  mkdirSync(join(ui, p.folder), { recursive: true });
  const html = p.build();
  writeFileSync(join(ui, p.folder, `${p.folder}.html`), html);
  written.push({ file: `${p.folder}/${p.folder}.html`, kb: Math.round(html.length / 1024) });
}
for (const w of written) console.log(`  ${w.file.padEnd(40)} ${w.kb} KB`);

if (process.argv.includes("--shots")) {
  const browser = [
    process.env.BROWSER_PATH,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((p): p is string => Boolean(p) && existsSync(p!));
  if (!browser) throw new Error("No Edge or Chrome found. Set BROWSER_PATH.");
  const tmp = join(ui, "_build", ".tmp");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const common = ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--virtual-time-budget=6000"];
  /** Loads the page in an iframe of the given width; the harness reports the page's full height in its title. */
  const harness = (src: string, w: number, h: number) => {
    const f = join(tmp, `h-${w}.html`);
    writeFileSync(
      f,
      `<!doctype html><html><head><meta charset="utf-8"><title>0</title><style>html,body{margin:0;background:#0b0d12}iframe{border:0;display:block;width:${w}px;height:${h}px}</style></head><body>` +
        `<iframe id="f" src="${pathToFileURL(src).href}"></iframe><script>var f=document.getElementById('f');f.onload=function(){setTimeout(function(){` +
        `var d=f.contentDocument;document.title=String(Math.max(d.documentElement.scrollHeight,d.body.scrollHeight));` +
        `if(d.body.scrollWidth>${w})document.title+=' WIDE '+d.body.scrollWidth;},1500)}</script></body></html>`,
    );
    return f;
  };
  const measure = (src: string, w: number) => {
    const out = execFileSync(browser, [...common, `--window-size=${w},900`, "--dump-dom", pathToFileURL(harness(src, w, 900)).href], { encoding: "utf8", timeout: 90_000 });
    const t = /<title>([^<]*)<\/title>/.exec(out)?.[1] ?? "0";
    return { h: parseInt(t, 10) || 2000, wide: t.includes("WIDE") ? t : "" };
  };
  const shoot = (src: string, w: number, scale: number, maxH: number, out: string) => {
    const m = measure(src, w);
    const h = Math.min(m.h, maxH);
    execFileSync(browser, [...common, `--force-device-scale-factor=${scale}`, `--window-size=${w},${h}`, `--screenshot=${out}`, pathToFileURL(harness(src, w, h)).href], { stdio: "ignore", timeout: 120_000 });
    return { ...m, shot: h };
  };
  const targets = [{ folder: ".", file: "design-system.html" }, ...PAGES.map((p) => ({ folder: p.folder, file: `${p.folder}.html` }))];
  for (const t of targets) {
    const src = join(ui, t.folder, t.file);
    const base = t.folder === "." ? join(ui, "design-system") : join(ui, t.folder, t.folder);
    const phone = shoot(src, 390, 2, 7000, `${base}-phone.png`);
    const desk = shoot(src, 1280, 1, 14000, `${base}-desktop.png`);
    console.log(`  ${t.file.padEnd(28)} phone ${phone.h}px${phone.shot < phone.h ? ` (shot ${phone.shot})` : ""}${phone.wide ? ` !! ${phone.wide}` : ""} · desktop ${desk.h}px${desk.shot < desk.h ? ` (shot ${desk.shot})` : ""}`);
  }
  rmSync(tmp, { recursive: true, force: true });
}
