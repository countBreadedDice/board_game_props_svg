/**
 * mosaic.js — decorative animated triangle mosaic background.
 *
 * After Donovan's CodePen (bGdQVYO), rewritten dependency-free. Auto-mounts
 * into every [data-mosaic] element; the triangle tones adapt to the page
 * background (light or dark) and regenerate when the page mode changes.
 *
 * Usage: <div class="mosaic" data-mosaic aria-hidden="true"></div>
 *        <script src="../kit/mosaic.js"></script>
 */
(function () {
  var STYLE_ID = 'mosaic-style';
  var GREY_LIGHT = [195, 240];
  var GREY_DARK = [18, 60];
  var DUR = [3, 9];
  var MAX_CELLS = 400; // safety cap, keeps phones light

  function rnd(min, max) { return Math.round(Math.random() * (max - min) + min); }
  function n(v) { return Math.round(v * 10) / 10; }

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent =
      '.mosaic{position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:var(--mosaic-opacity,.3)}' +
      '.mosaic svg{display:block;width:100%;height:100%}' +
      '.mosaic path{animation:mosaicPulse var(--dur,5s) ease-in-out infinite}' +
      '@keyframes mosaicPulse{0%,100%{fill:var(--c1)}50%{fill:var(--c2)}}' +
      '@media (prefers-reduced-motion:reduce){.mosaic path{animation:none}}';
    document.head.appendChild(s);
  }

  function isDark() {
    var mode = document.documentElement.getAttribute('data-mode');
    if (mode === 'dark') return true;
    if (mode === 'light') return false;
    var el = document.body || document.documentElement;
    var bg = getComputedStyle(el).backgroundColor;
    var m = bg && bg.match(/(\d+(?:\.\d+)?)/g);
    if (!m || m.length < 3) {
      return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return (Number(m[0]) + Number(m[1]) + Number(m[2])) / 3 < 128;
  }

  function build(host) {
    var dark = isDark();
    var range = dark ? GREY_DARK : GREY_LIGHT;
    host.style.setProperty('--mosaic-opacity', dark ? '.5' : '.3');
    var w = window.innerWidth;
    var h = window.innerHeight;
    var dx = Math.max(w / 15, h / 12, 40);
    if ((w / dx) * (h / dx) > MAX_CELLS) dx = Math.sqrt((w * h) / MAX_CELLS);
    var cols = Math.ceil(w / dx);
    var rows = Math.ceil(h / dx);
    var out = [];
    for (var i = 0; i < cols; i++) {
      for (var j = 0; j < rows; j++) {
        var x = i * dx;
        var y = j * dx;
        var mx = x + dx / 2;
        var my = y + dx / 2;
        var ds = [
          'M ' + n(x) + ' ' + n(y) + ' h ' + n(dx) + ' L ' + n(mx) + ' ' + n(my),
          'M ' + n(x) + ' ' + n(y + dx) + ' h ' + n(dx) + ' L ' + n(mx) + ' ' + n(my),
          'M ' + n(x) + ' ' + n(y) + ' v ' + n(dx) + ' L ' + n(mx) + ' ' + n(my),
          'M ' + n(x + dx) + ' ' + n(y) + ' v ' + n(dx) + ' L ' + n(mx) + ' ' + n(my),
        ];
        for (var k = 0; k < 4; k++) {
          var c1 = rnd(range[0], range[1]);
          var c2 = rnd(range[0], range[1]);
          out.push('<path d="' + ds[k] + '" style="--c1:rgb(' + c1 + ',' + c1 + ',' + c1 +
            ');--c2:rgb(' + c2 + ',' + c2 + ',' + c2 + ');--dur:' + rnd(DUR[0], DUR[1]) + 's"></path>');
        }
      }
    }
    host.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h +
      '" aria-hidden="true">' + out.join('') + '</svg>';
  }

  function mount(host) {
    if (!host || host._mosaic) return;
    host._mosaic = true;
    injectStyle();
    build(host);
    var timer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { build(host); }, 250);
    });
  }

  function auto() {
    var hosts = document.querySelectorAll('[data-mosaic]');
    for (var i = 0; i < hosts.length; i++) mount(hosts[i]);
    if (!hosts.length) return;
    // regenerate when the page flips between light and dark (gallery toggle)
    var last = document.documentElement.getAttribute('data-mode');
    new MutationObserver(function () {
      var mode = document.documentElement.getAttribute('data-mode');
      if (mode === last) return;
      last = mode;
      for (var k = 0; k < hosts.length; k++) build(hosts[k]);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'class'] });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto);
  else auto();
  window.mountMosaic = mount;
})();
