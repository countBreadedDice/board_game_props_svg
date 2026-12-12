import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { loadMaterials } from './theme.mjs'

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const attr = (s) => esc(s).replace(/"/g, '&quot;')
/** Inlined previews are decorative: the visible caption already names the asset. */
const decorative = (svg) => svg.replace(/<svg\b/, '<svg aria-hidden="true" focusable="false"')

const CATEGORY_META = {
  cards:    { title: 'Cards',       lead: 'Portrait types (resource, action, character, equipment, event, objective, monster, building, reference, rules, back) across the poker/bridge/jumbo size family; landscape types (scene, duel, mission banner, back) at 88×63 and 80×57; native tarot and mini layouts.' },
  dice:     { title: 'Dice',        lead: 'Isometric d2/d3/d4/d6/d8, flat faces 1–6, true-scale paper nets (d3 prism + d4–d20 trapezohedra & Platonic solids, incl. percentile d100) unfolded by exact hinge geometry, and baked 3D perspective renders.' },
  materials:{ title: 'Materials',   lead: 'Surface treatments — bone, pearl, obsidian, brass, jade, ruby — as pure CSS-variable packs composed over the minimal theme. A material is not a re-draw; it is five more variables (--mat-face/-pip/-edge/-shade).' },
  pawns:    { title: 'Pawns',       lead: 'Meeple, knight, rabbit, wizard, and the cardboard standee — composed from editable primitives.' },
  tokens:   { title: 'Tokens',      lead: 'Currency chip, gold coin, resource cube, victory star, turn-marker arrow — all sized in millimetres.' },
  animated: { title: 'Animated',    lead: 'Digital-first props driven by scoped CSS keyframes — reduced-motion gated and print-static by design.' },
  boards:   { title: 'Boards',      lead: 'Generated hex grids, checker squares, race-track rings, and the dice tray — deterministic per theme.' },
  print:    { title: 'Print',       lead: 'A4 imposition sheets per size family — 9-up poker, 8-up landscape, 16-up mini, 4-up tarot — with trim outlines and crop marks.' },
}
const ORDER = ['cards', 'dice', 'materials', 'pawns', 'tokens', 'animated', 'boards', 'print']

/** Build the docs-style showcase site (dist/gallery/index.html). */
export function buildGallery(distDir, manifest, themes) {
  let materialsMap = {}
  try {
    for (const m of loadMaterials(dirname(distDir))) materialsMap[m.id] = { name: m.name, style: m.style }
  } catch { /* materials optional */ }
  const materials = materialsMap
  let registry = null
  if (existsSync(join(distDir, 'registry.json'))) {
    try { registry = JSON.parse(readFileSync(join(distDir, 'registry.json'), 'utf8')) } catch { /* optional */ }
  }
  const baseUrl = registry?.homepage || '.'

  const tilesFor = (cat) => manifest.filter((a) => a.category === cat).map((a) => {
    const svg = decorative(readFileSync(join(distDir, a.file), 'utf8').replace(/^<\?xml[^?]*\?>\s*/m, ''))
    const name = a.category === 'print' ? null : a.id.replace(/--[^-]+$/, '')
    const search = attr((a.title + ' ' + a.theme.name + ' ' + a.type).toLowerCase())
    return `        <figure class="tile" data-cat="${a.category}" data-theme="${attr(a.theme.id)}" data-search="${search}">
          <div class="preview">${svg}</div>
          <figcaption>
            <div class="trow"><span class="ttl">${esc(a.title)}</span><span class="badge" data-orig="${attr(a.theme.name)}">${esc(a.theme.name)}</span></div>
            <div class="meta">${esc(a.dims || a.size || '')}</div>
            <div class="acts">
              <button class="btn" data-act="copy">Copy SVG</button>
              <a class="btn" href="../${a.file}" download>File</a>
              ${name ? `<button class="btn ghost" data-act="install" data-item="${attr(name)}">Install</button>` : ''}
            </div>
          </figcaption>
        </figure>`
  }).join('\n')

  const sections = ORDER.filter((c) => manifest.some((a) => a.category === c)).map((c) => {
    const n = manifest.filter((a) => a.category === c).length
    return `      <section class="group" id="${c}" data-cat="${c}">
        <h2>${CATEGORY_META[c].title}<span class="count">${n}</span></h2>
        <p class="lead">${CATEGORY_META[c].lead}</p>
        <div class="grid">
${tilesFor(c)}
        </div>
      </section>`
  }).join('\n')

  const navCats = ORDER.filter((c) => manifest.some((a) => a.category === c))
    .map((c) => `          <a href="#${c}" data-nav="${c}">${CATEGORY_META[c].title}</a>`).join('\n')

  const heroSvg = (f) => existsSync(join(distDir, f))
    ? decorative(readFileSync(join(distDir, f), 'utf8').replace(/^<\?xml[^?]*\?>\s*/m, '')) : ''
  const themeOptions = themes.map((t) =>
    `            <option value="${attr(t.id)}">${esc(t.name)}</option>`).join('\n')

  const paletteRows = themes.map((t) => {
    const keys = ['--paper', '--primary', '--secondary', '--gold', '--ink']
    return `          <div class="swrow"><span>${esc(t.name)}</span><div>${keys
      .map((k) => `<i title="${attr(k)}" style="background:${attr(t.style[k] || '#888')}"></i>`).join('')}</div></div>`
  }).join('\n')

  const registryBlock = registry ? `
      <section class="group" id="registry-doc">
        <h2>Registry<span class="count">${registry.items.length}</span></h2>
        <p class="lead">Every prop is a shadcn-registry component: a self-contained JSX file whose
          theme flows through the <code>themeVars</code> prop. Add the index once, then cherry-pick:</p>
        <pre class="code"><code>npx shadcn@latest add ${esc(baseUrl)}/registry.json   # browse & pick
npx shadcn@latest add ${esc(baseUrl)}/r/resource.json      # one component</code></pre>
        <p class="lead">Usage — the mm-unit viewBox keeps print scale, classes size it for screens:</p>
        <pre class="code"><code>import { BgpChipBob } from "@/components/bgp/chip-bob"

&lt;BgpChipBob className="w-10" themeVars={{ "--gold": "#c9a227" }} /&gt;</code></pre>
      </section>` : ''

  const html = `<!doctype html>
<html lang="en" data-mode="light">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Board Game Props — SVG component library</title>
<style>
  :root {
    --bg:#ffffff; --panel:#fafafa; --border:#e4e4e7; --fg:#09090b; --muted:#71717a;
    --accent:#7c3aed; --checker1:#f4f4f5; --checker2:#ffffff; --tile-shadow:0 1px 2px rgba(0,0,0,.05);
  }
  html[data-mode="dark"] {
    --bg:#09090b; --panel:#141417; --border:#27272a; --fg:#fafafa; --muted:#a1a1aa;
    --checker1:#1c1c21; --checker2:#141417; --tile-shadow:0 1px 2px rgba(0,0,0,.4);
  }
  * { box-sizing:border-box; }
  body { margin:0; color:var(--fg); background:var(--bg);
    font:15px/1.6 ui-sans-serif,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",sans-serif;
    -webkit-font-smoothing:antialiased; transition: background .25s, color .25s; }
  code, pre, kbd { font-family: ui-monospace, "Cascadia Code", Consolas, monospace; font-size:.87em; }
  a { color:inherit; text-decoration:none; }
  header.top { position:sticky; top:0; z-index:20; backdrop-filter:blur(10px);
    background:color-mix(in srgb, var(--bg) 78%, transparent); border-bottom:1px solid var(--border); }
  .topwrap { max-width:1240px; margin:auto; padding:0 24px; height:56px; display:flex; align-items:center; gap:14px; }
  .logo { display:flex; align-items:center; gap:10px; font-weight:650; letter-spacing:-.01em; }
  .logo svg { width:22px; height:22px; }
  .grow { flex:1; }
  .btn { border:1px solid var(--border); background:var(--bg); color:var(--fg); border-radius:8px;
    padding:6px 12px; font:inherit; font-size:13px; cursor:pointer; transition:.15s; display:inline-block; }
  .btn:hover { border-color:var(--muted); transform:translateY(-1px); }
  .btn.primary { background:var(--fg); color:var(--bg); border-color:var(--fg); }
  .btn.primary:hover { opacity:.85; }
  .btn.ghost { color:var(--muted); }
  .btn.sm { padding:4px 9px; font-size:12px; border-radius:7px; }
  .ver { font-size:11px; color:var(--muted); border:1px solid var(--border); border-radius:99px; padding:2px 9px; }
  /* hero */
  .hero { max-width:1240px; margin:auto; padding:72px 24px 56px; display:grid;
    grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr); gap:32px; align-items:center; }
  .hero h1 { margin:0 0 16px; font-size:clamp(34px,5vw,54px); line-height:1.05; letter-spacing:-.035em; font-weight:700; }
  .hero h1 em { font-style:normal; background:linear-gradient(90deg,var(--accent),#d946ef);
    -webkit-background-clip:text; background-clip:text; color:transparent; }
  .hero p { color:var(--muted); font-size:17px; max-width:52ch; margin:0 0 26px; }
  .cta { display:flex; gap:12px; flex-wrap:wrap; }
  .heroflots { position:relative; min-height:300px; }
  .heroflots .hf { position:absolute; filter:drop-shadow(0 14px 28px rgba(0,0,0,.22)); animation:bgpHeroBob 5.2s ease-in-out infinite alternate; }
  .heroflots svg { max-width:100%; height:auto; }
  .hf1 { left:4%;  top:26%; width:26%; transform:rotate(-10deg); }
  .hf2 { left:26%; top:56%; width:20%; animation-delay:-1.3s !important; }
  .hf3 { left:48%; top:2%;  width:17%; animation-delay:-2.6s !important; }
  .hf4 { left:56%; top:38%; width:38%; transform:rotate(4deg); animation-delay:-3.4s !important; }
  @keyframes bgpHeroBob { from { translate:0 0; } to { translate:0 -14px; } }
  @media (max-width:900px) { .hero { grid-template-columns:1fr; } .heroflots { display:none; } }
  /* shell + nav */
  .shell { max-width:1240px; margin:auto; padding:8px 24px 80px; display:grid;
    grid-template-columns:236px minmax(0,1fr); gap:44px; }
  nav.side { position:sticky; top:72px; align-self:start; display:flex; flex-direction:column; gap:22px; }
  nav.side .lbl { font-size:11px; text-transform:uppercase; letter-spacing:.14em; color:var(--muted); margin-bottom:6px; }
  nav.side a { display:block; padding:5px 10px; border-radius:7px; color:var(--muted); font-size:14px; }
  nav.side a:hover { color:var(--fg); background:var(--panel); }
  nav.side a.active { color:var(--fg); background:var(--panel); font-weight:600; }
  @media (max-width:900px) { nav.side { display:none; } .shell { grid-template-columns:1fr; } }
  /* content */
  section.doc, section.group { scroll-margin-top:76px; margin-top:56px; }
  h2 { font-size:26px; letter-spacing:-.02em; margin:0 0 6px; display:flex; align-items:baseline; gap:12px; }
  .count { margin-left:auto; font-size:12px; color:var(--accent); font-weight:600; }
  .lead { color:var(--muted); margin:0 0 22px; max-width:76ch; }
  .code { background:var(--panel); border:1px solid var(--border); border-radius:12px;
    padding:16px 18px; overflow:auto; font-size:13px; line-height:1.7; margin:0 0 18px; }
  .statrow { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:14px; margin-bottom:22px; }
  .stat { border:1px solid var(--border); border-radius:12px; padding:14px 16px; background:var(--panel); }
  .stat b { font-size:22px; letter-spacing:-.02em; } .stat span { display:block; color:var(--muted); font-size:12.5px; }
  .swrow { display:flex; justify-content:space-between; align-items:center; padding:7px 0; border-bottom:1px dashed var(--border); font-size:13.5px; }
  .swrow:last-child { border-bottom:none; }
  .swrow i { width:16px; height:16px; border-radius:5px; display:inline-block; margin-left:5px; border:1px solid var(--border); }
  .panel { border:1px solid var(--border); border-radius:12px; padding:16px 18px; background:var(--panel); }
  /* toolbar + grid + tiles */
  .toolbar { display:flex; gap:12px; align-items:center; flex-wrap:wrap; margin:8px 0 4px;
    position:sticky; top:56px; z-index:10; background:color-mix(in srgb, var(--bg) 86%, transparent);
    backdrop-filter:blur(8px); padding:10px 0; }
  .toolbar input, .toolbar select { background:var(--panel); border:1px solid var(--border); color:var(--fg);
    border-radius:8px; padding:7px 12px; font:inherit; font-size:13px; outline:none; }
  .toolbar input:focus, .toolbar select:focus { border-color:var(--accent); }
  .toolbar .hint { margin-left:auto; color:var(--muted); font-size:12px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(250px,1fr)); gap:18px; }
  .tile { margin:0; border:1px solid var(--border); border-radius:14px; overflow:hidden; background:var(--bg);
    box-shadow:var(--tile-shadow); transition:transform .18s, border-color .18s; display:flex; flex-direction:column; }
  .tile:hover { transform:translateY(-3px); border-color:var(--muted); }
  .tile.hide { display:none; }
  .group.hide { display:none; }
  .preview { display:grid; place-items:center; padding:26px; min-height:220px;
    background:repeating-conic-gradient(var(--checker1) 0% 25%, var(--checker2) 0% 50%) 0 0 / 20px 20px; }
  .preview svg { max-width:100%; max-height:230px; width:auto; height:auto;
    filter:drop-shadow(0 8px 16px rgba(0,0,0,.18)); }
  #print .preview { min-height:380px; } #print .preview svg { max-height:440px; }
  body.no-motion .preview svg * { animation:none !important; }
  figcaption { padding:12px 14px 13px; border-top:1px solid var(--border); display:flex; flex-direction:column; gap:9px; }
  .trow { display:flex; align-items:baseline; gap:10px; }
  .ttl { font-weight:600; letter-spacing:-.01em; }
  .badge { margin-left:auto; font-size:11px; color:var(--muted); border:1px solid var(--border); border-radius:99px; padding:1px 9px; white-space:nowrap; }
  .meta { color:var(--muted); font-size:12px; margin-top:-6px; }
  .acts { display:flex; gap:7px; flex-wrap:wrap; }
  footer.site { border-top:1px solid var(--border); color:var(--muted); font-size:13px; }
  footer.site .in { max-width:1240px; margin:auto; padding:26px 24px; display:flex; gap:16px; flex-wrap:wrap; }
  #toast { position:fixed; bottom:26px; left:50%; translate:-50% 0; background:var(--fg); color:var(--bg);
    border-radius:10px; padding:9px 16px; font-size:13px; opacity:0; pointer-events:none; transition:.25s; z-index:50; }
  #toast.show { opacity:1; }
</style>
</head>
<body>
<div class="mosaic" data-mosaic aria-hidden="true"></div>
<header class="top">
  <div class="topwrap">
    <span class="logo">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 1.5 21.5 7v10L12 22.5 2.5 17V7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.4" fill="var(--accent)"/></svg>
      Board Game Props
    </span>
    <span class="ver">v0.1 · registry</span>
    <span class="grow"></span>
    <button class="btn sm" id="mode">☾ dark</button>
    <a class="btn sm" href="https://github.com/countBreadedDice/board_game_props_svg" target="_blank" rel="noopener">GitHub</a>
  </div>
</header>

<div class="hero">
  <div>
    <h1>Board-game props,<br/><em>engineered as SVG.</em></h1>
    <p>Cards, dice, meeples, tokens and boards — one template per prop, every theme
      applied by CSS variables, millimetre-true for print and pixel-crisp on screen.
      Install any piece as a React component through the shadcn registry.</p>
    <div class="cta">
      <a class="btn primary" href="#theming-doc">Start theming</a>
      <a class="btn" href="#cards">Browse components</a>
      ${registry ? '<button class="btn ghost" data-act="install-all">Copy registry URL</button>' : ''}
    </div>
  </div>
  <div class="heroflots" aria-hidden="true">
    <div class="hf hf1">${heroSvg('svg/animated/gem-pulse--minimal.svg')}</div>
    <div class="hf hf2">${heroSvg('svg/animated/chip-bob--minimal.svg')}</div>
    <div class="hf hf3">${heroSvg('svg/animated/d6-tumble--minimal.svg')}</div>
    <div class="hf hf4">${heroSvg('svg/cards/resource--minimal.svg')}</div>
  </div>
</div>

<div class="shell">
  <nav class="side">
    <div>
      <div class="lbl">Getting started</div>
      <a href="#theming-doc" data-nav="theming-doc">Theming</a>
      ${registry ? '<a href="#registry-doc" data-nav="registry-doc">Registry</a>' : ''}
    </div>
    <div>
      <div class="lbl">Play</div>
      <a href="../dice/index.html">Dice roller</a>
      <a href="../play/index.html">Playroom</a>
      <a href="../table/index.html">Tabletop</a>
      <a href="../duel/index.html">Ember Duel</a>
      <a href="../scrub/index.html">Replay scrubber</a>
      <a href="../rules/index.html">Rules workshop</a>
    </div>
    <div>
      <div class="lbl">Components</div>
${navCats}
      <a href="#print" data-nav="print">Print sheets</a>
    </div>
  </nav>

  <main>
    <section class="doc" id="overview">
      <h2>Overview</h2>
      <div class="statrow">
        <div class="stat"><b>${manifest.length}</b><span>generated assets</span></div>
        <div class="stat"><b>${themes.length}</b><span>themes</span></div>
        <div class="stat"><b>${registry ? registry.items.length : 0}</b><span>registry components</span></div>
        <div class="stat"><b>1&nbsp;u = 1&nbsp;mm</b><span>every viewBox</span></div>
      </div>
      <p class="lead">Files in <code>dist/svg/</code> are standalone: open one in a browser, edit a color
        variable in its root <code>style</code> attribute, or drop it into any page. The toolbar below
        re-themes every tile live — proof that theming is just a variable swap, not a regeneration.</p>
    </section>

    <section class="doc" id="theming-doc">
      <h2>Theming</h2>
      <p class="lead">Each prop paints with <code>var(--ink)</code>, <code>var(--gold)</code>… declared on its own root
        element, so a hundred inlined props never leak styles into each other — and one attribute swap restyles a prop.
        Themes are plain JSON in <code>tokens/themes/</code>:</p>
      <pre class="code"><code>{ "id": "dark-fantasy", "style": {
    "--paper": "#241b12", "--gold": "#c9a227", "--ink": "#e8dcc0", …
} }</code></pre>
      <div class="panel">${paletteRows}</div>
    </section>
${registryBlock}

    <div class="toolbar">
      <input id="q" placeholder="Search props…" size="22" aria-label="Search props"/>
      <select id="retheme" aria-label="Re-theme all previews"><option value="">Original themes</option>${themeOptions}</select>
      <select id="remat" aria-label="Dice material">
        <option value="">Dice: material default</option>
        ${Object.entries(materials || {}).map(([id, m]) => `<option value="${attr(id)}">${esc(m.name)}</option>`).join('')}
      </select>
      <button class="btn sm" id="motion">Motion: on</button>
      <span class="hint">${manifest.length} assets · inline previews re-theme live</span>
    </div>
${sections}
  </main>
</div>

<footer class="site"><div class="in">
  <span>Board Game Props — generated by <code>npm run sheets</code>. Sources: <code>src/</code>, themes: <code>tokens/themes/</code>.</span>
  <span class="grow"></span>
  <a href="https://github.com/countBreadedDice/board_game_props_svg" target="_blank" rel="noopener">github.com/countBreadedDice</a>
</div></footer>
<div id="toast" role="status"></div>

<script>
(function () {
  var THEMES = ${JSON.stringify(themes.map((t) => ({ id: t.id, name: t.name, style: t.style })))};
  var MATERIALS = ${JSON.stringify(materials)};
  var BASE = ${JSON.stringify(registry ? registry.homepage : '.')};
  function varsOf(t) {
    var s = [];
    for (var k in t.style) s.push(k + ':' + t.style[k]);
    return s.join(';');
  }
  var toastEl = document.getElementById('toast'), toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1600);
  }
  // remember each preview svg's original style attribute
  var previews = Array.prototype.slice.call(document.querySelectorAll('.preview svg'));
  previews.forEach(function (svg) { svg.dataset.origStyle = svg.getAttribute('style') || ''; });

  document.getElementById('retheme').addEventListener('change', function (e) {
    var id = e.target.value;
    var theme = null;
    THEMES.forEach(function (t) { if (t.id === id) theme = t; });
    previews.forEach(function (svg) {
      svg.setAttribute('style', theme ? varsOf(theme) : (svg.dataset.origStyle || ''));
    });
    document.querySelectorAll('.badge').forEach(function (b) {
      b.textContent = theme ? theme.name : (b.dataset.orig || '');
    });
    if (theme) toast('All previews re-themed: ' + theme.name);
  });

  document.getElementById('remat').addEventListener('change', function (e) {
    var mat = MATERIALS[e.target.value];
    document.querySelectorAll('.tile[data-cat="dice"] .preview svg, .tile[data-cat="animated"] .preview svg')
      .forEach(function (svg) {
        var base = svg.dataset.origStyle || svg.getAttribute('style') || '';
        if (!svg.dataset.origStyle) svg.dataset.origStyle = base;
        if (!mat) { svg.setAttribute('style', base); return; }
        var keep = base.split(';').filter(function (d) { return d.trim() && d.indexOf('--mat-') !== 0; });
        for (var k in mat.style) keep.push(k + ':' + mat.style[k]);
        svg.setAttribute('style', keep.join(';'));
      });
    if (mat) toast('Dice materials: ' + mat.name);
  });

  var motionOn = true;
  document.getElementById('motion').addEventListener('click', function () {
    motionOn = !motionOn;
    document.body.classList.toggle('no-motion', !motionOn);
    this.textContent = 'Motion: ' + (motionOn ? 'on' : 'off');
  });

  var modeBtn = document.getElementById('mode');
  var saved = null; try { saved = localStorage.getItem('bgp-mode'); } catch (_) {}
  function setMode(m) {
    document.documentElement.setAttribute('data-mode', m);
    modeBtn.textContent = m === 'dark' ? '☀ light' : '☾ dark';
    try { localStorage.setItem('bgp-mode', m); } catch (_) {}
  }
  setMode(saved || (location.search.indexOf('dark') >= 0 ? 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  modeBtn.addEventListener('click', function () {
    setMode(document.documentElement.getAttribute('data-mode') === 'dark' ? 'light' : 'dark');
  });

  function copy(text, label) {
    var done = function () { toast(label); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text); done(); });
    } else { fallback(text); done(); }
  }
  function fallback(text) {
    var ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (_) {}
    document.body.removeChild(ta);
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b) return;
    var act = b.getAttribute('data-act');
    if (act === 'copy') {
      var svg = b.closest('.tile').querySelector('.preview svg');
      // previews are aria-hidden for the page; the copied asset must not be
      if (svg) { svg = svg.cloneNode(true); svg.removeAttribute('aria-hidden'); svg.removeAttribute('focusable'); }
      copy(svg ? svg.outerHTML : '', 'SVG copied to clipboard');
    } else if (act === 'install') {
      copy('npx shadcn@latest add ' + BASE + '/r/' + b.getAttribute('data-item') + '.json', 'Install command copied');
    } else if (act === 'install-all') {
      copy('npx shadcn@latest add ' + BASE + '/registry.json', 'Registry URL copied — browse all components');
    }
  });

  // filter/search
  var q = '';
  function applyFilter() {
    document.querySelectorAll('.tile').forEach(function (t) {
      t.classList.toggle('hide', q && t.getAttribute('data-search').indexOf(q) === -1);
    });
    document.querySelectorAll('section.group').forEach(function (g) {
      var any = g.querySelectorAll('.tile:not(.hide)').length;
      g.classList.toggle('hide', !any);
    });
  }
  document.getElementById('q').addEventListener('input', function (e) {
    q = e.target.value.trim().toLowerCase(); applyFilter();
  });

  // sidebar active state
  var links = Array.prototype.slice.call(document.querySelectorAll('nav.side a'));
  var obs = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      links.forEach(function (l) { l.classList.toggle('active', l.getAttribute('href') === '#' + en.target.id); });
    });
  }, { rootMargin: '-60px 0px -70% 0px' });
  document.querySelectorAll('main section[id]').forEach(function (s) { obs.observe(s); });
})();
</script>
<script src="../kit/mosaic.js"></script>
</body>
</html>
`;

  mkdirSync(join(distDir, 'gallery'), { recursive: true })
  writeFileSync(join(distDir, 'gallery', 'index.html'), html)
}
