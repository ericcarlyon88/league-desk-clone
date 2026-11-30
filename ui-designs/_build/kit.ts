/**
 * The shared look for every mockup: tokens, CSS, the site header and footer, the admin frame, and small HTML helpers.
 * design-system.html documents all of it. Every page is written as one standalone file with this CSS inlined.
 */
import { AWARDS, TIER_LABEL, renderCard, renderRing, type MarkState, type Step, type TierKey } from "../../src/components/hardware/hardware-art";
import { own } from "./data";

export const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Points from integer hundredths, exactly as ESPN reports them: two decimals, grouped thousands. */
export const f1 = (hundredths: number) => (hundredths / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const pct = (x: number) => (x >= 0.995 && x < 1 ? ">99" : x > 0 && x < 0.005 ? "<1" : String(Math.round(x * 100)));

// ---------------------------------------------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------------------------------------------

export const COLORS = {
  ink: "#0b0d12",
  "ink-2": "#13161d",
  "ink-3": "#1b1f28",
  line: "#2a2f3a",
  "line-2": "#3a404d",
  paper: "#f2efe7",
  muted: "#a19d93",
  gold: "#fbbf24",
  win: "#4ade80",
  loss: "#fca5a5",
  "loss-edge": "#f87171",
  info: "#7dd3fc",
} as const;

export const TIER_COLOR: Record<TierKey, string> = {
  founder: "#a5b4fc",
  dynasty: "#fbbf24",
  allpro: "#4ade80",
  legendary: "#f87171",
  contender: "#e879f9",
  starter: "#38bdf8",
  rookie: "#f59e0b",
  bench: "#e2e8f0",
  practicesquad: "#d97706",
  waiverwire: "#94a3b8",
};

export const TYPE_SCALE = [
  { name: "display-xl", use: "Page title (h1)", css: "800 clamp(40px,9vw,64px)/.95 var(--display)", upper: true },
  { name: "display-l", use: "Section title (h2)", css: "800 26px/1.1 var(--display)", upper: true },
  { name: "display-m", use: "Card title (h3), team names in tables", css: "700 21px/1.05 var(--display)", upper: true },
  { name: "label", use: "Kickers, labels, buttons, table headers", css: "600 13px/1.2 var(--display)", upper: true },
  { name: "stat", use: "Big numbers in stat tiles", css: "800 36px/1 var(--display)", upper: false },
  { name: "body", use: "Body text, descriptions", css: "400 16px/1.5 var(--serif)", upper: false },
  { name: "body-s", use: "Captions, notes", css: "400 14px/1.45 var(--serif)", upper: false },
  { name: "mono", use: "Scores, points, dates, tags", css: "500 14px/1.3 var(--mono)", upper: false },
  { name: "mono-s", use: "Tags, footers", css: "400 11px/1.3 var(--mono)", upper: false },
] as const;

const tierVars = Object.entries(TIER_COLOR)
  .map(([k, v]) => `--t-${k}:${v}`)
  .join(";");
const tierClasses = Object.keys(TIER_COLOR)
  .map((k) => `.tc-${k}{--tc:var(--t-${k})}`)
  .join("");

export const CSS = `
:root{color-scheme:dark;${Object.entries(COLORS).map(([k, v]) => `--${k}:${v}`).join(";")};${tierVars};
--display:"Barlow Condensed","Arial Narrow",ui-sans-serif,system-ui,sans-serif;--serif:"Source Serif 4",Georgia,ui-serif,serif;--mono:"JetBrains Mono",ui-monospace,Menlo,monospace;
--r:8px;--gutter:16px;--max:1120px}
${tierClasses}
*{box-sizing:border-box}
html{background:var(--ink);-webkit-text-size-adjust:100%}
body{margin:0;background:var(--ink);color:var(--paper);font:16px/1.5 var(--serif);overflow-x:hidden}
img,svg{max-width:100%}
a{color:inherit;text-decoration-color:color-mix(in srgb,var(--gold) 55%,transparent);text-underline-offset:3px}
a:hover{color:var(--gold)}
:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
h1,h2,h3,h4{font-family:var(--display);text-transform:uppercase;letter-spacing:.02em;margin:0;text-wrap:balance}
p{margin:0}
.wrap{max-width:var(--max);margin:0 auto;padding:0 var(--gutter)}
.skip{position:absolute;left:-9999px;top:8px;z-index:60;background:var(--gold);color:var(--ink);padding:10px 14px;font:700 15px var(--display);text-transform:uppercase}
.skip:focus{left:16px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.mono,.num{font-family:var(--mono);font-variant-numeric:tabular-nums}
.muted{color:var(--muted)}

/* Site header */
.site-hd{position:sticky;top:0;z-index:30;background:color-mix(in srgb,var(--ink) 94%,transparent);backdrop-filter:blur(6px);border-bottom:1px solid var(--line)}
.site-hd .wrap{display:flex;align-items:center;gap:12px;min-height:60px}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;min-height:44px}
.brand i{width:12px;height:12px;background:var(--gold);transform:rotate(45deg);flex:none}
.brand b{font:800 23px/1 var(--display);text-transform:uppercase;letter-spacing:.04em}
.brand span{display:block;font:500 11px/1.2 var(--mono);color:var(--muted)}
.nav{margin-left:auto}
.nav ul{display:flex;list-style:none;margin:0;padding:0}
.nav a{display:flex;align-items:center;min-height:44px;padding:0 10px;font:600 15px/1 var(--display);text-transform:uppercase;letter-spacing:.06em;color:var(--muted);text-decoration:none;border-bottom:2px solid transparent;margin-bottom:-1px}
.nav a:hover{color:var(--paper)}
.nav a[aria-current=page]{color:var(--paper);border-bottom-color:var(--gold)}
.menu{display:none;margin-left:auto}
.menu summary{list-style:none;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border:1px solid var(--line-2);border-radius:6px;font:600 15px/1 var(--display);text-transform:uppercase;letter-spacing:.06em;cursor:pointer}
.menu summary::-webkit-details-marker{display:none}
.menu summary::before{content:"";width:14px;height:10px;border-top:2px solid currentColor;border-bottom:2px solid currentColor;box-shadow:inset 0 2px 0 -0px transparent;background:linear-gradient(currentColor,currentColor) center/100% 2px no-repeat}
.menu[open] summary{border-color:var(--gold);color:var(--gold)}
.menu ul{position:absolute;left:0;right:0;top:100%;margin:0;padding:8px var(--gutter) 16px;list-style:none;background:var(--ink-2);border-bottom:1px solid var(--line);display:grid;grid-template-columns:1fr 1fr;gap:4px}
.menu a{display:flex;align-items:center;min-height:48px;padding:0 12px;border-radius:6px;font:700 18px/1 var(--display);text-transform:uppercase;letter-spacing:.04em;text-decoration:none;background:var(--ink-3)}
.menu a[aria-current=page]{background:var(--paper);color:var(--ink)}
@media (max-width:880px){.nav{display:none}.menu{display:block}}

/* Page title block */
.pagehead{padding:28px 0 4px}
.kicker{font:600 13px/1.3 var(--display);text-transform:uppercase;letter-spacing:.14em;color:var(--gold)}
.pagehead h1{font-size:clamp(40px,9vw,64px);line-height:.95;font-weight:800;margin-top:8px}
.lede{color:var(--muted);margin-top:12px;max-width:64ch;font-size:17px}
.ver{display:inline-block;margin-top:10px;font:400 11.5px/1.4 var(--mono);color:var(--ink);background:var(--gold);padding:2px 8px;border-radius:2px}
.crumbs{font:500 13px/1.3 var(--mono);color:var(--muted);margin-bottom:6px}.crumbs a{color:var(--muted)}

/* Sample data notice */
.sample{display:flex;gap:10px;align-items:flex-start;margin-top:18px;padding:10px 12px;border:1px dashed #f87171;color:#fca5a5;font-size:14px;border-radius:6px;background:color-mix(in srgb,#f87171 5%,transparent)}
.sample b{font:500 11px/1.6 var(--mono);letter-spacing:.06em;border:1px solid currentColor;padding:0 5px;white-space:nowrap}

/* Sections */
.sec{margin-top:44px}
.sec-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:6px 12px;border-bottom:2px solid var(--paper);padding-bottom:6px;margin-bottom:16px}
.sec-head h2{font-size:26px;font-weight:800;line-height:1.1}
.sec-head .more{font:600 14px/1 var(--display);text-transform:uppercase;letter-spacing:.08em;color:var(--gold);text-decoration:none;min-height:40px;display:flex;align-items:center}
.sec-head .more:hover{text-decoration:underline}
.sec-head p{flex-basis:100%;color:var(--muted);font-size:14px}
.cols{display:grid;gap:24px}
@media (min-width:900px){.cols.c2{grid-template-columns:1fr 1fr}.cols.c21{grid-template-columns:2fr 1fr}.cols.c12{grid-template-columns:1fr 2fr}}

/* Panels and cards */
.panel{background:var(--ink-2);border:1px solid var(--line);border-radius:var(--r);padding:14px}
.edge{border-left:3px solid var(--tc,var(--line-2))}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--min,300px)),1fr))}
.card h3{font-size:21px;font-weight:700;line-height:1.05}
.card .cad{font:600 12.5px/1.2 var(--display);text-transform:uppercase;letter-spacing:.07em;color:var(--muted);margin-top:4px}
.card p{margin-top:6px;font-size:15px}
a.card{display:block;text-decoration:none}
a.card:hover{border-color:var(--line-2);color:inherit}
a.card:hover h3{color:var(--gold)}

/* Stat tiles */
.tiles{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr))}
.tile{background:var(--ink-2);border:1px solid var(--line);border-radius:var(--r);padding:12px 14px;min-width:0}
.tile .lbl{font:600 12.5px/1.2 var(--display);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.tile .val{font:800 36px/1 var(--display);margin-top:6px;letter-spacing:.01em}
.tile .val.m{font:500 26px/1.15 var(--mono);letter-spacing:-.02em}
.tile .val.s{font-size:24px;line-height:1.1;text-transform:uppercase}
.tile .sub{font-size:13.5px;color:var(--muted);margin-top:4px}
.tile.hi{border-color:color-mix(in srgb,var(--gold) 50%,var(--line))}

/* Segmented buttons and tabs */
.seg{display:inline-flex;border:1px solid var(--line);border-radius:6px;overflow:hidden;max-width:100%;overflow-x:auto;scrollbar-width:none}
.seg button,.seg a{flex:none;font:600 15px/1 var(--display);text-transform:uppercase;letter-spacing:.06em;background:transparent;color:var(--muted);border:0;border-right:1px solid var(--line);padding:0 14px;min-height:42px;display:flex;align-items:center;cursor:pointer;text-decoration:none;white-space:nowrap}
.seg>:last-child{border-right:0}
.seg [aria-pressed=true],.seg [aria-selected=true],.seg [aria-current=page]{background:var(--paper);color:var(--ink)}
.seg button:hover:not([aria-pressed=true]):not([aria-selected=true]){color:var(--paper)}
.toolbar{position:sticky;top:60px;z-index:10;background:color-mix(in srgb,var(--ink) 94%,transparent);backdrop-filter:blur(6px);margin:20px calc(-1 * var(--gutter)) 0;padding:10px var(--gutter);border-bottom:1px solid var(--line);display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chips button{font:600 14px/1 var(--display);text-transform:uppercase;letter-spacing:.06em;background:var(--ink-2);color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:0 14px;min-height:40px;cursor:pointer}
.chips button[aria-pressed=true]{color:var(--ink);background:var(--gold);border-color:var(--gold)}

/* Buttons and forms */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:0 16px;font:600 15px/1 var(--display);text-transform:uppercase;letter-spacing:.06em;background:var(--ink-2);color:var(--paper);border:1px solid var(--line-2);border-radius:6px;cursor:pointer;text-decoration:none}
.btn:hover{border-color:var(--gold);color:var(--paper)}
.btn.primary{background:var(--gold);border-color:var(--gold);color:var(--ink)}
.btn.primary:hover{background:#fcd34d}
.btn.danger{border-color:#f87171;color:#fca5a5}
.btn[disabled]{opacity:.45;cursor:not-allowed}
.btn.sm{min-height:40px;padding:0 12px;font-size:14px}
.field{display:grid;gap:6px;min-width:0}
.field>span{font:600 13px/1.2 var(--display);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.field small{color:var(--muted);font-size:13px}
input[type=text],input[type=search],input[type=password],select,textarea{font:16px/1.3 var(--serif);color:var(--paper);background:var(--ink);border:1px solid var(--line-2);border-radius:6px;padding:9px 12px;min-height:44px;width:100%}
select{font:600 15px/1 var(--display);text-transform:uppercase;letter-spacing:.05em;background:var(--ink-2)}
input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
.radio-cards{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}
.radio-cards label{display:grid;gap:10px;background:var(--ink-2);border:2px solid var(--line);border-radius:var(--r);padding:14px;cursor:pointer}
.radio-cards label:has(input:checked){border-color:var(--gold)}
.radio-cards label:has(input:focus-visible){outline:2px solid var(--gold);outline-offset:2px}
.radio-cards .top{display:flex;gap:10px;align-items:center;font:700 20px/1 var(--display);text-transform:uppercase}
.radio-cards input{width:20px;height:20px;accent-color:var(--gold);margin:0}
.switchrow{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-bottom:1px solid var(--line)}
.switchrow>div{flex:1}
.switchrow b{font:700 18px/1.1 var(--display);text-transform:uppercase}

/* Tags */
.tag{display:inline-block;font:400 11px/1.5 var(--mono);padding:1px 6px;background:var(--ink-3);border:1px solid var(--line);color:var(--muted);border-radius:2px;white-space:nowrap;vertical-align:middle}
.tag.gold{color:var(--ink);background:var(--gold);border-color:var(--gold)}
.tag.ok{color:var(--win);border-color:color-mix(in srgb,var(--win) 50%,transparent);background:color-mix(in srgb,var(--win) 8%,transparent)}
.tag.warn{color:var(--gold);border-color:color-mix(in srgb,var(--gold) 50%,transparent);background:color-mix(in srgb,var(--gold) 8%,transparent)}
.tag.bad{color:var(--loss);border-color:color-mix(in srgb,#f87171 55%,transparent);background:color-mix(in srgb,#f87171 8%,transparent)}
.tag.live{color:var(--ink);background:var(--win);border-color:var(--win)}
.tag.live::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--ink);margin-right:5px;vertical-align:1px;animation:blink 1.6s infinite}
@keyframes blink{50%{opacity:.25}}
.tags{display:flex;flex-wrap:wrap;gap:5px}

/* Owner chip */
.chip{display:inline-grid;place-items:center;flex:none;width:var(--s,32px);height:var(--s,32px);border-radius:6px;background:var(--c);color:#0b0d12;font:800 calc(var(--s,32px) * .5)/1 var(--display)}
.who{display:flex;align-items:center;gap:10px;min-width:0;text-decoration:none}
.who b{display:block;font:700 18px/1.05 var(--display);text-transform:uppercase;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.who span{display:block;font-size:13px;color:var(--muted);white-space:nowrap}
a.who:hover b{color:var(--gold)}

/* Tables */
.tbl{overflow:auto;border:1px solid var(--line);border-radius:var(--r);background:var(--ink)}
.tbl.long{max-height:min(72vh,640px)}
table{width:100%;border-collapse:separate;border-spacing:0}
.tbl table{min-width:var(--tmin,560px)}
th,td{padding:10px 12px;text-align:left;border-bottom:1px solid var(--line);vertical-align:middle}
tbody tr:last-child td{border-bottom:0}
th{position:sticky;top:0;z-index:2;background:var(--ink-2);font:600 13px/1.1 var(--display);text-transform:uppercase;letter-spacing:.08em;color:var(--muted);white-space:nowrap}
th.num,td.num{text-align:right}
td.num{font-family:var(--mono);font-variant-numeric:tabular-nums;font-size:14.5px}
th button{all:unset;cursor:pointer;display:inline-flex;gap:4px;align-items:center;min-height:24px}
th button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
th[aria-sort=ascending] button::after{content:"▲";font-size:9px;color:var(--gold)}
th[aria-sort=descending] button::after{content:"▼";font-size:9px;color:var(--gold)}
td.rk{font:800 22px/1 var(--display);width:44px}
tr.cut td{border-bottom:2px dashed var(--gold)}
tr.me td{background:color-mix(in srgb,var(--gold) 6%,transparent)}
.w{color:var(--win)}.l{color:var(--loss)}
.tnote{font-size:13px;color:var(--muted);margin-top:8px}
.bar{height:6px;background:var(--ink-3);border-radius:3px;overflow:hidden;min-width:60px}
.bar i{display:block;height:100%;background:var(--gold);border-radius:3px}
.bar.heat i{background:linear-gradient(90deg,var(--gold),#f87171)}
.pctcell{display:grid;grid-template-columns:44px 1fr;gap:8px;align-items:center}

/* Matchups */
.mu{background:var(--ink-2);border:1px solid var(--line);border-radius:var(--r);padding:4px 0;min-width:0}
.mu .side{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;padding:8px 14px}
.mu .side+.side{border-top:1px solid var(--line)}
.mu .sc{font:500 20px/1 var(--mono);font-variant-numeric:tabular-nums}
.mu .side.won .sc{color:var(--paper);font-weight:700}
.mu .side.lost .who b,.mu .side.lost .sc{color:var(--muted)}
.mu .top{font-size:12.5px;color:var(--muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mu .foot{display:flex;flex-wrap:wrap;gap:6px;justify-content:space-between;align-items:center;padding:8px 14px 6px;border-top:1px solid var(--line);font:600 12.5px/1.2 var(--display);text-transform:uppercase;letter-spacing:.07em;color:var(--muted)}
.inc{display:inline-flex;align-items:center;gap:5px;font:500 11px/1.4 var(--mono);color:var(--gold)}
.inc::before{content:"";width:8px;height:8px;border:1.5px solid currentColor;transform:rotate(45deg)}

/* Bracket */
.bracket{overflow-x:auto;border:1px solid var(--line);border-radius:var(--r);padding:14px;background:var(--ink)}
.bracket .rounds{display:grid;grid-template-columns:repeat(3,minmax(230px,1fr));gap:18px;min-width:740px}
.bracket h4{font:600 13px/1 var(--display);letter-spacing:.1em;color:var(--muted);margin-bottom:10px}
.bracket .col{display:flex;flex-direction:column;justify-content:space-around;gap:14px}
.bk{background:var(--ink-2);border:1px solid var(--line);border-radius:6px}
.bk div{display:grid;grid-template-columns:22px 1fr auto;gap:8px;align-items:center;padding:7px 10px;font:700 16px/1.1 var(--display);text-transform:uppercase}
.bk div+div{border-top:1px solid var(--line)}
.bk em{font:400 11px var(--mono);color:var(--muted);font-style:normal}
.bk .s{font:500 14px var(--mono)}
.bk .lost{color:var(--muted)}
.bk.final{border-color:var(--gold)}
.bk .bye{color:var(--muted);font:italic 400 14px var(--serif);text-transform:none}

/* Hardware marks */
.hw{position:relative;margin:0;display:grid;justify-items:center;align-content:start;gap:6px;text-align:center;width:var(--w,110px);min-width:0}
.hw .art{display:block;width:var(--w,110px);position:relative}
.hw .art svg{width:100%;height:auto;display:block}
.hw figcaption{display:grid;gap:2px;width:100%}
.hw figcaption b{font:700 14.5px/1.1 var(--display);text-transform:uppercase;letter-spacing:.03em}
.hw figcaption span{font-size:12.5px;color:var(--muted);line-height:1.25}
.hw .pts{font:500 12px/1.3 var(--mono);color:var(--paper)}.hw .pts.neg{color:var(--loss)}
.hw .ct{position:absolute;top:-6px;right:-8px;z-index:2;font:700 13px/1 var(--mono);background:var(--paper);color:var(--ink);border-radius:999px;padding:4px 7px;box-shadow:0 0 0 2px var(--ink)}
.shelf{display:grid;gap:22px 14px;grid-template-columns:repeat(auto-fill,minmax(var(--w,110px),1fr));justify-items:center}
body:not(.art-rings) .a-r,body.art-rings .a-c{display:none}
body:not(.pts-on) .a-cp,body.pts-on .a-cg{display:none}
body:not(.pts-on) .gated{display:none!important}
body.pts-on .ungated{display:none!important}

/* States */
.state{border:1px dashed var(--line-2);border-radius:var(--r);padding:28px 18px;text-align:center;display:grid;gap:8px;justify-items:center}
.state h3{font-size:22px}
.state p{color:var(--muted);max-width:48ch;font-size:15px}
.state .ico{width:40px;height:40px;border:2px solid var(--line-2);transform:rotate(45deg);border-radius:4px;margin-bottom:6px}
.state.err{border-color:#f87171;border-style:solid;background:color-mix(in srgb,#f87171 5%,transparent)}
.state.err .ico{border-color:#f87171}
.state.warn{border-color:color-mix(in srgb,var(--gold) 60%,transparent);border-style:solid}
.sk{background:linear-gradient(90deg,var(--ink-3) 0%,#262b36 50%,var(--ink-3) 100%);background-size:200% 100%;animation:sk 1.4s linear infinite;border-radius:4px}
@keyframes sk{to{background-position:-200% 0}}

/* Lists */
.rules{display:grid;gap:9px;margin:12px 0 0;padding:0;list-style:none;max-width:80ch}
.rules li{display:grid;grid-template-columns:20px 1fr;gap:8px}
.rules li::before{content:"";width:9px;height:9px;margin-top:8px;background:var(--gold);transform:rotate(45deg);justify-self:center}
.checks{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.checks li{display:grid;grid-template-columns:24px 1fr;gap:8px;align-items:start}
.checks li::before{font:700 14px/1.5 var(--mono);text-align:center}
.checks .ok::before{content:"✓";color:var(--win)}
.checks .warn::before{content:"!";color:var(--ink);background:var(--gold);border-radius:50%;width:20px;height:20px;line-height:20px;font-size:13px;margin-top:2px}
.checks .bad::before{content:"×";color:#f87171;font-size:18px;line-height:1.2}

/* Articles */
.story{display:grid;gap:6px}
.story .kicker{font-size:12.5px}
.story h3{font-size:24px;line-height:1.05;font-weight:800}
.story p{color:var(--muted);font-size:15px}
.byline{font:500 12.5px/1.4 var(--mono);color:var(--muted)}
.prose{max-width:68ch;font-size:18px;line-height:1.65}
.prose p{margin:0 0 1.1em}
.prose h2{font-size:28px;margin:1.4em 0 .5em}
.prose blockquote{margin:1.2em 0;padding:4px 0 4px 18px;border-left:3px solid var(--gold);font:700 26px/1.15 var(--display);text-transform:uppercase}
.factbox{border:1px solid color-mix(in srgb,var(--win) 45%,var(--line));border-radius:var(--r);padding:14px;background:color-mix(in srgb,var(--win) 4%,var(--ink-2))}

/* Footer */
.site-ft{margin-top:64px;border-top:1px solid var(--line);padding:22px 0 40px;color:var(--muted);font:400 12.5px/1.7 var(--mono)}
.site-ft .wrap{display:flex;flex-wrap:wrap;gap:8px 24px;justify-content:space-between}
.site-ft a{color:var(--muted)}
.site-ft nav{display:flex;flex-wrap:wrap;gap:4px 16px}
.site-ft nav a{min-height:40px;display:inline-flex;align-items:center}

/* Admin frame: same tokens, plainer */
.admin .site-hd{background:var(--ink-2)}
.admin .brand b{font-size:20px}
.admin .brand .tag{margin-left:4px}
.adminnav{border-bottom:1px solid var(--line);background:var(--ink)}
.adminnav .wrap{display:flex;gap:2px;overflow-x:auto;scrollbar-width:thin}
.adminnav a{flex:none;display:flex;align-items:center;min-height:44px;padding:0 12px;font:600 14.5px/1 var(--display);text-transform:uppercase;letter-spacing:.06em;color:var(--muted);text-decoration:none;border-bottom:2px solid transparent}
.adminnav a[aria-current=page]{color:var(--paper);border-bottom-color:var(--gold)}
.me{margin-left:auto;display:flex;align-items:center;gap:10px;font:500 12.5px/1.2 var(--mono);color:var(--muted)}
.admin .pagehead h1{font-size:clamp(32px,7vw,44px)}
.admin .sec{margin-top:36px}
.admin .sec-head{border-bottom-width:1px;border-color:var(--line-2)}
.admin .sec-head h2{font-size:22px}
.readonly{display:flex;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--line-2);border-radius:6px;font-size:14px;color:var(--muted)}

/* Review controls (mockup only) */
.review{position:fixed;right:12px;bottom:12px;z-index:50;max-width:calc(100vw - 24px)}
.review summary{list-style:none;cursor:pointer;font:500 11.5px/1 var(--mono);letter-spacing:.04em;color:#fca5a5;background:var(--ink);border:1px dashed #f87171;border-radius:999px;padding:12px 14px;margin-left:auto;width:max-content}
.review summary::-webkit-details-marker{display:none}
.review .panel{margin-top:8px;display:grid;gap:12px;border:1px dashed #f87171;box-shadow:0 8px 30px #000a;width:300px;max-width:100%}
.review p{font-size:13px;color:var(--muted)}
.review .row{display:grid;gap:6px}
.review .row>span{font:600 12px/1 var(--display);text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}

@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;

// ---------------------------------------------------------------------------------------------------------------
// Shared script: tabs, sorting, filters, review controls, reduced motion
// ---------------------------------------------------------------------------------------------------------------

export const JS = `
(function(){
var b=document.body;
function pressGroup(sel,btn){document.querySelectorAll(sel).forEach(function(x){x.setAttribute('aria-pressed',String(x===btn))})}
document.querySelectorAll('[data-art]').forEach(function(btn){btn.addEventListener('click',function(){b.classList.toggle('art-rings',btn.dataset.art==='rings');pressGroup('[data-art]',btn)})});
document.querySelectorAll('[data-pts]').forEach(function(btn){btn.addEventListener('click',function(){b.classList.toggle('pts-on',btn.dataset.pts==='on');pressGroup('[data-pts]',btn)})});
document.querySelectorAll('[role=tablist]').forEach(function(list){
  var tabs=[].slice.call(list.querySelectorAll('[role=tab]'));
  function sel(t,focus){tabs.forEach(function(x){var on=x===t;x.setAttribute('aria-selected',String(on));x.tabIndex=on?0:-1;var p=document.getElementById(x.getAttribute('aria-controls'));if(p)p.hidden=!on});if(focus)t.focus()}
  tabs.forEach(function(t){t.addEventListener('click',function(){sel(t)})});
  list.addEventListener('keydown',function(e){var i=tabs.indexOf(document.activeElement);if(i<0)return;var j=-1;
    if(e.key==='ArrowRight')j=(i+1)%tabs.length;else if(e.key==='ArrowLeft')j=(i-1+tabs.length)%tabs.length;else if(e.key==='Home')j=0;else if(e.key==='End')j=tabs.length-1;
    if(j>=0){e.preventDefault();sel(tabs[j],true)}});
});
document.querySelectorAll('table.sortable').forEach(function(tb){
  var ths=[].slice.call(tb.querySelectorAll('thead th'));
  ths.forEach(function(th,idx){var btn=th.querySelector('button');if(!btn)return;btn.addEventListener('click',function(){
    var cur=th.getAttribute('aria-sort');var num=th.dataset.type!=='text';
    var dir=cur==='descending'?1:cur==='ascending'?-1:(num?-1:1);if(th.dataset.first==='asc'&&!cur)dir=1;
    ths.forEach(function(x){if(x.querySelector('button'))x.setAttribute('aria-sort','none')});th.setAttribute('aria-sort',dir===1?'ascending':'descending');
    var body=tb.tBodies[0];var rows=[].slice.call(body.rows);
    rows.sort(function(r1,r2){var a=r1.cells[idx],c=r2.cells[idx];var x=a.dataset.v!==undefined?a.dataset.v:a.textContent.trim();var y=c.dataset.v!==undefined?c.dataset.v:c.textContent.trim();
      return (num?(parseFloat(x)-parseFloat(y)):x.localeCompare(y))*dir});
    rows.forEach(function(r){body.appendChild(r)});
  })});
});
document.querySelectorAll('[data-filter]').forEach(function(g){var target=document.getElementById(g.dataset.filter);
  g.querySelectorAll('button').forEach(function(btn){btn.addEventListener('click',function(){
    g.querySelectorAll('button').forEach(function(x){x.setAttribute('aria-pressed',String(x===btn))});var f=btn.dataset.f;var shown=0;
    target.querySelectorAll('[data-k]').forEach(function(it){var on=f==='all'||it.dataset.k.split(' ').indexOf(f)>=0;it.hidden=!on;if(on)shown++});
    target.querySelectorAll('[data-group]').forEach(function(grp){grp.hidden=!grp.querySelector('[data-k]:not([hidden])')});
    var c=document.querySelector('[data-count-for="'+g.dataset.filter+'"]');if(c)c.textContent=shown;
  })})});
document.querySelectorAll('select[data-show]').forEach(function(s){var go=function(){document.querySelectorAll(s.dataset.show).forEach(function(p){p.hidden=p.dataset.key!==s.value})};s.addEventListener('change',go);
  document.querySelectorAll('[data-step-for="'+s.id+'"]').forEach(function(btn){btn.addEventListener('click',function(){var i=s.selectedIndex+Number(btn.dataset.step);if(i>=0&&i<s.options.length){s.selectedIndex=i;go()}})});});
var cat=document.getElementById('catsort');if(cat){cat.addEventListener('change',function(){var g=document.getElementById('catgrid');var it=[].slice.call(g.children);var k=cat.value;
  it.sort(function(a,c){if(k==='alpha')return a.dataset.name.localeCompare(c.dataset.name);if(k==='high')return c.dataset.pts-a.dataset.pts||a.dataset.rank-c.dataset.rank;if(k==='low')return a.dataset.pts-c.dataset.pts||a.dataset.rank-c.dataset.rank;return a.dataset.rank-c.dataset.rank||c.dataset.pts-a.dataset.pts});
  it.forEach(function(x){g.appendChild(x)})})}
var rv=document.getElementById('reveal');if(rv)rv.addEventListener('click',function(){var on=rv.getAttribute('aria-pressed')!=='true';rv.setAttribute('aria-pressed',String(on));b.classList.toggle('reveal-on',on)});
if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)document.querySelectorAll('svg').forEach(function(s){if(s.pauseAnimations)s.pauseAnimations()});
})();
`;

// ---------------------------------------------------------------------------------------------------------------
// Frames
// ---------------------------------------------------------------------------------------------------------------

export const NAV = [
  { key: "home", label: "Home", href: "../home/home.html", route: "/" },
  { key: "seasons", label: "Seasons", href: "../seasons/seasons.html", route: "/seasons" },
  { key: "owners", label: "Owners", href: "../owners/owners.html", route: "/owners" },
  { key: "hardware", label: "Hardware", href: "../hardware/hardware.html", route: "/hardware" },
  { key: "articles", label: "Articles", href: "../articles/articles.html", route: "/articles" },
  { key: "odds", label: "Playoff Chances", href: "../playoff-chances/playoff-chances.html", route: "/playoff-chances" },
] as const;
export type NavKey = (typeof NAV)[number]["key"] | "";

export const ADMIN_NAV = [
  { key: "admin", label: "Admin home", href: "../admin/admin.html" },
  { key: "health", label: "Data health", href: "../admin-health/admin-health.html" },
  { key: "schedule", label: "Articles", href: "../admin-schedule/admin-schedule.html" },
  { key: "hardware", label: "Hardware", href: "../admin-hardware/admin-hardware.html" },
  { key: "admins", label: "Admins", href: "../admin-admins/admin-admins.html" },
  { key: "audit", label: "Audit log", href: "../admin-audit/admin-audit.html" },
] as const;

const FONTS =
  '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=JetBrains+Mono:wght@400;500;700&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&display=swap">';

function reviewControls(opts: { art: boolean; pts: boolean }) {
  if (!opts.art && !opts.pts) return "";
  return `<details class="review"><summary>Review controls (mockup only)</summary><div class="panel">
<p>These preview admin settings. Visitors never see them. Admin › Hardware sets both for the whole site.</p>
${opts.art ? `<div class="row"><span>Art set</span><div class="seg" role="group" aria-label="Art set"><button type="button" data-art="cards" aria-pressed="true">Cards</button><button type="button" data-art="rings" aria-pressed="false">Rings</button></div></div>` : ""}
${opts.pts ? `<div class="row"><span>Points for guests</span><div class="seg" role="group" aria-label="Points for guests"><button type="button" data-pts="off" aria-pressed="true">Hidden</button><button type="button" data-pts="on" aria-pressed="false">Shown</button></div></div>` : ""}
</div></details>`;
}

export interface PageOpts {
  title: string;
  nav: NavKey;
  route: string;
  body: string;
  /** Hardware on the page: show the art / points review controls. */
  art?: boolean;
  pts?: boolean;
}
export function page(o: PageOpts) {
  const links = NAV.map((n) => `<li><a href="${n.href}"${n.key === o.nav ? ' aria-current="page"' : ""}>${n.label}</a></li>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)} · League Desk (mockup)</title>${FONTS}<style>${CSS}</style></head>
<body data-route="${esc(o.route)}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-hd"><div class="wrap">
<a class="brand" href="../home/home.html"><i></i><div><b>League Desk</b><span>League of Champs!!</span></div></a>
<nav class="nav" aria-label="Main"><ul>${links}</ul></nav>
<details class="menu"><summary>Menu</summary><nav aria-label="Main"><ul>${links}</ul></nav></details>
</div></header>
<main id="main" class="wrap">${o.body}</main>
<footer class="site-ft"><div class="wrap"><div>League Desk · League of Champs!! · since 2013<br>Every number is checked against ESPN league 1374431.</div>
<nav aria-label="Footer"><a href="../articles/articles.html">Articles</a><a href="#rules">Rules &amp; scoring</a><a href="../admin/admin.html">Admin sign-in</a></nav></div></footer>
${reviewControls({ art: !!o.art, pts: !!o.pts })}
<script>${JS}</script></body></html>
`;
}

export function adminPage(o: { title: string; nav: string; route: string; body: string; role?: string; art?: boolean }) {
  const links = ADMIN_NAV.map((n) => `<a href="${n.href}"${n.key === o.nav ? ' aria-current="page"' : ""}>${n.label}</a>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)} · Admin · League Desk (mockup)</title>${FONTS}<style>${CSS}</style></head>
<body class="admin" data-route="${esc(o.route)}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-hd"><div class="wrap">
<a class="brand" href="../admin/admin.html"><i></i><div><b>League Desk</b><span>Admin</span></div></a>
<div class="me"><span>sample-admin · ${esc(o.role ?? "owner")}</span><button class="btn sm" type="button">Sign out</button></div>
</div></header>
<nav class="adminnav" aria-label="Admin"><div class="wrap">${links}<a href="../home/home.html">View site ↗</a></div></nav>
<main id="main" class="wrap">${o.body}</main>
<footer class="site-ft"><div class="wrap"><div>Admin · signed in as sample-admin (${esc(o.role ?? "owner")}) · every change is in the audit log</div></div></footer>
${reviewControls({ art: !!o.art, pts: false })}
<script>${JS}</script></body></html>
`;
}

// ---------------------------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------------------------

export const sampleNote = (text: string) => `<div class="sample" role="note"><b>SAMPLE</b><span>${text}</span></div>`;

export function pageHead(o: { kicker: string; title: string; lede?: string; crumbs?: string; extra?: string }) {
  return `<div class="pagehead">${o.crumbs ? `<div class="crumbs">${o.crumbs}</div>` : ""}<div class="kicker">${o.kicker}</div><h1>${o.title}</h1>${o.lede ? `<p class="lede">${o.lede}</p>` : ""}${o.extra ?? ""}</div>`;
}

export function secHead(title: string, more?: { href: string; label: string }, note?: string, id?: string) {
  return `<div class="sec-head"><h2${id ? ` id="${id}"` : ""}>${title}</h2>${more ? `<a class="more" href="${more.href}">${more.label} →</a>` : ""}${note ? `<p>${note}</p>` : ""}</div>`;
}

export const chip = (id: string, size = 32) => {
  const o = own(id);
  return `<span class="chip" style="--c:${o.color};--s:${size}px" aria-hidden="true">${o.name.slice(-1)}</span>`;
};
export function who(id: string, opts: { href?: boolean; sub?: string; size?: number } = {}) {
  const o = own(id);
  const inner = `${chip(id, opts.size ?? 32)}<div style="min-width:0"><b>${esc(o.team)}</b><span>${esc(opts.sub ?? o.name)}</span></div>`;
  return opts.href === false ? `<div class="who">${inner}</div>` : `<a class="who" href="../owner/owner.html">${inner}</a>`;
}

export function tile(label: string, value: string, sub?: string, cls = "") {
  return `<div class="tile ${cls}"><div class="lbl">${label}</div><div class="val${cls.includes("m") ? " m" : ""}${cls.includes("txt") ? " s" : ""}">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
}

export function th(label: string, o: { num?: boolean; sort?: "num" | "text"; first?: "asc"; aria?: string; cls?: string } = {}) {
  const cls = [o.num ? "num" : "", o.cls ?? ""].join(" ").trim();
  const inner = o.sort ? `<button type="button">${label}</button>` : label;
  return `<th scope="col"${cls ? ` class="${cls}"` : ""}${o.sort ? ` data-type="${o.sort}"${o.first ? ` data-first="${o.first}"` : ""} aria-sort="${o.aria ?? "none"}"` : ""}>${inner}</th>`;
}

// ---------------------------------------------------------------------------------------------------------------
// Hardware marks: both art sets and both points modes are in the page; body classes pick which shows.
// ---------------------------------------------------------------------------------------------------------------

let uidN = 0;
export interface MarkArgs {
  id: string;
  step?: Step | null;
  state?: MarkState;
  width?: number;
  animate?: boolean;
  /** Caption lines under the art. Name is always printed (the handoff: name and points beside every image). */
  caption?: boolean;
  sub?: string;
  count?: number;
  /** Only one art set (e.g. admin's sample of a specific style). */
  only?: "cards" | "rings";
}
export function mark(a: MarkArgs) {
  const award = AWARDS.find((x) => x.id === a.id)!;
  const w = a.width ?? 110;
  const step = a.step ?? (award.steps ? "gold" : null);
  const pts = step ? award.steps!.find((s) => s.step === step)!.pts : award.pts;
  const state = a.state ?? "earned";
  const anim = a.animate ?? true;
  const base = { awardId: award.id, tier: award.tier, name: award.name, step, state, animate: anim };
  const u = () => `m${++uidN}`;
  const ringW = w;
  const cards = a.only === "rings" ? "" : `<span class="art a-c a-cg">${renderCard({ ...base, pts: "★", uid: u() })}</span><span class="art a-c a-cp">${renderCard({ ...base, pts, uid: u() })}</span>`;
  const rings = a.only === "cards" ? "" : `<span class="art a-r">${renderRing({ ...base, pts, uid: u(), small: ringW < 56, bandText: ringW >= 120 })}</span>`;
  const art = a.only === "cards" ? cards.replace(/class="art a-c /g, 'class="art ') : a.only === "rings" ? rings.replace('class="art a-r"', 'class="art"') : cards + rings;
  const stepLabel = step ? ` · ${step[0]!.toUpperCase()}${step.slice(1)}` : "";
  const stateLabel = state === "paused" ? `<span class="tag">Paused</span>` : state === "retired" ? `<span class="tag">Retired</span>` : state === "locked" ? `<span class="tag">Not earned</span>` : "";
  const cap =
    a.caption === false
      ? ""
      : `<figcaption><b>${esc(award.name)}${stepLabel}</b>${a.sub ? `<span>${a.sub}</span>` : ""}<span class="pts gated${pts.startsWith("−") ? " neg" : ""}">${pts}${a.count && a.count > 1 ? ` × ${a.count}` : ""}</span>${stateLabel ? `<span>${stateLabel}</span>` : ""}</figcaption>`;
  return `<figure class="hw" style="--w:${w}px">${a.count && a.count > 1 ? `<span class="ct" aria-label="${a.count} times">×${a.count}</span>` : ""}${art}${cap}</figure>`;
}

export const tierTag = (t: TierKey) => `<span class="tag" style="color:${TIER_COLOR[t]};border-color:color-mix(in srgb,${TIER_COLOR[t]} 50%,transparent)">${TIER_LABEL[t]}</span>`;

// ---------------------------------------------------------------------------------------------------------------
// Contrast (for the design system page)
// ---------------------------------------------------------------------------------------------------------------

function lum(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}
export function contrast(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
