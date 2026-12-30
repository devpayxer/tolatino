/* C-6, piezas 9 y 10 (docs/diseno/plan/comida-parte-4.md, reglas C1 y C2) · De lo que lee la base a una línea del pedido: arma los grupos del combo en el menú, pasa la línea por
   cuentaLinea (la única que suma) y dice qué guarda y qué inventario gasta. Sin base ni cookies. La pantalla usa los mismos grupos (PGrp trae min, max y abre).
   · Una opción elegida dos veces se guarda dos veces: cada lector (recibo, cocina, «Volver a pedir») la enseña y la copia sin saber de cantidades.
   · Una parte de combo guarda el id de su plato (p): de ahí vuelve su inventario (inventario_de_pedido, 1500). Lo elegido dentro de otra opción guarda su camino (c).
   · Las libras van en el nombre («Lechón · 1½ lb») y en su columna.
   Comparado (regla 4): DoorDash (tope por opción y por grupo) y Toast (el combo tiene su precio y cada elección puede sumar). */
import { comboGrupos, estadoCombo, partesDe, type Combo } from "./combo-grupos";
import { cuentaLinea, platoAgotado, type Elegida, type GrpLinea, type Mal } from "./linea-menu";
import { enLibras } from "./unidad-venta";

type Bi = { es: string; en: string };
export type OpGuardada = { g: Bi; o: Bi; cents: number; gid: string; ix: number; c?: string; p?: string };
export type CobroCompleto = { on: boolean; combos: Record<string, Combo> };
export const SIN_COMPLETO: CobroCompleto = { on: false, combos: {} };
type GrpVista = GrpLinea & { id: string; name: string; o: { l: string; k: string; cents: number; off: boolean; max?: number; abre?: readonly string[] }[] };
type PlatoVista = { id: string; cents: number; grp: string[]; ago: boolean; hrsOff: boolean; nosell: boolean; sinCobro: boolean; lb: 1 | 0.5 | 0.25 | null };

/* Un combo para otro día: lo que queda hoy de cada parte no cuenta; lo del día lo decide el motor de ese día (lineasConPartes las pasa como platos). */
const deOtroDia = (k: Combo): Combo => ({ ...k, ago: false, huecos: k.huecos.map((h) => ({ ...h, partes: h.partes.map((p) => ({ ...p, ago: false, quedan: null })) })) });
/* Pone en el menú los huecos de cada combo como grupos (clave «c» + id). El que no se puede vender sale agotado o fuera de venta. */
export function ponerCombos(m: { items: Record<string, PlatoVista>; grps: Record<string, GrpVista> }, F: CobroCompleto, x: { es: boolean; modo?: "pick" | "dlv" | null; otroDia?: boolean }): void {
  if (!F.on) return;
  const fuera = x.otroDia ? null : new Set(Object.values(m.items).filter((i) => i.hrsOff).map((i) => i.id));
  for (const [id, crudo] of Object.entries(F.combos)) {
    const it = m.items[id];
    if (!it) continue;
    const k = x.otroDia ? deOtroDia(crudo) : crudo, propios = it.grp.filter((g) => !g.startsWith("c")), base = Object.fromEntries(Object.entries(m.grps).filter(([g]) => !g.startsWith("c")));
    const e = estadoCombo(k, base, { modo: x.modo, fuera }), G = comboGrupos(k, base, { modo: x.modo, fuera });
    for (const h of k.huecos) {
      const c = `c${h.id}`, g = G.grps[c];
      if (!g) continue;
      const P = h.partes.filter((p) => p.viva);
      m.grps[c] = { ...g, id: c, name: x.es ? h.name.es : h.name.en || h.name.es, o: g.o.map((o, i) => ({ ...o, l: x.es ? P[i]!.name.es : P[i]!.name.en || P[i]!.name.es })) };
    }
    it.grp = [...G.grp, ...propios];
    if (!e.ok) { if (e.por === "agotado") it.ago = true; else { it.nosell = true; it.sinCobro = true; } }
  }
}
/* ¿Queda con qué cumplir sus grupos obligatorios? (también lo que cuelga de una opción) */
export const sinOpciones = (grp: readonly string[], grps: Readonly<Record<string, GrpLinea>>) => platoAgotado({ cents: 0, grp }, grps);

/* Las líneas con las partes de sus combos como platos sueltos: para lo que un motor revisa por plato (otro día y las paradas). Solo reconoce, no valida: eso lo hace lineaDePedido. */
export function lineasConPartes(F: CobroCompleto, lineas: readonly { item: string; ch?: unknown; q: number; lb?: unknown }[]): { item: string; q: number }[] {
  return lineas.flatMap((l) => {
    const item = String(l?.item ?? ""), k = F.on ? F.combos[item] : undefined, q = F.on && typeof l?.lb === "number" && l.lb > 0 ? Math.ceil(l.lb) : Number(l?.q);
    if (!k) return [{ item, q }];
    const G = comboGrupos(k, {}), ch = (l.ch && typeof l.ch === "object" ? l.ch : {}) as Record<string, unknown>, n = new Map<string, number>();
    for (const c of G.grp) for (const ix of Array.isArray(ch[c]) ? (ch[c] as unknown[]).slice(0, 40) : []) { const p = G.partes[c]?.[Number(ix)]; if (p) n.set(p, (n.get(p) ?? 0) + q); }
    return [{ item, q }, ...[...n].map(([id, u]) => ({ item: id, q: u }))];
  });
}

export type LineaLista = { q: number; lb: number | null; unit: number; total: number; ops: OpGuardada[]; nombre: Bi; gasta: { id: string; n: number }[] };
type Entra = { ch?: unknown; k?: unknown; q: number; lb?: unknown };
/* Una línea lista para cobrar, o lo primero que lo impide. `nombres(gid, ix)` da el grupo y la opción en los dos idiomas, como están en la base. */
export function lineaDePedido(F: CobroCompleto, it: { id: string; cents: number; grp: readonly string[]; lb: 1 | 0.5 | 0.25 | null }, grps: Readonly<Record<string, GrpLinea>>, nombre: Bi, l: Entra, nombres: (gid: string, ix: number) => { g: Bi; o: Bi } | null): { ok: true; l: LineaLista } | { ok: false; mal: Mal } {
  const no = (mal: Mal) => ({ ok: false as const, mal });
  const crudo = (l.ch && typeof l.ch === "object" ? l.ch : {}) as Record<string, unknown>, vio = (l.k && typeof l.k === "object" ? l.k : {}) as Record<string, unknown>;
  if (Object.keys(crudo).length > 80) return no({ por: "cambio" });
  const ch: Record<string, number[]> = {}, k: Record<string, string[]> = {};
  for (const [c, v] of Object.entries(crudo)) {
    const sel = Array.isArray(v) ? v.slice(0, 100).map(Number) : [];
    ch[c] = F.on ? sel : [...new Set(sel)]; // sin el interruptor una opción no va dos veces: como siempre
    if (Array.isArray(vio[c])) k[c] = (vio[c] as unknown[]).map(String);
  }
  const lb = F.on && it.lb && l.lb != null ? Number(l.lb) : null;
  if (F.on && l.lb != null && !it.lb) return no({ por: "cambio" });
  const r = cuentaLinea({ cents: it.cents, grp: it.grp, lb: it.lb }, grps, { ch, k, q: l.q, lb });
  if (r.mal) return no(r.mal);
  const combo = F.combos[it.id], partes = F.on && combo ? comboGrupos(combo, {}).partes : {};
  const ops: OpGuardada[] = [];
  for (const o of r.ops) {
    const n = nombres(o.gid, o.ix), p = partes[o.gid]?.[o.ix];
    if (!n || (o.gid.startsWith("c") && !p)) return no({ por: "cambio" });
    for (let i = 0; i < o.n; i++) ops.push({ g: n.g, o: n.o, cents: o.cents, gid: o.gid, ix: o.ix, ...(o.camino !== o.gid ? { c: o.camino } : {}), ...(p ? { p } : {}) });
  }
  const conLb = lb === null ? nombre : { es: `${nombre.es} · ${enLibras((x) => x, lb)}`, en: `${nombre.en} · ${enLibras((_, y) => y, lb)}` };
  return { ok: true, l: { q: l.q, lb, unit: r.unit, total: r.total, ops, nombre: conLb, gasta: [{ id: it.id, n: lb === null ? l.q : Math.ceil(lb) }, ...partesDe(r.ops as Elegida[], partes, l.q)] } };
}
/* Lo elegido en una línea ya hecha, como lo entiende el carrito: por camino, con los nombres que vio. */
export function carritoDeOps(ops: unknown): { ch: Record<string, number[]>; k: Record<string, string[]> } {
  const ch: Record<string, number[]> = {}, k: Record<string, string[]> = {};
  for (const x of (Array.isArray(ops) ? ops : []) as Partial<OpGuardada>[]) if (x?.gid != null && x.ix != null) { const c = x.c ?? x.gid; (ch[c] ??= []).push(x.ix); (k[c] ??= []).push(x.o?.es ?? ""); }
  return { ch, k };
}
