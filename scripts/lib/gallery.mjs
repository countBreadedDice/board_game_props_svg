import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Build a self-contained gallery: every generated SVG is inlined (ids are
 *  already namespaced, so no collisions), with category/theme filters and a
 *  light/dark backdrop toggle. */
export function buildGallery(distDir, manifest, themesFull) {
  const order = ['cards', 'dice', 'pawns', 'tokens', 'animated', 'boards', 'print']
  const themes = themesFull || [...new Map(manifest.map((a) => [a.theme.id, a.theme])).values()]

  const groups = order
    .map((cat) => {
      const assets = manifest.filter((a) => a.category === cat)
      if (!assets.length) return ''
      const tiles = assets
        .map((a) => {
          const svg = readFileSync(join(distDir, a.file), 'utf8').replace(/^<\?xml[^?]*\?>\s*/m, '')
          return `      <figure class="tile" data-cat="${a.category}" data-theme="${a.theme.id}" data-name="${esc((a.title + ' ' + a.theme.name).toLowerCase())}">
        <div class="canvas">${svg}</div>
        <figcaption>
          <span class="t">${esc(a.title)}</span>
          <span class="th">${esc(a.theme.name)}</span>
          <span class="meta">${esc(a.dims || a.size)}</span>
          <a class="dl" href="../${a.file}" download>SVG</a>
        </figcaption>
      </figure>`
        })
        .join('\n')
      return `    <section class="group" data-cat="${cat}">
      <h2>${cat[0].toUpperCase() + cat.slice(1)}<span>${assets.length}</span></h2>
      <div class="grid">
${tiles}
      </div>
    </section>`
    })
    .join('\n')

  const themeChips = themes
    .map((t) => `      <button class="chip" data-theme="${t.id}"><i style="background:${t.style['--primary']}"></i>${esc(t.name)}</button>`)
    .join('\n')

  const cats = ['all', ...new Set(manifest.map((a) => a.category))]
  const catBtns = cats.map((c) => `      <button class="fbtn${c === 'all' ? ' on' : ''}" data-cat="${c}">${c === 'all' ? 'All' : c[0].toUpperCase() + c.slice(1)}</button>`).join('\n')

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Board Game Props · SVG Gallery</title>
<style>
  :root { --bg:#111318; --panel:#191c23; --line:#2a2f3a; --txt:#e6e8ee; --dim:#8b93a5; --acc:#c9a227; }
  * { box-sizing: border-box; }
  body { margin:0; font:14px/1.5 'Segoe UI', system-ui, sans-serif; background:var(--bg); color:var(--txt); }
  header { position:sticky; top:0; z-index:5; background:var(--bg); border-bottom:1px solid var(--line); padding:14px 22px; display:flex; flex-wrap:wrap; gap:10px 16px; align-items:center; }
  header h1 { font-size:17px; margin:0 12px 0 0; letter-spacing:.4px; }
  header h1 small { color:var(--dim); font-weight:400; }
  .fbtn { background:transparent; border:1px solid var(--line); color:var(--dim); padding:4px 12px; border-radius:99px; cursor:pointer; font:inherit; }
  .fbtn.on { background:var(--acc); color:#141207; border-color:var(--acc); font-weight:600; }
  .chip { background:var(--panel); border:1px solid var(--line); color:var(--dim); padding:4px 12px; border-radius:99px; cursor:pointer; font:inherit; display:inline-flex; align-items:center; gap:6px; }
  .chip i { width:10px; height:10px; border-radius:3px; display:inline-block; }
  .chip.off { opacity:.35; }
  #q { background:var(--panel); border:1px solid var(--line); color:var(--txt); padding:5px 12px; border-radius:99px; width:180px; outline:none; }
  #bgToggle { margin-left:auto; }
  main { padding:22px; max-width:1280px; margin:0 auto; }
  .group h2 { font-size:13px; text-transform:uppercase; letter-spacing:2px; color:var(--dim); border-bottom:1px solid var(--line); padding-bottom:6px; margin:26px 0 16px; display:flex; justify-content:space-between; }
  .group h2 span { color:var(--acc); }
  .grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(180px, 1fr)); gap:16px; }
  .tile { margin:0; background:var(--panel); border:1px solid var(--line); border-radius:10px; overflow:hidden; display:flex; flex-direction:column; }
  .tile.hide { display:none; }
  .group.hide { display:none; }
  .canvas { flex:1; min-height:200px; display:grid; place-items:center; padding:18px; background:
      repeating-conic-gradient(#e9eaee 0% 25%, #ffffff 0% 50%) 0 0 / 22px 22px; }
  body.paper-dark .canvas { background: repeating-conic-gradient(#23262d 0% 25%, #1b1e24 0% 50%) 0 0 / 22px 22px; }
  .canvas svg { max-width:100%; max-height:210px; width:auto; height:auto; filter:drop-shadow(0 6px 14px rgba(0,0,0,.22)); }
  figcaption { display:flex; flex-wrap:wrap; gap:4px 10px; align-items:baseline; padding:10px 12px; border-top:1px solid var(--line); }
  .t { font-weight:600; }
  .th { color:var(--acc); font-size:12px; }
  .meta { color:var(--dim); font-size:11px; margin-right:auto; }
  .dl { color:var(--dim); font-size:11px; border:1px solid var(--line); padding:2px 8px; border-radius:99px; text-decoration:none; }
  .dl:hover { color:var(--txt); border-color:var(--acc); }
  footer { color:var(--dim); font-size:12px; text-align:center; padding:30px 20px 40px; }
  footer code { color:var(--txt); background:var(--panel); padding:1px 6px; border-radius:4px; }
</style>
</head>
<body>
<header>
  <h1>Board Game Props <small>SVG library</small></h1>
  <nav id="cats">
${catBtns}
  </nav>
  <div id="themes">
${themeChips}
  </div>
  <input id="q" placeholder="search…" autocomplete="off"/>
  <button id="bgToggle" class="fbtn">backdrop ☀/☾</button>
</header>
<main>
${groups}
</main>
<footer>
  <code>dist/gallery/index.html</code> is generated by <code>npm run build</code> — do not edit.
  Sources live in <code>src/</code>, themes in <code>tokens/themes/</code>. Toggle <code>data-debug="on"</code> on any card SVG root to see print safe-zones.
</footer>
<script>
  const tiles = [...document.querySelectorAll('.tile')]
  let cat = 'all', q = ''
  const themeOn = new Set(${JSON.stringify(themes.map((t) => t.id))})
  function apply() {
    for (const t of tiles) {
      t.classList.toggle('hide',
        (cat !== 'all' && t.dataset.cat !== cat) ||
        !themeOn.has(t.dataset.theme) ||
        (q && !t.dataset.name.includes(q)))
    }
    for (const g of document.querySelectorAll('.group')) {
      g.classList.toggle('hide', cat !== 'all' && g.dataset.cat !== cat)
    }
  }
  document.getElementById('cats').addEventListener('click', e => {
    const b = e.target.closest('.fbtn'); if (!b) return
    cat = b.dataset.cat
    document.querySelectorAll('#cats .fbtn').forEach(x => x.classList.toggle('on', x === b))
    apply()
  })
  document.getElementById('themes').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return
    b.classList.toggle('off')
    themeOn.has(b.dataset.theme) ? themeOn.delete(b.dataset.theme) : themeOn.add(b.dataset.theme)
    apply()
  })
  document.getElementById('q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); apply() })
  document.getElementById('bgToggle').addEventListener('click', () => document.body.classList.toggle('paper-dark'))
</script>
</body>
</html>
`
  mkdirSync(join(distDir, 'gallery'), { recursive: true })
  writeFileSync(join(distDir, 'gallery', 'index.html'), html)
}
