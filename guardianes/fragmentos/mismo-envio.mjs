// 24 dic (S-119; dinero: CE, nace con su «al revés») · Guardián mismoEnvio. El mismo envío dos veces a la vez es una sola cosa, y su depósito no se toca. Reglas:
//   (1) quien crea una operación con la clave del envío toma un candado ANTES de mirar si ese envío ya entró (dentro de la misma transacción): el segundo espera y contesta lo del primero;
//   (2) un archivo que crea operaciones con clave y no mira si ya entró está contado aquí, con su porqué;
//   (3) soltarSuelta no suelta la retención que ya es de una operación guardada cuando la llama una petición que se deshizo; si no lo pudo mirar, tampoco la suelta.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesMismoEnvio.cjs. De verdad: pruebas/e2e/mismo-envio.cjs.
const G = "mismoEnvio", L = "apps/web/lib";
export const NOMBRE = G;
// Los que no miran la clave, y qué los guarda de la segunda vez.
const SIN_MIRAR = {
  "ayuda.ts": "la solicitud de ayuda se bloquea y pasa de estado una vez",
  "boletos.ts": "el apartado de los boletos se bloquea y se convierte una vez",
  "fogon.ts": "F-2: el carrito de una venta con fecha se bloquea y se convierte en pedido una vez (fogon_vender)",
  "medida.ts": "C-7c · el pedido de precio se bloquea y pasa a pagado una vez (medida_pagar); el segundo recibe ese pedido",
  "semana-cobro.ts": "C-10 · la semana de cada quien se bloquea y pasa a cobrada una vez (semana_cobrada, operation_id único); el segundo recibe esa",
  "mesa-qr-cobro.ts": "C-11b · el pago de la mesa se bloquea y pasa a pagado una vez (mesa_pagos, operation_id único); el segundo recibe ese número",
  "boletos-despues.ts": "una cortesía la da el equipo del evento, sin dinero y con su tope bajo candado; no trae clave de envío",
  "solicitudes.ts": "la respuesta aceptada se bloquea y se usa una vez",
};
// Mira la clave antes y otra vez después del candado de su solicitud (piezaVigente): el segundo recibe el apartado del primero.
const DOS_VECES = { "apartados.ts": "const ya2 = (await c.query<{ number: string }>(`select number from operations where user_id = $1 and client_key = $2::uuid`" };

export function mismoEnvio({ readdirSync, falla, sinComent }) {
  const no = (f, t) => falla(G, `${L}/${f}`, 0, t), vistos = new Set();
  for (const f of readdirSync(L).filter((x) => x.endsWith(".ts"))) {
    const t = sinComent(`${L}/${f}`);
    if (!/insert into operations \([^)]*\bclient_key\b/.test(t)) continue;
    const N = [...t.matchAll(/^const (\w+) = `select [^`]*\bclient_key = \$/gm)].map((m) => m[1]); // la consulta con nombre propio (reservas › DEL_INTENTO)
    const M = [...t.matchAll(/\bcx?\.query(?:<[^`]*?>)?\((?:`select [^`]*\bclient_key = \$|(\w+), \[)/g)].filter((m) => !m[1] || N.includes(m[1]));
    if (!M.length) { vistos.add(f); if (!SIN_MIRAR[f]) no(f, "crea una operación con la clave del envío y no mira si ese envío ya entró"); continue; }
    for (const m of M) {
      const antes = t.slice(0, m.index), i = Math.max(antes.lastIndexOf('query("begin")'), antes.lastIndexOf("tx(async (c"), antes.lastIndexOf("txConRetencion(async (c"));
      if (i >= 0 && antes.slice(i).includes("select pg_advisory_xact_lock(")) continue;
      if (DOS_VECES[f] && t.includes(DOS_VECES[f])) continue;
      no(f, "mira si el envío ya entró sin tomar antes un candado: dos a la vez pasan los dos");
    }
  }
  for (const f of Object.keys(SIN_MIRAR)) if (!vistos.has(f)) no(f, "una excepción que ya no hace falta");
  const C = sinComent(`${L}/cobros.ts`), i = C.indexOf("export async function soltarSuelta("), s = C.slice(i, C.indexOf("const sujeto = `suelta:${pi}`", i));
  if (i < 0 || !s.includes('if (x.luego === undefined && !x.pago && !x.llave) {') || !s.includes('if (await yaEsDeUnaOperacion(pi)) return { e: "retenida", alertada: false };')) no("cobros.ts", "suelta la retención de una operación ya guardada");
  if (!/catch \(e\) \{ console\.error\([^\n]*\); return noSeSabe\(pi, x\); \}/.test(s) || s.indexOf("return noSeSabe(pi, x); }") > s.indexOf("pasarela.liberar(") || !s.includes('if (libro === "guardada") return { e: "retenida", alertada: false };')) no("cobros.ts", "suelta una retención sin haber podido mirar de quién es");
  if (!C.includes("select 1 from payments p where p.stripe_payment_intent = $1 and p.operation_id is not null and p.status in ('held', 'captured', 'partially_refunded')")) no("cobros.ts", "no mira en el libro si la retención ya es de una operación");
  if (!/function yaEsDeUnaOperacion[\s\S]{0,420}and not exists \(select 1 from refunds d where d\.payment_id = p\.id and \$\{SU_LLAVE\}\) limit 1/.test(C)) no("cobros.ts", "llama «retenido» al depósito cobrado de más que ya se está devolviendo");
}
