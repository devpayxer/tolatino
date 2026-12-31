/* C-7a (docs/diseno/plan/comida-parte-4.md, Z1 y Z2; 1504) · El envío por distancia. LA regla: el primer tramo que alcanza esa distancia. La usan todos los motores de Comida que llevan a domicilio
   (pedir, Fogón, pastel a la medida) y las pantallas. Pura, sin base. Comparado (regla 4): Toast y Uber Eats Direct cobran por zonas de millas, cada una con su precio y su mínimo. */
export type Tramo = { mi: number; fee: number; min: number };
export const TRAMOS_MAX = 5, TRAMO_MI_MAX = 10, TRAMO_ENVIO_MAX = 1500, TRAMO_MINIMO_MAX = 50000;
type Bi = { es: string; en: string };

/* Lo que manda la pantalla del negocio, revisado (la base lo vuelve a exigir: tramos_envio_ok). null = un solo precio. */
export function leerTramos(x: unknown): { ok: true; v: Tramo[] | null } | { ok: false; msg: Bi } {
  const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
  if (x == null || (Array.isArray(x) && !x.length)) return { ok: true, v: null };
  if (!Array.isArray(x) || x.length > TRAMOS_MAX) return no(`Hasta ${TRAMOS_MAX} tramos.`, `Up to ${TRAMOS_MAX} ranges.`);
  const v: Tramo[] = [];
  for (const [i, t] of (x as Partial<Tramo>[]).entries()) {
    const mi = t?.mi, fee = t?.fee, min = t?.min, n = i + 1;
    if (typeof mi !== "number" || !Number.isFinite(mi) || mi <= 0 || mi > TRAMO_MI_MAX || Math.abs(mi * 10 - Math.round(mi * 10)) > 1e-6) return no(`Tramo ${n}: las millas van de 0.1 a ${TRAMO_MI_MAX}.`, `Range ${n}: miles go from 0.1 to ${TRAMO_MI_MAX}.`);
    if (!Number.isSafeInteger(fee) || fee! < 0 || fee! > TRAMO_ENVIO_MAX) return no(`Tramo ${n}: lo que cobras por llevarlo va de $0 a $15.`, `Range ${n}: your delivery fee goes from $0 to $15.`);
    if (!Number.isSafeInteger(min) || min! < 0 || min! > TRAMO_MINIMO_MAX) return no(`Tramo ${n}: el pedido mínimo va de $0 a $500.`, `Range ${n}: the minimum order goes from $0 to $500.`);
    const r = Math.round(mi * 10) / 10;
    if (v.length && r <= v[v.length - 1]!.mi) return no(`Tramo ${n}: tiene que llegar más lejos que el anterior.`, `Range ${n}: it has to reach farther than the one before.`);
    v.push({ mi: r, fee: fee!, min: min! });
  }
  return { ok: true, v };
}
/* Lo que cobra y pide un negocio para esa distancia. Sin tramos, lo de siempre. Sin distancia todavía (nadie ha dado su dirección), el primer tramo: la pantalla dice «desde». */
export function envioPara(x: { fee: number; min: number; tramos?: readonly Tramo[] | null }, mi: number | null | undefined): { fee: number; min: number } {
  const T = x.tramos;
  if (!T?.length) return { fee: x.fee, min: x.min };
  const t = mi == null ? T[0]! : T.find((y) => mi <= y.mi) ?? T[T.length - 1]!;
  return { fee: t.fee, min: t.min };
}
/* Hasta dónde llega. */
export const zonaDe = (zona: number, tramos?: readonly Tramo[] | null): number => (tramos?.length ? tramos[tramos.length - 1]!.mi : zona);
