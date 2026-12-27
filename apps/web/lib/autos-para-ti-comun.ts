/* 24 dic (Va-1h; D2 y D3) · El estimado «para tu estado y con tu carro a cambio»: la cuenta pura. No toca el total en la puerta del anuncio, que es uno solo. */
export type ReglaImpuestoCarro = { mode: "cap" | "none"; num: number | null; alt: number | null };
export type ParaTi = {
  casa: boolean; precio: number; cambio: number; tasaBp: number; impuesto: number; /** null = no se sabe si el cambio baja el impuesto: la cuenta no lo baja. */ baja: boolean | null;
  cargo: number; /** null = aparte. */ placas: number | null; total: number; fuente: string | null; fecha: string | null;
};
export const pctFino = (bp: number, es: boolean) => `${(bp / 100).toFixed(3).replace(/\.?0+$/, "")}${es ? " %" : "%"}`;
/* `propia`: la tasa que ya usa el anuncio (la de la ciudad del dealer), solo si se registra en su mismo estado. Sin tasa no hay cuenta. */
export function cuentaParaTi(c: { precio: number; cargo: number; placas: number | null }, casa: boolean, propia: number | null, r: ReglaImpuestoCarro | null, cambio: number): Omit<ParaTi, "fuente" | "fecha"> | null {
  const tasaBp = casa ? propia : !r ? null : r.mode === "none" ? 0 : r.num == null ? null : r.num / 10; // la regla va en milésimas (6.625 %)
  if (tasaBp == null || !Number.isInteger(cambio) || cambio < 0 || cambio > c.precio) return null;
  const baja = tasaBp === 0 ? false : !r || r.mode === "none" ? null : r.alt === 1;
  const impuesto = Math.round(((c.precio - (baja ? cambio : 0)) * tasaBp) / 10000), placas = casa ? c.placas : null;
  return { casa, precio: c.precio, cambio, tasaBp, impuesto, baja, cargo: c.cargo, placas, total: c.precio + impuesto + c.cargo + (placas ?? 0) - cambio };
}
