// 23 dic (Hogar H-1b, docs/diseno/plan/plazo-del-negocio.md) · Guardián plazoDelNegocioCuentaAbierto. El fallo real: el plazo que tiene un negocio para contestar se contaba por reloj y una
// cita pedida de noche vencía antes de abrir.
//   (1) todo lo que escribe respond_by pasa por la cuenta de la base (plazo_negocio, plazo_cita o plazo_ayuda) y no suma horas por su lado; lo demás está en POR_RELOJ, función por función, con
//       cuántas veces y por qué. Quien arregla una la quita de la lista: si ya no hace falta, también falla (la lista solo se achica);
//   (2) lo mismo en las migraciones, y las cuentas de una cita y de la Ayuda salen de plazo_negocio;  (3) el plazo de la Ayuda se lee de lib/plazo-negocio.ts;
//   (4) las pantallas de una cita dicen la hora límite que calculó la base (PlazoAntes, plazoFrase), nunca un número de horas como plazo.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesPlazoDelNegocio.cjs. Lo que pasa de verdad: pruebas/e2e/plazo-negocio.cjs, plazo-citas.cjs, plazo-ayuda.cjs y plazo-citas-ui.cjs.
const G = "plazoDelNegocioCuentaAbierto";
export const NOMBRE = G;
const L = "apps/web/lib/", N = "apps/web/app/(app)/n/[id]/", C = "apps/web/app/(app)/cita/[num]/", P = `${L}plazo-negocio.ts`;
const URGE = "urgencia: va a quien marca 24 horas y no puede esperar a mañana", CLIENTE = "lo contesta el cliente: su plazo no depende del horario del negocio", SEGUNDA = "segunda subida del plan", PRODUCTOS = "Mercado: lo arregla Productos";
// archivo › función: [cuántas veces escribe un plazo por reloj, por qué]
const POR_RELOJ = {
  // No cambian: urgencias, lo que contesta el cliente y lo que no espera respuesta.
  "solicitudes.ts › pedirEm": [2, URGE],
  "solicitudes.ts › plazoEm": [1, URGE],                        // la que sale otra vez (24 dic: antes contaba en solicitudCliente)
  "citas-salidas.ts › abrirPropuesta": [1, CLIENTE],            // otra hora que propone el negocio
  "citas-flujo.ts › citaPaso": [1, CLIENTE],                    // qué hacer si no aceptan su seguro
  "apartados.ts › apartadoNegocio": [3, CLIENTE],               // otra talla u otro cambio de su apartado
  "envios.ts › mandarPrecio": [1, CLIENTE],                     // el precio de un envío
  "evento-privado.ts › proponerEvp": [1, CLIENTE],              // la propuesta y su fecha de validez
  "fiestas-reservas.ts › responderFecha": [2, CLIENTE],
  "inscripciones.ts › responderInsc": [4, CLIENTE],
  "noche-reservas.ts › responderMesa": [2, CLIENTE],
  "viajes.ts › responderViaje": [2, CLIENTE],
  "viajes-cambios.ts › proponerCambio": [1, CLIENTE],           // el negocio pide otra hora o baja el precio de lo confirmado
  "visitas-inm.ts › abrirOtraHora": [2, CLIENTE],                // otra hora que propone el negocio: en la solicitud (responderVisita) y en la confirmada (proponerVisita)
  "visitas-inm.ts › seguirVisitas": [1, CLIENTE],               // tras una pausa del equipo, la otra hora que propuso el negocio; lo que contesta el negocio va por plazo_negocio
  "catering-panel.ts › proponerCatering": [1, CLIENTE],         // C-8a: hasta cuándo vale la propuesta
  "mayoreo.ts › proponerMenos": [1, CLIENTE],                  // hay menos cajas: el cliente dice si las quiere
  "mercado.ts › noHay": [1, CLIENTE],                           // el sustituto de un producto
  "apartados.ts › apartarPieza": [1, "apartado para recoger: la primera hora que se ofrece es una después de abrir"],
  "alergia-pedido.ts › proponerAjuste": [1, CLIENTE],           // C-6: el cambio que propone la cocina por una alergia
  "mayoreo.ts › proponerMenos": [1, CLIENTE],                   // P-3: «tengo menos cajas»
  "reservas.ts › rsvProponer": [1, CLIENTE],                    // C-11a: otra hora para una mesa ya confirmada; la mesa sigue en pie
  "ayuda.ts › reponerEn": [1, "la reposición nace confirmada: su plazo es nulo"],
  // Por arreglar: cada una sale de aquí cuando pasa a plazo_negocio.
  "noche-reservas.ts › reservarNoche": [1, SEGUNDA],
  "fiestas-reservas.ts › pedirFecha": [1, SEGUNDA],
  "inscripciones.ts › inscribirme": [1, SEGUNDA],
  "apartados.ts › apartar": [3, `${SEGUNDA} (dos: con envío y plan de pagos; la tercera es para recoger y se queda)`],
  "viajes.ts › reservarViaje": [1, SEGUNDA],
  "solicitudes.ts › pedirPre": [1, SEGUNDA],
  "solicitudes.ts › pedirPqHogar": [1, SEGUNDA],
  "solicitudes.ts › pedirPqAuto": [1, SEGUNDA],
  "solicitudes.ts › pedirPzTx": [1, SEGUNDA],
  "solicitudes.ts › solicitudCliente": [1, `${SEGUNDA} (enviarla otra vez)`],
};
// Reciben el plazo ya calculado: en la misma función se ve de dónde sale.
const RECIBE = { "apartados-encargo.ts › encargar": /const res = await reservarEncargo\(c,[\s\S]*const plan = res\.plan,(?![\s\S]*respondBy\s*[:=])/, "visitas-inm.ts › pedirVisita": /const p = await plazo\(c, x\.id, ini\);/,
  "visitas-inm.ts › cambiarHoraVisita": /const p = await plazo\(c, o\.biz, ini\);/ };
const CUENTA = /\bplazo_(?:negocio|cita|ayuda)\(|\$\{PLAZO_(?:CITA|CAMBIO|HORAS)\(/, SUMA = /\bnow\(\)(?:::\w+)?\s*\+/;
const ESCRIBE = /insert\s+into\s+[a-z_]+\s*\([^)]*\brespond_by\b[^)]*\)|\brespond_by\s*=(?!\s*null\b)/gi;
// Las pantallas de una cita. En la Ayuda y la reseña el número viene de la base: ahí solo se niega el escrito a mano. «~15 min» es lo que suele tardar, no un plazo.
const CITA = [`${C}Estado.tsx`, `${N}cita/Booking.tsx`, `${N}consulta/Consulta.tsx`, `${N}tramite/Tramite.tsx`, `${N}visita/Visita.tsx`, `${N}Servicios.tsx`, `${N}Oficios.tsx`, `${N}Salud.tsx`, `${N}Pro.tsx`, `${N}FichaNueva.tsx`, `${L}plazo-txt.ts`], AYUDA = [`${C}ayuda/AyudaCita.tsx`, `${N}resena/Escribir.tsx`];
const num = (n) => `(?:${n})\\s*(?:h|hs|horas?|hours?|min|minutos?|minutes?)\\b`;
const fijo = (n) => new RegExp(`\\b(?:contest|respond|confirm|repl(?:y|ies)|answer)\\w*[^"\`.~\\n]{0,30}?\\b(?:en|in|within|en menos de|unos|about)\\s+${num(n)}|\\b(?:tienen?|has|have)\\s+${num(n)}\\s+(?:para|to)\\s+(?:contest|respond|confirm|repl|answer)`, "gi");

export function plazoDelNegocioCuentaAbierto({ existsSync, falla, sinComent, archivos, readFileSync, ultimaFn }) {
  const usa = new Map(), linea = (t, i) => t.slice(0, i).split("\n").length;
  // (1)
  for (const f of archivos.filter((x) => /^(apps|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && existsSync(x))) {
    const t = sinComent(f);
    if (!t.includes("respond_by")) continue;
    for (const m of t.matchAll(ESCRIBE)) {
      const a = t.lastIndexOf("`", m.index), z = t.indexOf("`", m.index), sql = t.slice(a + 1, z < 0 ? undefined : z);
      if (/^\s*respond_by\b/.test(t.slice(m.index + m[0].length)) || (CUENTA.test(sql) && !SUMA.test(sql))) continue;
      const nombre = [...t.slice(0, m.index).matchAll(/^(?:export )?(?:async )?(?:function (\w+)|const (\w+) =)/gm)].at(-1), i = nombre?.index ?? 0, k = `${f.startsWith(L) ? f.slice(L.length) : f} › ${nombre?.[1] ?? nombre?.[2] ?? "(archivo)"}`;
      if (RECIBE[k]?.test(t.slice(i, m.index))) continue;
      usa.set(k, [...(usa.get(k) ?? []), [f, linea(t, m.index)]]);
    }
  }
  for (const [k, v] of usa) if (v.length > (POR_RELOJ[k]?.[0] ?? 0)) falla(G, v.at(-1)[0], v.at(-1)[1], `${k}: el plazo que contesta un negocio cuenta con el local abierto: sale de plazo_negocio (lib/plazo-negocio.ts), no de sumar horas`);
  for (const [k, [n]] of Object.entries(POR_RELOJ)) if ((usa.get(k)?.length ?? 0) < n) falla(G, "guardianes/fragmentos/plazo-del-negocio.mjs", 0, `${k}: ya no escribe ${n} plazo(s) por reloj; ajusta o quita su línea de POR_RELOJ`);
  // Las dos puertas de lib/plazo-negocio.ts y la visita de inmuebles.
  for (const f of [P, `${L}visitas-inm.ts`, ...CITA, ...AYUDA]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del plazo del negocio");
  const p = sinComent(P), u = (t) => t.replace(/\s+/g, " ");
  if (!/PLAZO_CITA = [^\n]*\n?[^\n]*from plazo_cita\(/.test(p) || !/PLAZO_CAMBIO = [^\n]*from plazo_cita\(/.test(p) || !/from plazo_negocio\(\$1, now\(\), cfg_int\('vis_responder_h'\) \* 60, \$2::timestamptz - interval '1 hour'\)/.test(p)
    || !/const plazo = async \([^)]*\) => plazoVisita\(c, negocio, ini\);/.test(u(sinComent(`${L}visitas-inm.ts`)))) falla(G, P, 0, "PLAZO_CITA, PLAZO_CAMBIO y plazoVisita piden el plazo a la cuenta de la base");
  // Un encargo: PLAZO_HORAS. Lo que recibe un encargo sale de encargos.ts › plazos, y sus fechas posibles usan la misma cuenta.
  const E = `${L}encargos.ts`, e = existsSync(E) ? sinComent(E) : "", de = (n) => { const i = e.indexOf(`function ${n}(`); return i < 0 ? "" : e.slice(i, e.indexOf("\n}", i)); };
  if (!/PLAZO_HORAS = [^\n]*\n?[^\n]*from plazo_negocio\([^\n]*least\(\$\{tope\}, cita_tope_envio\(now\(\)\)\)/.test(p)) falla(G, P, 0, "PLAZO_HORAS pide el plazo a la cuenta de la base y no pasa de lo que aguanta lo retenido");
  if (!/\$\{PLAZO_HORAS\([^\n]*"p\.prep"\)\} as resp/.test(de("plazos")) || !/\$\{PLAZO_HORAS\(/.test(de("dias"))) falla(G, E, 0, "un encargo: hasta cuándo contesta el negocio y las fechas que se ofrecen salen de PLAZO_HORAS");
  const AE = `${L}apartados-encargo.ts`, ae = existsSync(AE) ? sinComent(AE) : "";
  if (!/scheduled_at, ready_at, respond_by,[^`]*\$5::timestamptz, \$5::timestamptz, \$6::timestamptz,[^`]*`,\s*\[numero, T\.ciudad, f\.negocio, userId, plan\.para, plan\.respondBy,/.test(ae) || !/await plazos\(c, \{ negocio: x\.negocio,/.test(de("reservarEncargo"))) falla(G, AE, 0, "encargar guarda como respond_by el del plan que calculó la base (encargos.ts › reservarEncargo → plazos)");
  // Un pedido de Comida: PEDIDO_MIN es el único número, el tope no pasa de la hora prometida y, al vencer, la persona siempre recibe su aviso.
  const PE = `${L}pedir.ts`, pe = existsSync(PE) ? sinComent(PE) : "", PS = `${L}pedidos.ts`, ps = existsSync(PS) ? sinComent(PS) : "", AC = `${N}acciones-pedido.ts`, ac = existsSync(AC) ? sinComent(AC) : "";
  if (!/export const PEDIDO_MIN = \d+;/.test(p) || !/plazo_negocio\(\$3, now\(\), \$\{PEDIDO_MIN\},/.test(pe) || !/plazo_negocio\(\$1, now\(\), \$\{PEDIDO_MIN\},/.test(p) || !/est\.now\) \+ PEDIDO_MIN \+ 1;/.test(pe) || !/"biz_req", \{[^\n]*min: PEDIDO_MIN, \.\.\.\(await venceDeAviso\(r\.numero\)\)/.test(ac) || /plazo_negocio\([^)]*now\(\), \d/.test(pe)) falla(G, PE, 0, "los minutos para contestar un pedido salen de PEDIDO_MIN (lib/plazo-negocio.ts), sin escribir el número aparte");
  if (!/if \(x\.programado == null\) return Math\.max\(minimo, est\.now \+ est\.readyMin \+ x\.extra\);\s+return Math\.min\(x\.programado, Math\.max\(minimo, x\.programado - /.test(pe)) falla(G, PE, 0, "topeResponder: el plazo de un pedido programado nunca pasa de la hora prometida");
  if (!/for \(const \{ id, num, enc, aj \} of vencidos\) try \{\s+if \(enc\) \{ await \(aj \? [^\n]*devolverEncargo\(id, null\) : [^\n]*avisarEncargoVencido\(id\)\); continue; \}\s+const L = await saldar\(llaveSalida\(num\)\);\s+if \(!aj\) await \(await import\("\.\/avisos"\)\)\.avisarPedido\(num, "ord_exp"\);/.test(ps)) falla(G, PS, 0, "al vencer un pedido, la persona siempre recibe su aviso (ord_exp o el del encargo), también en efectivo");
  // (2)
  for (const f of archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && existsSync(x))) {
    const q = readFileSync(f, "utf8").replace(/--[^\n]*/g, "");
    if (!/respond_by/.test(q)) continue;
    const mal = [...q.matchAll(ESCRIBE)].find((m) => SUMA.test(q.slice(m.index, q.indexOf(";", m.index)))) ?? /\brespond_by\s+timestamptz[^,;)]*\bdefault\s+\(?now\(\)/i.exec(q);
    if (mal || (f >= "packages/db/migrations/0596" && [...q.matchAll(ESCRIBE)].length && !/\bplazo_(?:negocio|cita|ayuda)\(/.test(q))) falla(G, f, linea(q, mal?.index ?? 0), "una migración no pone el plazo del negocio por reloj: usa plazo_negocio, plazo_cita o plazo_ayuda");
  }
  for (const x of ["plazo_cita", "plazo_ayuda"]) if (!/\bplazo_negocio\(/.test(ultimaFn(x))) falla(G, "packages/db/migrations", 0, `${x} sale de plazo_negocio: ninguna otra función suma las horas del local`);
  // (3)
  for (const f of archivos.filter((x) => /^(apps|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && x !== P && existsSync(x)))
    if (/\b(?:widened_at|created_at)\b[^`;]{0,60}\+[^`;]{0,60}ayuda_negocio_h/.test(sinComent(f))) falla(G, f, 0, "el plazo de la Ayuda se lee con AYUDA_VENCE o AYUDA_VENCIDA (lib/plazo-negocio.ts), no se vuelve a sumar");
  // (4)
  for (const f of CITA) for (const m of sinComent(f).matchAll(fijo("(?:\\d+|\\$\\{[^}]*\\})"))) falla(G, f, linea(sinComent(f), m.index), `«${m[0].slice(0, 60)}»: una cita dice hasta cuándo contesta el negocio, con su día (plazoFrase), no un número de horas`);
  for (const f of AYUDA) for (const m of sinComent(f).matchAll(fijo("\\d+"))) falla(G, f, linea(sinComent(f), m.index), `«${m[0].slice(0, 60)}»: las horas de la Ayuda salen de la base, no van escritas`);
  for (const f of CITA.slice(1, 5)) if (!/<PlazoAntes negocio=/.test(sinComent(f))) falla(G, f, 0, "antes de enviar se dice hasta cuándo contesta el negocio (PlazoAntes)");
  if (!/c\.plazo \? `\$\{plazoFrase\(c\.plazo, who1, !!es\)\}/.test(sinComent(CITA[0]))) falla(G, CITA[0], 0, "la cita enviada dice la hora límite guardada (plazoFrase)");
}
