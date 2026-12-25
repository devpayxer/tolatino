import { estadoNombre } from "./estados";
/* 23 dic (Hogar) · Lo que se puede cobrar o retener ANTES de terminar un trabajo de Hogar (deposit_rules, 0536 y 0835). La cuenta, sin servidor: la usan la pantalla (según
   las líneas que la persona va marcando) y el servidor, que decide. Quien no tiene regla que le toque recibe lo mismo de siempre. Todo en centavos.
   · Cada regla se mira por separado: depósito + (si en ese estado la retención cuenta) retenido ≤ su parte del total, solo si el total pasa de su monto.
   · «cero» = un estado sin regla cargada o apagada, o una dirección cuyo estado no se sabe: no se retiene nada nuevo y lo ya cobrado no se toca. */
export type TopeAntes = { over: number; num: number; den: number; cuenta: boolean; estado?: string };
export type EntradaTope = {
  total: number;      // lo aprobado, con impuesto
  deposito: number;   // cobrado − devuelto − lo que va en camino + el depósito retenido sin cobrar
  retenido: number;   // toda retención viva en la tarjeta por este trabajo
  enPersona?: number; // lo ya pagado que no es depósito: lo que el negocio anotó recibido en persona y una retención que se cobró antes de tiempo. Cuenta (25 dic) y no se devuelve por el tope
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
  const T = cent(x.total, "total"), D = cent(x.deposito, "deposito"), R = cent(x.retenido, "retenido"), M = cent(x.enPersona ?? 0, "enPersona"), falta = Math.max(0, T - D - M);
  if (x.reglas === "cero") return { tope: null, sobra: 0, soltar: false, retener: 0, alTerminar: Math.max(0, falta - R) };
  const tocan = x.reglas.filter((r) => T > r.over).map((r) => ({ max: Math.floor((T * r.num) / r.den), cuenta: r.cuenta }));
  const tope = tocan.length ? Math.min(...tocan.map((r) => r.max)) : null;
  const sobra = tope === null || x.viejo ? 0 : Math.max(0, D - tope), queda = D - sobra;
  const cuentan = tocan.filter((r) => r.cuenta).map((r) => Math.max(0, r.max - queda - M));
  const quiere = Math.max(0, T - queda - M), cabe = cuentan.length ? Math.min(quiere, ...cuentan) : quiere;
  const soltar = !x.viejo && cuentan.length > 0 && R > cabe;
  const viva = soltar ? 0 : R, retener = Math.max(0, cabe - viva);
  return { tope, sobra, soltar, retener, alTerminar: Math.max(0, quiere - viva - retener) };
}

/* 25 dic · Lo que se aprueba, con el tope: UNA cuenta para la pantalla (según lo que la persona va marcando), el panel y el servidor, que la repite y no aprueba si no es la misma.
   `hoy`: lo que se retendría sin tope (la cuenta de siempre). Sin regla que toque, sale igual. Lo que no cabe se le paga al negocio, en persona, al terminar. */
export type TopeCita = { reglas: readonly TopeAntes[] | "cero"; deposito: number; enPersona: number; retenido: number; viejo: boolean };
/* El banco no acepta un cargo de menos de 50 centavos: si lo que cabe es menos, va con lo de en persona. */
const MIN_TARJETA = 50;
export type AlAprobar = {
  toca: boolean;      // el tope decide aquí
  retener: number;    // retención nueva
  suelta: number;     // lo ya retenido que se suelta (cambia por «retener»)
  vuelve: number;     // depósito que vuelve a la tarjeta
  persona: number;    // lo que se paga en persona al terminar
  regla: TopeAntes | null; // la que manda; null con «toca» = en ese estado no se retiene nada antes de terminar
};
export function alAprobar(x: { total: number; hoy: number; tarjeta: boolean; tope: TopeCita | null }): AlAprobar {
  const igual = { toca: false, retener: x.hoy, suelta: 0, vuelve: 0, persona: 0, regla: null };
  if (!x.tope) return igual;
  const p = x.tope, t = topeAntes({ total: x.total, ...p });
  if (p.reglas !== "cero" && t.tope === null) return igual;
  const suelta = t.soltar ? p.retenido : 0, cabe = x.tarjeta ? Math.min(t.retener, x.hoy + suelta + t.sobra) : 0, retener = cabe < MIN_TARJETA ? 0 : cabe;
  const L = p.reglas === "cero" ? [] : p.reglas.filter((r) => x.total > r.over);
  return { toca: true, retener, suelta, vuelve: t.sobra, persona: Math.max(0, x.total - (p.deposito - t.sobra) - p.enPersona - (p.retenido - suelta) - retener),
    regla: L.reduce<TopeAntes | null>((a, r) => (!a || r.num * a.den < a.num * r.den ? r : a), null) };
}

type Bi = { es: string; en: string };
const parte = (r: TopeAntes): Bi => (r.num === 1 && r.den === 3 ? { es: "un tercio", en: "one third" } : r.num === 1 && r.den === 2 ? { es: "la mitad", en: "half" } : { es: `el ${Math.floor((100 * r.num) / r.den)} %`, en: `${Math.floor((100 * r.num) / r.den)}%` });
/* Por qué no se retiene todo. */
export function porQueTope(r: TopeAntes | null, usd: (n: number) => string): Bi {
  if (!r) return { es: "To'Latino todavía no tiene la regla del estado de este trabajo: antes de terminar no se retiene nada más en la tarjeta.", en: "To'Latino does not have the state rule for this job yet: nothing more is held on the card before it is done." };
  const e = r.estado ? estadoNombre(r.estado) : null, p = parte(r);
  return { es: `${e ? `Regla de ${e.es}` : "Regla del estado"}: en un trabajo de más de ${usd(r.over)}, antes de terminar se paga ${r.cuenta ? "o se retiene " : ""}hasta ${p.es} del total.`,
    en: `${e ? `${e.en} rule` : "State rule"}: on a job over ${usd(r.over)}, up to ${p.en} of the total is paid ${r.cuenta ? "or held " : ""}before it is done.` };
}
/* Lo que pasa al aprobar, con sus cifras. Para el cliente, o para el negocio (`n`: el nombre del cliente). */
export function dichoTope(a: AlAprobar, usd: (n: number) => string, x: { tarjeta: boolean; enPersona: number; n?: string }): Bi {
  const su = x.n, L: (Bi | null)[] = [
    a.retener ? su ? { es: `Se retienen ${usd(a.retener)} en su tarjeta.`, en: `${usd(a.retener)} is held on their card.` } : { es: `Se retienen ${usd(a.retener)} en tu tarjeta.`, en: `${usd(a.retener)} is held on your card.` }
      : x.tarjeta && a.persona && a.regla ? /* sin regla ya lo dice el porqué */ su ? { es: "No se retiene nada más en su tarjeta.", en: "Nothing more is held on their card." } : { es: "No se retiene nada más en tu tarjeta.", en: "Nothing more is held on your card." } : null,
    a.suelta ? { es: `Se sueltan los ${usd(a.suelta)} que ya estaban retenidos.`, en: `The ${usd(a.suelta)} already held is released.` } : null,
    a.vuelve ? su ? { es: `${usd(a.vuelve)} del depósito vuelven a su tarjeta.`, en: `${usd(a.vuelve)} of the deposit goes back to their card.` } : { es: `${usd(a.vuelve)} de tu depósito vuelven a tu tarjeta.`, en: `${usd(a.vuelve)} of your deposit goes back to your card.` } : null,
    x.enPersona ? su ? { es: `Ya te pagó ${usd(x.enPersona)} en persona${a.regla ? ", y cuentan para ese máximo" : ""}.`, en: `They already paid you ${usd(x.enPersona)} in person${a.regla ? ", and it counts toward that maximum" : ""}.` }
      : { es: `El negocio ya recibió ${usd(x.enPersona)} en persona${a.regla ? ", y cuentan para ese máximo" : ""}.`, en: `The business already received ${usd(x.enPersona)} in person${a.regla ? ", and it counts toward that maximum" : ""}.` } : null,
    a.persona ? su ? { es: `${su} te paga ${usd(a.persona)} en persona al terminar.`, en: `${su} pays you ${usd(a.persona)} in person when it is done.` } : { es: `Pagas ${usd(a.persona)} al negocio, en persona, al terminar.`, en: `You pay ${usd(a.persona)} to the business, in person, when it is done.` } : null,
    porQueTope(a.regla, usd),
  ];
  const M = L.filter((l): l is Bi => !!l);
  return { es: M.map((l) => l.es).join(" "), en: M.map((l) => l.en).join(" ") };
}
/* Solo se dice cuando cambia algo: con todo en la tarjeta (o nada que pagar) no hace falta. */
export const seDice = (a: AlAprobar) => a.toca && (a.persona > 0 || a.vuelve > 0 || a.suelta > 0);
