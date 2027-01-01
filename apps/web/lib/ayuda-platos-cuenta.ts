import { impuestoDeGrupo, impuestoExacto } from "./dinero-comun";

/* 1 ene 2027 · Comida, ayuda por plato (docs/diseno/plan/comida-ayuda-motor.md, A2) · Cuánto se pagó por cada plato de un pedido: su precio con opciones, menos su parte del cupón, más su impuesto.
   La cuenta de pedir.ts al revés: el cupón solo toca lo que no es alcohol, y el impuesto se redondea una vez por grupo (lo que no es alcohol y el alcohol). Los centavos que sobran al repartir
   van en orden fijo (mayor resto y, a igualdad, la línea más antigua), así que todos los platos juntos suman EXACTO lo pagado por platos. El envío, la propina y los cargos no entran.
   Si los números guardados no cuadran, null: quien llama no promete un monto y contesta el negocio. Puro, sin base ni red. Guardián ayudaPorPlato. */
export type LineaCuenta = { id: string; total: number; qty: number; pct: number | string | null; alcohol: boolean };
export type PedidoCuenta = { sub: number; tax: number; desc: number };
const entero = (n: number) => Number.isSafeInteger(n) && n >= 0;

/* Reparte `total` según los pesos, en enteros: la suma es exactamente `total`. Sin pesos y con algo que repartir, null. */
export function repartir(total: number, pesos: readonly number[]): number[] | null {
  if (!entero(total) || !pesos.every(entero)) return null;
  const W = pesos.reduce((a, b) => a + BigInt(b), BigInt(0)), T = BigInt(total);
  if (total === 0) return pesos.map(() => 0);
  if (W === BigInt(0)) return null;
  const base = pesos.map((p) => Number((T * BigInt(p)) / W)), resto = pesos.map((p, i) => ({ i, r: (T * BigInt(p)) % W }));
  let falta = total - base.reduce((a, b) => a + b, 0);
  for (const x of resto.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1))) { if (falta <= 0) break; base[x.i]! += 1; falta--; }
  return base;
}

/* Lo pagado por cada línea, con su parte del cupón y del impuesto. Las líneas, en el orden del pedido. */
export function pagadoPorLinea(L: readonly LineaCuenta[], P: PedidoCuenta): Map<string, number> | null {
  if (![P.sub, P.tax, P.desc].every(entero) || !L.every((l) => entero(l.total) && Number.isInteger(l.qty) && l.qty > 0)) return null;
  if (L.reduce((a, l) => a + l.total, 0) !== P.sub) return null;
  const com = L.filter((l) => !l.alcohol), alc = L.filter((l) => l.alcohol);
  const impAlc = impuestoDeGrupo(alc.map((l) => ({ c: l.total, pct: l.pct })));
  if (impAlc === null || impAlc > P.tax) return null;
  const cup = repartir(P.desc, com.map((l) => l.total));
  if (!cup || com.some((l, i) => cup[i]! > l.total)) return null;
  const pesos = (X: readonly LineaCuenta[], menos: readonly number[]) => { const w = X.map((l, i) => impuestoExacto(l.total - (menos[i] ?? 0), l.pct)); return w.every((x): x is number => x !== null) ? w : null; };
  const wc = pesos(com, cup), wa = pesos(alc, []);
  const ic = wc && repartir(P.tax - impAlc, wc), ia = wa && repartir(impAlc, wa);
  if (!ic || !ia) return null;
  const m = new Map<string, number>();
  com.forEach((l, i) => m.set(l.id, l.total - cup[i]! + ic[i]!));
  alc.forEach((l, i) => m.set(l.id, l.total + ia[i]!));
  return m;
}

/* Lo que se pagó por `n` de las `qty` unidades de una línea, contando desde las ya devueltas: las unidades de una línea, pedidas de una en una o juntas, suman lo mismo. */
export const pagadoPorUnidades = (pagado: number, qty: number, n: number, desde = 0): number => {
  const hasta = (k: number) => Math.floor((pagado * k) / qty);
  return hasta(Math.min(qty, desde + n)) - hasta(Math.min(qty, desde));
};
