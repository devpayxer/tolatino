// 24 dic · Guardián salidaQueVio (0770; dinero: CE, nace con su «al revés»). En una urgencia (Hogar y Auto), el precio de salida que vio la persona es lo más que puede pagar sin decir que sí otra vez.
//   (1) Cada destino de una urgencia guarda el precio del servidor al salir, y la base no deja moverlo hasta que vuelva a salir.
//   (2) Si subió desde que lo vio, al pedir y al mandar otra vez se para ANTES de escribir nada; lo que manda la pantalla solo sirve para eso.
//   (3) Al aceptar, la visita nace con el menor entre el que vio y el de hoy, leído del destino después de ganar.
//   (4) Si sale sola, solo a quien hoy no pide más de lo que ya vio.
//   (5) El panel enseña ese mismo precio; /pre, el que vio al pedir mientras se busca y el de la visita cuando la toman.
//   (6) 25 dic (AUT-75) · Un servicio de grúa sin marcar no se adivina con el más barato: el de un sugerido no sale; el del negocio, solo si es el único. La ficha pública sigue la misma regla.
// Al revés: pruebas/alreves/alrevesSalidaQueVio.cjs. De verdad: pruebas/e2e/urgencia-precio.cjs y urgencia-precio-ui.cjs.
export const NOMBRE = "salidaQueVio";
const L = "apps/web/lib/", RO = `${L}urgencia-ronda.ts`, S = `${L}solicitudes.ts`, M = "packages/db/migrations/0770_salida_que_vio.sql", A = "apps/web/app/(app)/emergencia/";
export function salidaQueVio({ existsSync, falla, sinComent, readFileSync }) {
  const G = NOMBRE, F = [RO, S, M, `${A}acciones.ts`, `${A}Emergencia.tsx`, `${A}EmergenciaAuto.tsx`], faltan = F.filter((f) => !existsSync(f));
  if (faltan.length) { for (const f of faltan) falla(G, f, 0, "no existe: la salida de una urgencia no tendría tope"); return; }
  const m = readFileSync(M, "utf8"), ro = sinComent(RO), s = sinComent(S);
  const fn = (t, n) => new RegExp(`(?:export )?async function ${n}\\([\\s\\S]*?\\n\\}`).exec(t)?.[0] ?? "";
  const si = (c, f, msg) => { if (!c) falla(G, f, 0, msg); };
  const orden = (t, ...xs) => { let i = 0; for (const x of xs) { const j = t.indexOf(x, i); if (j < 0) return false; i = j + x.length; } return true; };
  // (1)
  si(m.includes("new.precio_visto_cents is distinct from old.precio_visto_cents and not (old.status in ('expired', 'lost') and new.status = 'sent')") && m.includes("before update of precio_visto_cents on request_targets for each row execute function request_targets_precio_visto()"), M, "la base deja mover el precio que vio la persona sin que la solicitud vuelva a salir");
  const po = /export async function ponerRonda\([\s\S]*?\n\}/.exec(ro)?.[0] ?? "", pe = fn(s, "pedirEm");
  si(po.includes("precio_visto_cents = $4::int where") && po.includes("[reqId, x.id, x.item, x.salida]") && po.includes("sort, precio_visto_cents) select") && po.includes("k++, x.salida]"), RO, "ponerRonda guarda el precio del servidor en cada destino, nuevo o que vuelve");
  si((pe.match(/insert into request_targets \(/g) ?? []).length === 2 && (pe.match(/sort, precio_visto_cents\) values \(\$1::bigint, \$2, \$3::bigint, \$4, \$5::int\)`, \[id, x\.id, x\.item, k\+\+, x\.salida\]/g) ?? []).length === 2, S, "pedirEm guarda en cada destino el precio del servidor (x.salida), en Hogar y en Auto");
  // (2)
  si(pe.includes("const visto = vistoEm(f.visto);") && (pe.match(/const sube = visto && subioEm\(L, visto\.hi\);\s*if \(sube\) return subio\(sube\);/g) ?? []).length === 2 && pe.lastIndexOf("return subio(sube)") < pe.lastIndexOf("insert into service_requests") && pe.indexOf("return subio(sube)") < pe.indexOf("insert into service_requests")
    && (pe.match(/\bvisto\b/g) ?? []).length === 6, S, "pedirEm: si la salida subió desde que la vio, se para antes de crear nada, y `visto` no se usa para nada más");
  const sc = fn(s, "solicitudCliente");
  si(orden(sc, "const T = [await techoEm(c, s.id), vistoEm(visto)?.hi ?? null]", "if (sube) return subio(sube);", 'await plazoEm(c, s.id, "sent");', "await ponerRonda(c, s.id, L)"), S, "solicitudCliente: mandar otra vez una urgencia que subió pide el sí antes de mandarla");
  si(ro.includes("return techo != null && hi <= techo ? null : { n: P.length, lo: Math.min(...P), hi, antes: techo };") && ro.includes("hi = Math.max(...P)"), RO, "subioEm mira el más caro de los que la recibirían");
  // (3)
  const ac = fn(s, "aceptarEm");
  si(ro.includes("export const SALIDA_EM = `coalesce(least(t.precio_visto_cents, nullif(i.price_cents, 0)), 0)`;"), RO, "SALIDA_EM: el menor entre el precio que vio y el de hoy");
  si(orden(ac, "const gana = ", "i.name, ${SALIDA_EM} as cents,", "from request_targets t join items i on i.id = t.item_id", "where t.id = $1::bigint`, [t.tid,", "insert into operations (", "it.cents, entorno") && !/price_cents/.test(ac), S, "aceptarEm: la visita nace con SALIDA_EM, leído del destino después de ganar");
  // (4)
  const ce = fn(s, "candEm"), va = fn(s, "volverASalir");
  si(ce.includes("($7::int is null or i.price_cents <= $7::int)") && ce.includes("($6::int is null or i.price_cents <= $6::int)") && (ce.match(/de\?\.techo \?\? null\]/g) ?? []).length === 2, S, "candEm: el techo se mira en la consulta, en Hogar y en Auto");
  si(orden(va, "await techoEm(c, reqId)", "await ponerRonda(c, reqId, await candEm(c, userId, s.ek, punto, { ...de, techo }))"), S, "volverASalir: sale sola a quien hoy pide más de lo que la persona vio");
  // (6)
  const gm = /const GRUA_SIN_MARCAR = `[\s\S]*?`;/.exec(s)?.[0] ?? "", gv = /export const gruaSinMarcarVale = [\s\S]*?;\n/.exec(s)?.[0] ?? "";
  si(ce.includes("then i.svc_attrs->'sym' ? $3 else ${TIENE_SUB_A_LA_VISTA(\"b\", \"$4\")} and ${GRUA_SIN_MARCAR} end") && ce.includes("ek, SOLO_DE(ek), punto.ciudad") && gm.includes("`i.template_id is null and item_subcategoria(i.id) = any($4::text[]) and not exists (select 1 from items g")
    && gm.includes("item_subcategoria(g.id) = item_subcategoria(i.id)") && s.includes("filter((t) => t[2].includes(x)).length === 1);"), S, "candEm: un servicio de grúa sin marcar se manda por ser el más barato");
  si(gv.includes("!s.tpl && !!s.sub && ") && gv.includes("SOLO_DE(ek).includes(s.sub!)") && gv.includes("vivas.filter((g) => g.sub === s.sub") && gv.includes(".length <= 1;"), S, "gruaSinMarcarVale: la misma regla que candEm");
  for (const f of ["oficios-publico.ts", "oficios.ts", "onb/alta-auto.ts"]) si(sinComent(`${L}${f}`).replace(/^import .*$/gm, "").includes("gruaSinMarcarVale("), `${L}${f}`, "dice que recibe urgencias un servicio de grúa que no saldría");
  // (5)
  const ep = fn(s, "emergenciasPanel"), vi = fn(s, "solicitudVista");
  si(/\{emer,salida\}[^`\n]*\$\{SALIDA_EM\}\) as salida/.test(ep) && !/i\.price_cents as salida/.test(ep), S, "emergenciasPanel: el negocio ve, antes de aceptar, el precio con el que se crea la visita");
  si(/\$3::boolean and t\.status in \('sent', 'taken'\) then [^\n]*\{emer,salida\}[^\n]*::int, t\.precio_visto_cents, i\.price_cents\) else i\.price_cents end as precio/.test(vi), S, "solicitudVista: /pre enseña el precio de la visita o, mientras se busca, el que vio al pedir");
  si(sinComent(`${A}acciones.ts`).includes("visto: vistoEm(x.visto)"), `${A}acciones.ts`, "la acción deja caer lo que vio la persona");
  for (const f of ["Emergencia", "EmergenciaAuto"]) si(sinComent(`${A}${f}.tsx`).includes("visto: si ?? (o?.n ? { lo: o.lo, hi: o.hi } : null)") && sinComent(`${A}${f}.tsx`).includes("rangoSalida(o)"), `${A}${f}.tsx`, "la pantalla manda el rango que enseñó, exacto");
}
