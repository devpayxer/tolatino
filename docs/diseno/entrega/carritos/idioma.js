/* El idioma del dibujo: cada texto que se pinta pasa por aquí. En inglés busca su par en EN (tanda-N/en.js); lo que falte queda en español y se anota en window.FALTA. */
import React from 'react';
import { EN, FR } from 'en';
const letra = /[a-záéíóúñ]{2}/i, memo = new Map();
export function tr(x) {
  if (globalThis.IDI !== 'en' || typeof x !== 'string' || !letra.test(x)) return x;
  if (memo.has(x)) return memo.get(x);
  const c = x.trim(), pon = (y) => x.replace(c, () => y);
  let r = EN[c] !== undefined ? pon(EN[c]) : null;
  if (r === null) for (const [re, f] of FR) { const m = re.exec(c); if (m) { r = pon(f(...m.slice(1).map((z) => (z === undefined ? '' : z === c ? z : tr(z))))); break; } }
  if (r === null) { (globalThis.FALTA ??= new Set()).add(c); r = x; }
  memo.set(x, r); return r;
}
const PR = ['placeholder', 'aria-label', 'title', 'alt'], baja = (c) => (Array.isArray(c) ? c.map(baja) : tr(c));
export const React_ = React;
export function hh(t, p, ...c) {
  if ((typeof t !== 'string' && t !== React.Fragment) || globalThis.IDI !== 'en') return React.createElement(t, p, ...c);
  let q = p; if (p) for (const k of PR) if (typeof p[k] === 'string') { if (q === p) q = { ...p }; q[k] = tr(p[k]); }
  return React.createElement(t, q, ...c.map(baja));
}
