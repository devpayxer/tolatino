/* 23 dic (Hogar) · Lo que se puede cobrar o retener ANTES de terminar un trabajo de Hogar (deposit_rules, 0536 y 0835). La cuenta, sin servidor: la usan la pantalla (según
   las líneas que la persona va marcando) y el servidor, que decide. Quien no tiene regla que le toque recibe lo mismo de siempre. Todo en centavos.
   · Cada regla se mira por separado: depósito + (si en ese estado la retención cuenta) retenido ≤ su parte del total, solo si el total pasa de su monto.
   · «cero» = un estado sin regla cargada o apagada, o una dirección cuyo estado no se sabe: no se retiene nada nuevo y lo ya cobrado no se toca. */
export type TopeAntes = { over: number; num: number; den: number; cuenta: boolean };
export type EntradaTope = {
  total: number;      // lo aprobado, con impuesto
  deposito: number;   // cobrado − devuelto − lo que va en camino + el depósito retenido sin cobrar
  retenido: number;   // toda retención viva en la tarjeta por este trabajo
  reglas: readonly TopeAntes[] | "cero";
  viejo?: boolean;    // aprobada antes de esta regla: no se devuelve ni se suelta lo anterior
};
export type SalidaTope = {
  tope: number | null;      // el máximo de depósito (null: ninguno toca)
  sobra: number;            // depósito que vuelve a la tarjeta ahora
  soltar: boolean;          // lo ya retenido pasa del máximo: se suelta y se retiene «retener» en su lugar
  retener: number;          // retención nueva
  alTerminar: number;       // lo que se paga al terminar, fuera de lo cobrado y lo retenido
};
const cent = (n: number, que: string) => { if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`topeAntes: ${que} no es un monto en centavos`); return n; };

export function topeAntes(x: EntradaTope): SalidaTope {
  const T = cent(x.total, "total"), D = cent(x.deposito, "deposito"), R = cent(x.retenido, "retenido"), falta = Math.max(0, T - D);
  if (x.reglas === "cero") return { tope: null, sobra: 0, soltar: false, retener: 0, alTerminar: Math.max(0, falta - R) };
  const tocan = x.reglas.filter((r) => T > r.over).map((r) => ({ max: Math.floor((T * r.num) / r.den), cuenta: r.cuenta }));
  const tope = tocan.length ? Math.min(...tocan.map((r) => r.max)) : null;
  const sobra = tope === null || x.viejo ? 0 : Math.max(0, D - tope), queda = D - sobra;
  const cuentan = tocan.filter((r) => r.cuenta).map((r) => Math.max(0, r.max - queda));
  const quiere = Math.max(0, T - queda), cabe = cuentan.length ? Math.min(quiere, ...cuentan) : quiere;
  const soltar = !x.viejo && cuentan.length > 0 && R > cabe;
  const viva = soltar ? 0 : R, retener = Math.max(0, cabe - viva);
  return { tope, sobra, soltar, retener, alTerminar: Math.max(0, quiere - viva - retener) };
}
