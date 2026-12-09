/**
 * dom-shim.mjs — the smallest DOM that runs the kit's Web Components headlessly.
 *
 * Not a browser: Element/document/customElements/CustomEvent are implemented
 * only as far as the kit uses them, so table.js / pawn.js / deck-ui.js can be
 * exercised by node:test with zero dependencies. Install BEFORE importing the
 * components (they extend HTMLElement at module evaluation):
 *
 *   import { installDom } from './dom-shim.mjs'
 *   installDom()
 *   const { BgTable } = await import('./table.js')
 */

const VOID_TAGS = /^(br|img|input|hr|meta|link|source|track|wbr)$/i

class ClassList {
  constructor(el) { this.el = el; this.set = new Set() }
  add(...names) { for (const n of names) if (n) this.set.add(n); this._sync() }
  remove(...names) { for (const n of names) this.set.delete(n); this._sync() }
  contains(n) { return this.set.has(n) }
  toggle(n, force) {
    const on = force === undefined ? !this.set.has(n) : force
    on ? this.set.add(n) : this.set.delete(n)
    this._sync()
    return on
  }
  _sync() { this.el._className = [...this.set].join(' ') }
}

export class Element {
  constructor(tagName = 'div') {
    this.tagName = String(tagName).toUpperCase()
    this.children = []
    this.parentElement = null
    this.attributes = new Map()
    this.dataset = {}
    this.classList = new ClassList(this)
    this.style = {
      setProperty(k, v) { this[k] = v },
      removeProperty(k) { delete this[k] },
      getPropertyValue(k) { return this[k] ?? '' },
    }
    this._listeners = new Map()
    this._innerHTML = ''
    this._parsed = true
  }

  /* ---- attributes ---- */
  setAttribute(name, value) {
    this.attributes.set(name, String(value))
    if (name === 'class') this.className = value
    else if (name === 'id') this.id = String(value)
    else if (name.startsWith('data-')) {
      this.dataset[name.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(value)
    }
  }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null }
  hasAttribute(name) { return this.attributes.has(name) }
  removeAttribute(name) { this.attributes.delete(name) }
  get className() { return this._className || '' }
  set className(v) {
    this._className = String(v)
    this.classList.set = new Set(this._className.split(/\s+/).filter(Boolean))
  }

  /* ---- tree ---- */
  appendChild(child) {
    if (child.parentElement) child.parentElement.removeChild(child)
    child.parentElement = this
    this.children.push(child)
    return child
  }
  removeChild(child) {
    const i = this.children.indexOf(child)
    if (i >= 0) this.children.splice(i, 1)
    child.parentElement = null
    return child
  }
  remove() { if (this.parentElement) this.parentElement.removeChild(this) }

  /* ---- innerHTML: lazily parsed only when someone queries into it ---- */
  get innerHTML() { return this._innerHTML }
  set innerHTML(html) {
    this._innerHTML = String(html)
    this.children = []
    this._parsed = false
  }
  _ensureParsed() {
    if (this._parsed) return
    this._parsed = true
    this.children = []
    const stack = [this]
    const re = /<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g
    for (const m of this._innerHTML.matchAll(re)) {
      const [, closing, tag, attrs, selfClose] = m
      if (closing) { if (stack.length > 1) stack.pop(); continue }
      const el = new Element(tag)
      for (const a of attrs.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) el.setAttribute(a[1], a[2] ?? '')
      stack[stack.length - 1].appendChild(el)
      if (!selfClose && !VOID_TAGS.test(tag)) stack.push(el)
    }
  }

  /* ---- selectors (simple: tag, .class, #id, optionally combined) ---- */
  matches(sel) {
    return String(sel).split(',').some((part) => {
      const last = part.trim().split(/\s+/).pop()
      if (!last) return false
      const tag = (last.match(/^[a-zA-Z][\w-]*/) || [])[0]
      const classes = (last.match(/\.([\w-]+)/g) || []).map((s) => s.slice(1))
      const id = (last.match(/#([\w-]+)/) || [])[1]
      if (tag && this.tagName !== tag.toUpperCase()) return false
      if (id && this.getAttribute('id') !== id) return false
      return classes.every((c) => this.classList.contains(c))
    })
  }
  * _descendants() {
    for (const c of this.children) { yield c; yield* c._descendants() }
  }
  querySelector(sel) {
    this._ensureParsed()
    for (const el of this._descendants()) {
      el._ensureParsed()
      if (el.matches(sel)) return el
    }
    return null
  }
  querySelectorAll(sel) {
    this._ensureParsed()
    const out = []
    for (const el of this._descendants()) {
      el._ensureParsed()
      if (el.matches(sel)) out.push(el)
    }
    return out
  }
  closest(sel) {
    for (let el = this; el; el = el.parentElement) if (el.matches(sel)) return el
    return null
  }

  /* ---- events ---- */
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, [])
    this._listeners.get(type).push(fn)
  }
  removeEventListener(type, fn) {
    const list = this._listeners.get(type)
    if (!list) return
    const i = list.indexOf(fn)
    if (i >= 0) list.splice(i, 1)
  }
  dispatchEvent(ev) {
    ev.target = ev.target || this
    for (let node = this; node; node = ev.bubbles ? node.parentElement : null) {
      ev.currentTarget = node
      for (const fn of [...(node._listeners.get(ev.type) || [])]) fn.call(node, ev)
    }
    return true
  }

  /* ---- browser no-ops the kit touches ---- */
  setPointerCapture() {}
  releasePointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 } }
  focus() {}
  blur() {}
}

export class CustomEvent {
  constructor(type, init = {}) {
    this.type = type
    this.detail = init.detail
    this.bubbles = Boolean(init.bubbles)
    this.composed = Boolean(init.composed)
    this.target = null
    this.currentTarget = null
  }
}

/** Install the globals once; returns the shim handles for direct use. */
export function installDom() {
  if (globalThis.__bgpDom) return globalThis.__bgpDom
  const document = {
    createElement: (tag) => new Element(tag),
    body: new Element('body'),
    documentElement: new Element('html'),
  }
  const registry = new Map()
  const customElements = {
    define: (name, ctor) => registry.set(name, ctor),
    get: (name) => registry.get(name),
  }
  Object.assign(globalThis, {
    HTMLElement: Element,
    Element,
    document,
    customElements,
    CustomEvent,
    requestAnimationFrame: (fn) => { fn(0); return 0 },
    cancelAnimationFrame: () => {},
  })
  globalThis.__bgpDom = { Element, document, customElements, CustomEvent }
  return globalThis.__bgpDom
}
