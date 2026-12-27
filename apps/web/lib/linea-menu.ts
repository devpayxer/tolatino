/* C-6, pieza 4 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 7 a 11) · LA función del precio de una línea del menú: opciones, cantidad por opción, opción dentro de opción, partes de
   un combo y libras. Sin base ni cookies: la pantalla la usa para enseñar y el servidor para cobrar, con lo que ÉL leyó de la base. Nadie más suma.
   · Lo elegido va por camino: `sel["7"] = [0, 0, 2]` es dos veces la opción 0 y una la 2 del grupo 7; `sel["7/2/9"]` es lo elegido en el grupo 9, que abre la opción 2 del 7.
   · Una parte de un combo es un grupo más (clave «c» + su id): cada opción es un plato, con lo que suma, y abre los grupos de ese plato.
   Comparado (regla 4): DoorDash (máximo por grupo y por opción) y Toast (la opción que abre otro grupo se elige una sola vez). */
export type OpLinea = { k: string; cents: number; off: boolean; max?: number /* cuántas veces (1) */; abre?: readonly string[] };
export type GrpLinea = { req: boolean; min?: number /* si es obligatorio, al menos 1 */; max: number /* unidades, no opciones */; o: readonly OpLinea[] };
export type Grupos = Readonly<Record<string, GrpLinea>>;
export type Sel = Readonly<Record<string, readonly number[]>>;
export type PlatoLinea = { cents: number; grp: readonly string[]; lb?: 1 | 0.5 | 0.25 | null /* se vende por libra, de a cuánto */ };
export type Elegida = { camino: string; gid: string; ix: number; n: number; cents: number /* de una */ };
/* Por qué una línea no se puede cobrar: `cambio` = el menú ya no es ese; `falta` / `pasa` = del grupo; `tope` = de una opción; `agotada`; `cantidad` (libras o unidades). */
export type Mal = { por: "cambio" } | { por: "falta" | "pasa"; gid: string; n: number } | { por: "tope" | "agotada"; gid: string; ix: number; n: number } | { por: "cantidad" };
export type Cuenta = { unit: number /* una unidad, o una libra, con sus opciones */; total: number; ops: Elegida[]; mal: Mal | null };

const HONDO = 3; // plato → parte del combo → grupo de esa parte → opción en dos pasos
export const LB_MAX = 50;
export const minimo = (g: GrpLinea) => (g.req ? Math.max(1, g.min ?? 1) : 0);
export const topeOpcion = (g: GrpLinea, o: OpLinea) => (o.abre?.length ? 1 : Math.min(g.max, Math.max(1, o.max ?? 1)));

/* ¿Se puede elegir? Una opción que abre un grupo obligatorio donde no queda bastante, o que ya no está, tampoco se vende. */
export function seElige(grps: Grupos, o: OpLinea, hondo = 0): boolean {
  if (o.off) return false;
  return (o.abre ?? []).every((id) => { const g = grps[id]; return hondo < HONDO && !!g && cabe(grps, g, hondo + 1); });
}
/* Si es obligatorio, ¿queda bastante para cumplirlo? Con menos, el plato (o la opción que lo abre) está agotado. */
export const cabe = (grps: Grupos, g: GrpLinea, hondo = 0): boolean =>
  !g.req || g.o.reduce((a, o) => a + (seElige(grps, o, hondo) ? topeOpcion(g, o) : 0), 0) >= minimo(g);
export const platoAgotado = (p: PlatoLinea, grps: Grupos): boolean => p.grp.some((id) => !grps[id] || !cabe(grps, grps[id]!));

/* La cuenta de una línea. Suma siempre lo que reconoce (la hoja enseña el precio mientras se elige); si algo impide cobrarla, `mal` dice lo primero que choca y el servidor NO la
   cobra. `q` son unidades; en lo que va por libra, `lb` son las libras y `q` es 1. `k` son los nombres que la persona vio: si ya no coinciden, el menú cambió. */
export function cuentaLinea(p: PlatoLinea, grps: Grupos, l: { ch: Sel; k?: Readonly<Record<string, readonly string[]>> | null; q: number; lb?: number | null }): Cuenta {
  const ops: Elegida[] = [], vistos = new Set<string>();
  let mal: Mal | null = null, unit = p.cents;
  const choca = (m: Mal) => { mal ??= m; };
  const grupo = (gid: string, camino: string, hondo: number) => {
    vistos.add(camino);
    const g = grps[gid], sel = Array.isArray(l.ch[camino]) ? l.ch[camino]! : [], k = l.k?.[camino];
    if (!g || hondo > HONDO) return choca({ por: "cambio" });
    const n = new Map<number, number>();
    sel.forEach((ix, i) => {
      const o = Number.isInteger(ix) ? g.o[ix] : undefined;
      if (!o || (k && k[i] !== o.k)) return choca({ por: "cambio" });
      n.set(ix, (n.get(ix) ?? 0) + 1);
    });
    if (sel.length > g.max) choca({ por: "pasa", gid, n: g.max });
    if (sel.length < minimo(g)) choca({ por: "falta", gid, n: minimo(g) });
    for (const [ix, veces] of n) {
      const o = g.o[ix]!, tope = topeOpcion(g, o);
      if (!seElige(grps, o, hondo)) choca({ por: "agotada", gid, ix, n: 0 });
      if (veces > tope) choca({ por: "tope", gid, ix, n: tope });
      ops.push({ camino, gid, ix, n: veces, cents: o.cents });
      unit += o.cents * veces;
      for (const sub of o.abre ?? []) grupo(sub, `${camino}/${ix}/${sub}`, hondo + 1);
    }
  };
  for (const gid of p.grp) grupo(gid, gid, 0);
  if (Object.keys(l.ch).some((c) => !vistos.has(c))) choca({ por: "cambio" });
  // Libras en cuartos enteros: ni 0.1 + 0.2 ni un redondeo por opción; se redondea una vez, al final.
  const porLb = !!p.lb && l.lb != null, cuartos = porLb ? l.lb! * 4 : 0;
  const bien = porLb ? l.q === 1 && cuartos > 0 && l.lb! <= LB_MAX && Number.isInteger(l.lb! / p.lb!) : l.lb == null && Number.isInteger(l.q) && l.q >= 1;
  if (!bien) choca({ por: "cantidad" });
  return { unit, total: !bien ? 0 : porLb ? Math.round((unit * cuartos) / 4) : unit * l.q, ops, mal };
}

/* Lo que sigue teniendo sentido al cambiar una elección: se van los caminos de una opción que ya no está elegida. */
export function podar(p: PlatoLinea, grps: Grupos, ch: Sel): Record<string, number[]> {
  const r: Record<string, number[]> = {};
  const grupo = (gid: string, camino: string, hondo: number) => {
    const g = grps[gid];
    if (!g || hondo > HONDO || !ch[camino]) return;
    const sel = ch[camino]!.filter((ix) => g.o[ix]);
    if (sel.length) r[camino] = sel;
    for (const ix of new Set(sel)) for (const sub of g.o[ix]!.abre ?? []) grupo(sub, `${camino}/${ix}/${sub}`, hondo + 1);
  };
  for (const gid of p.grp) grupo(gid, gid, 0);
  return r;
}
