/**
 * table.js — <bg-table>: the tabletop engine, TTS's object model in 2D DOM.
 *
 * Everything on the table is a scriptable object: {id, type, x, y, rot, z,
 * owner, state}. Objects drag anywhere, click = "use" (flip / roll / draw —
 * decided by the host's hooks, not here), hidden information via owner×view
 * (hands render face-up only for the seated player), the whole table plus
 * camera serializes to JSON and back.
 *
 * The table knows NOTHING about rules or games — that is what makes it an
 * engine: a game is a definition + hooks in host code (see dist/table).
 */
import { ART, applyTheme } from './art.js';

const SIZES = {
  card: [96, 134], deck: [96, 134], die: [88, 68],
  bag: [76, 76], token: [64, 64], board: [430, 396],
};
const DIE_ART = { 4: 'd4-solid', 6: 'd6-iso', 8: 'd8-solid', 12: 'd12-solid', 20: 'd20-solid' };

export class BgTable extends HTMLElement {
  static get observedAttributes() { return ['view']; }

  connectedCallback() {
    if (this._built) return;
    this._built = true;
    this.objects = new Map();
    this._els = new Map();
    this._z = 1;
    this._seq = 1;
    this.camera = { x: 40, y: 20 };
    this.zoom = 1;
    this.hooks = {};
    this.data = {};
    this.game = null;

    const height = Number(this.getAttribute('height')) || 540;
    this.innerHTML =
      `<div class="bgp-viewport" style="height:${height}px"><div class="bgp-world"></div></div>
       <div class="bgp-handbar"></div>`;
    this._vp = this.querySelector('.bgp-viewport');
    this._world = this.querySelector('.bgp-world');
    this._hand = this.querySelector('.bgp-handbar');

    this._bindPanZoom();
    this.view = this.getAttribute('view') || null;
  }

  attributeChangedCallback(name, oldV, newV) {
    if (name === 'view' && oldV !== null) this.setView(newV || null);
  }

  /* ---------------- API ---------------- */

  setView(v) { this.view = v || null; for (const o of this.objects.values()) this._paint(o); }

  spawn(def) {
    const obj = {
      id: def.id || `obj${this._seq++}`,
      type: def.type,
      x: def.x || 0, y: def.y || 0, rot: def.rot || 0,
      z: this._z++,
      owner: def.owner || null,
      state: Object.assign({ faceUp: def.type !== 'card' && def.type !== 'deck' }, def.state || {}),
    };
    this.objects.set(obj.id, obj);
    this._mount(obj);
    return obj;
  }

  find(id) { return this.objects.get(id) || null; }

  setState(id, patch) {
    const o = this.objects.get(id);
    if (!o) return null;
    Object.assign(o.state, patch);
    this._paint(o);
    return o;
  }

  moveTo(id, x, y) {
    const o = this.objects.get(id);
    if (!o) return null;
    o.x = x; o.y = y; o.z = this._z++;
    this._paint(o);
    return o;
  }

  remove(id) {
    const o = this.objects.get(id);
    if (!o) return;
    const el = this._els.get(id);
    if (el) el.remove();
    this._els.delete(id);
    this.objects.delete(id);
  }

  clear() { for (const id of [...this.objects.keys()]) this.remove(id); }

  /* ---------------- persistence ---------------- */

  serialize() {
    return {
      camera: { ...this.camera }, zoom: this.zoom, view: this.view,
      objects: [...this.objects.values()].map((o) => ({
        id: o.id, type: o.type, x: o.x, y: o.y, rot: o.rot, z: o.z,
        owner: o.owner, state: { ...o.state },
      })),
    };
  }

  load(s) {
    this.clear();
    this.camera = { ...s.camera }; this.zoom = s.zoom;
    this._z = Math.max(1, ...s.objects.map((o) => o.z || 1));
    for (const o of s.objects) {
      this.objects.set(o.id, { ...o, state: { ...o.state } });
      this._mount(this.objects.get(o.id));
    }
    this._applyCamera();
    this.setView(s.view);
  }

  /* ---------------- interaction internals ---------------- */

  _bindPanZoom() {
    this._vp.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.bgp-piece')) return; // piece drag handled there
      const start = { x: e.clientX, y: e.clientY, cx: this.camera.x, cy: this.camera.y };
      this._vp.setPointerCapture(e.pointerId);
      const move = (ev) => {
        this.camera.x = start.cx + (ev.clientX - start.x);
        this.camera.y = start.cy + (ev.clientY - start.y);
        this._applyCamera();
      };
      const up = () => { this._vp.removeEventListener('pointermove', move); };
      this._vp.addEventListener('pointermove', move);
      this._vp.addEventListener('pointerup', up, { once: true });
    });
    this._vp.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = this._vp.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      const wx = (px - this.camera.x) / this.zoom, wy = (py - this.camera.y) / this.zoom;
      this.zoom = Math.min(2, Math.max(0.4, this.zoom * (e.deltaY < 0 ? 1.12 : 0.9)));
      this.camera.x = px - wx * this.zoom;
      this.camera.y = py - wy * this.zoom;
      this._applyCamera();
    }, { passive: false });
  }

  _applyCamera() {
    this._world.style.transform = `translate(${this.camera.x}px, ${this.camera.y}px) scale(${this.zoom})`;
  }

  _mount(obj) {
    if (this._els.has(obj.id)) { this._paint(obj); return; }
    const el = document.createElement('div');
    el.className = 'bgp-piece';
    el.dataset.id = obj.id;
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.addEventListener('pointerdown', (e) => this._pieceDrag(e, obj, el));
    // keyboard twin of "click = use": Enter/Space perform the same hook
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (this.hooks.use) this.hooks.use(obj, this);
    });
    this._els.set(obj.id, el);
    this._paint(obj);
  }

  _pieceDrag(e, obj, el) {
    if (e.button !== 0) return;
    e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    const startWorld = this._screenToWorld(e.clientX, e.clientY);
    const off = { x: obj.x - startWorld.x, y: obj.y - startWorld.y };
    let dragged = false;
    const move = (ev) => {
      const w = this._screenToWorld(ev.clientX, ev.clientY);
      const nx = w.x + off.x, ny = w.y + off.y;
      if (Math.hypot(nx - obj.x, ny - obj.y) > 3) dragged = true;
      if (!dragged) return;
      obj.x = nx; obj.y = ny;
      obj.z = this._z++;
      el.classList.add('dragging');
      this._transform(obj, el);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.classList.remove('dragging');
      if (dragged) { this.hooks.drop && this.hooks.drop(obj, this); }
      else { this.hooks.use && this.hooks.use(obj, this); } // click = use
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up, { once: true });
  }

  _screenToWorld(cx, cy) {
    const rect = this._vp.getBoundingClientRect();
    return { x: (cx - rect.left - this.camera.x) / this.zoom, y: (cy - rect.top - this.camera.y) / this.zoom };
  }

  _transform(obj, el) {
    el.style.transform = `translate(${obj.x}px, ${obj.y}px) rotate(${obj.rot || 0}deg)`;
    el.style.zIndex = obj.z;
  }

  _artFor(obj) {
    const st = obj.state;
    switch (obj.type) {
      case 'card': return st.faceUp ? (ART[st.prop] || ART['card-back']) : ART['card-back'];
      case 'deck': return ART['card-back'];
      case 'die': return ART[DIE_ART[st.faces] || 'd6-iso'] || ART['d6-iso'];
      case 'bag': return ART['chip'];
      case 'board': return ART['hex-grid'] || '';
      case 'token': return ART[st.art || 'meeple'] || ART['meeple'];
      default: return '';
    }
  }

  _badgeFor(obj) {
    const st = obj.state;
    if (obj.type === 'die' && st.value != null) return String(st.value);
    if (obj.type === 'card' && st.faceUp && st.value != null) return String(st.value);
    if (obj.type === 'deck' && st.count != null) return String(st.count);
    if (obj.type === 'bag' && st.count != null) return String(st.count);
    if (obj.type === 'token' && st.label) return String(st.label);
    return null;
  }

  /** Accessible name for a piece; hidden cards never leak their contents. */
  _labelFor(obj) {
    const st = obj.state;
    if (obj.type === 'card' && st.inHand && obj.owner !== this.view) return 'Hidden card';
    switch (obj.type) {
      case 'card': {
        const what = `Card ${st.prop || ''}${st.faceUp ? (st.value != null ? ` ${st.value}` : '') : ' (face down)'}`.trim();
        return st.inHand && obj.owner ? `${what} in ${obj.owner}'s hand` : what;
      }
      case 'deck': return `Deck${st.count != null ? `, ${st.count} cards` : ''}`;
      case 'die': return `Die d${st.faces || 6}${st.value != null ? ` showing ${st.value}` : ''}`;
      case 'bag': return `Bag${st.count != null ? `, ${st.count}` : ''}`;
      case 'token': return `Token ${st.label || st.art || ''}`.trim();
      case 'board': return 'Game board';
      default: return obj.type;
    }
  }

  _paint(obj) {
    const el = this._els.get(obj.id);
    if (!el) return;
    el.setAttribute('aria-label', this._labelFor(obj));
    const [w, h] = SIZES[obj.type] || SIZES.token;
    el.style.width = `${w}px`;
    if (obj.type !== 'die') el.style.height = '';
    else el.style.height = `${h}px`;

    const inHand = obj.type === 'card' && obj.state.inHand;
    const secret = inHand && obj.owner !== this.view;

    if (inHand && !secret && this.view) {
      el.classList.add('in-hand');
      if (el.parentElement !== this._hand) this._hand.appendChild(el);
      el.style.transform = '';
      el.style.position = 'relative';
      el.style.left = el.style.top = '';
      const idx = [...this._hand.children].indexOf(el);
      const spread = this._hand.children.length;
      el.style.rotate = `${((idx - (spread - 1) / 2) * 4).toFixed(1)}deg`;
      el.style.marginLeft = idx === 0 ? '0' : '-34px';
      el.style.zIndex = 10 + idx;
    } else {
      el.classList.remove('in-hand');
      el.style.position = 'absolute';
      el.style.rotate = '';
      el.style.marginLeft = '';
      if (secret) { el.style.display = 'none'; }
      else {
        el.style.display = '';
        if (el.parentElement !== this._world) this._world.appendChild(el);
        this._transform(obj, el);
      }
    }

    if (secret) { el.innerHTML = ''; return; } // never keep face-up content in a hidden card's DOM

    const badge = this._badgeFor(obj);
    el.innerHTML = this._artFor(obj) + (badge ? `<span class="bgp-badge">${String(badge)}</span>` : '');
    const overrides = obj.type === 'token' && obj.state.color ? { '--primary': obj.state.color } : null;
    applyTheme(el, overrides);
    el.dataset.type = obj.type;
  }
}

export function registerTable() {
  if (!customElements.get('bg-table')) customElements.define('bg-table', BgTable);
}
