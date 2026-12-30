// 23 dic · Seguridad · S-50 · Guardián cancelarPideCobros: toda acción del panel que acabe devolviendo dinero ya cobrado mira el permiso «Cobros».
//   (1) sigue las llamadas de verdad (importaciones estáticas y dinámicas) desde cada acción de app/panel/acciones*.ts hasta las funciones que devuelven; la que llega
//       y no mira "pay" falla, salvo la lista de abajo, cada una con su porqué; una excepción que ya no llega a una devolución también falla (no se guardan de más);
//   (2) los cinco motores que cancelan (y el envío con llave) llaman a faltaCobros con la fila leída y ANTES de escribir, y la acción le pasa el permiso de verdad;
//   (3) la regla: confirmada con el cobro en camino, o cobrada y sin devolver entera; y las citas, la suya;
//   (5) evento privado toma el candado en su propia sentencia antes de leer el cobro (un cobro que entra a la vez se devuelve también);
//   (4) una inscripción o un grupo no se marca «empezó» ni «terminó» antes de su fecha.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesCancelarPideCobros.cjs. Lo que pasa de verdad: pruebas/e2e/cancelar-pide-cobros.cjs y sqlsq2-insc.cjs.
import { posix as path } from "node:path";
const G = "cancelarPideCobros";
export const NOMBRE = G;
const W = "apps/web/", DC = W + "lib/devolucion-cancelar.ts", I = W + "lib/inscripciones.ts", P = "pruebas/e2e/cancelar-pide-cobros.cjs";
const DEVUELVEN = new Set(["devolverAlCancelar", "devolverOperacion", "devolverPago", "anotarDevolucionPago", "anotarDevolucionOperacion", "ejecutarDevolucionTramo", "devolucionDelNegocio", "anotarDevolucion", "anotarDevolucionTotal", "devolverComision", "pedirDevolucionBoleto"]);
// Los barridos cumplen reglas con plazo: no los decide quien abre la pantalla.
const BARRIDO = /#(barrer|vencer)[A-Z]\w*$/;
// Lo que una renta cobró cuando ya no se debía vuelve entero y por regla (S-82): cuándo lo dice la base y el monto es el cobro; quien toca no elige nada (se comprueba abajo).
const REGLA = /lib\/cobros\.ts#anotarRentaDeMas$/;
const RETENIDO = "solo contesta una solicitud con el cobro retenido: se suelta, no se cobra; si la tarjeta ya se había cobrado tarde, vuelve por la regla de todos (cobradaConSuRegla)";
const PASOS = "los pasos del pedido (aceptar, listo, en camino, entregado) y rechazar uno sin contestar: si la persona lo canceló entre medias o la tarjeta falló, vuelve por regla; quien toca no elige devolver ni el monto";
const COMPA = "El Compa del panel solo prepara la acción; la que cancela es la de la persona con SU reserva (citaCliente), nunca la del negocio";
const PORQUE = {
  "acciones-alcohol#alcVolvio": "el alcohol que vuelve a la tienda: la ley y la política fijan qué se devuelve; el empleado solo dice que volvió y no elige el monto",
  "acciones-citas#citaResponder": "el sobrante del depósito y la rebaja ya acordada vuelven solos al cerrar; quien cierra no elige el monto",
  "acciones-cierre#cierreAtender": "«La atiendo igual» solo confirma, con la función de su motor: si la tarjeta falló o la persona lo canceló entre medias, vuelve por regla; quien toca no elige devolver ni el monto",
  "acciones-compa#compaPanelPreguntar": COMPA, "acciones-compa#compaPanelPersona": COMPA, "acciones-compa#compaPanelIr": COMPA,
  "acciones-drive#driveCancelar": "más estricta: solo el dueño o quien tiene todo el panel (se comprueba abajo)",
  "acciones-fiesta#fiestaResponder": RETENIDO, "acciones-insc#inscResponder": RETENIDO, "acciones-noche#nocheResponder": RETENIDO, "acciones-viajes#viajeResponder": RETENIDO,
  "acciones-equipo#equipoSoltar": "resolverLoSuyo pide «Cobros» si alguna cita tiene dinero (se comprueba abajo)", "acciones-equipo#equipoQuitar": "resolverLoSuyo pide «Cobros» si alguna cita tiene dinero (se comprueba abajo)",
  "acciones-mias#miCitaMarcar": "sus seis pasos (llegó, en camino, ya llegué, empezar, listo, no había nadie) no aceptan, no rechazan y no cancelan: ninguno devuelve ni deja elegir un monto (lo guarda misCitasSoloLoMio)",
  "acciones-fiesta#fiestaNoEstaba": "decir que el cliente no estaba abre un caso que decide el equipo de To'Latino; quien toca no devuelve nada ni elige el monto",
  "acciones-mercado#mercPaso": PASOS, "acciones-mayoreo#mayoreoPaso": PASOS, "acciones-pedidos#pedidoPaso": PASOS,
  "acciones-camion#camionMarcar": "«Estoy aquí», «Voy tarde», «Me voy» y dejar de repetir: ninguno cancela. Al terminar corre lo que ya tocaba por regla (lo que el barrido haría en un minuto); quien toca no elige devolver ni el monto",
  "acciones-camion#camionMover": "cambiar de lugar pregunta a cada persona; vuelve por regla a quien no contesta a tiempo. Quien toca no elige devolver ni el monto",
  "acciones-pedidos#pedidoAjuste": "solo propone un cambio por alergia: su aviso (ord_cambio) nunca es el de un encargo, que es el único que devuelve (se comprueba abajo)",
};
// [archivo, función que cancela, archivo de la acción, función que llama]
const ACC = W + "app/panel/", PAGAR = '!!(await accesoPanel(id, "pay"))';
const MOTORES = [
  [I, "cancelarInscNegocio", "acciones-insc.ts", "cancelarInscNegocio"], [I, "cancelarGrupo", "acciones-insc.ts", "cancelarGrupo"],
  [W + "lib/viajes.ts", "cancelarSalida", "acciones-viajes.ts", "cancelarSalida"], [W + "lib/viajes.ts", "negocioCancela", "acciones-viajes.ts", "negocioCancela"], [W + "lib/fiestas-reservas.ts", "cancelarFechaNegocio", "acciones-fiesta.ts", "cancelarFechaNegocio"],
  [W + "lib/noche-reservas.ts", "cancelarNocheNegocio", "acciones-noche.ts", "cancelarNocheNegocio"], [W + "lib/evento-privado.ts", "cancelarEvpNegocio", "acciones-evento-privado.ts", "cancelarEvpNegocio"],
  [W + "lib/catering-panel.ts", "cancelarCateringNegocio", "acciones-catering.ts", "cancelarCateringNegocio"], // C-8a
  [W + "lib/envios-cancelar.ts", "cancelarEnvioConDevolucion", "acciones-envios.ts", "cancelarEnvioConDevolucion"],
];
const cuerpo = (t, n) => { const i = t.indexOf(`function ${n}(`); if (i < 0) return ""; const j = t.slice(i + 10).search(/\n(export |async function |function )/); return t.slice(i, j < 0 ? t.length : i + 10 + j); };

/* El grafo: por archivo, sus funciones y consts de primer nivel, lo que importa con nombre y los módulos que trae enteros. */
function grafo(archivos, sinComent) {
  const L = archivos.filter((x) => /^apps\/web\/(lib\/.*|app\/panel\/acciones[^/]*)\.ts$/.test(x) && !x.endsWith(".d.ts"));
  const src = {}, defs = {}, imp = {}, ns = {}, exp = {};
  for (const f of L) src[f] = sinComent(f);
  const res = (f, m) => { const b = m.startsWith("@/") ? W + m.slice(2) : m.startsWith(".") ? path.join(path.dirname(f), m) : null; return b ? [b + ".ts", b + "/index.ts"].find((x) => src[x] != null) ?? null : null; };
  for (const f of L) {
    const s = src[f], ms = [...s.matchAll(/^(export )?(?:async )?function (\w+)|^(export )?const (\w+)\b/gm)];
    defs[f] = new Map(); exp[f] = new Set(); imp[f] = new Map(); ns[f] = new Set();
    ms.forEach((m, i) => { const n = m[2] ?? m[4]; defs[f].set(n, s.slice(m.index, ms[i + 1]?.index ?? s.length)); if (m[1] || m[3]) exp[f].add(n); });
    for (const m of s.matchAll(/import \{([^}]*)\} from ["']([^"']+)["']/g)) { const r = res(f, m[2]); if (r) for (const x of m[1].split(",")) { const [a, b] = x.trim().split(/ as /); if (a && !a.startsWith("type ")) imp[f].set((b ?? a).trim(), [r, a.trim()]); } }
    for (const m of s.matchAll(/const \{([^}]*)\} = await import\(["']([^"']+)["']\)/g)) { const r = res(f, m[2]); if (r) for (const x of m[1].split(",")) { const [a, b] = x.trim().split(/\s*:\s*/); if (a) imp[f].set(b ?? a, [r, a]); } }
    for (const m of s.matchAll(/import\(["']([^"']+)["']\)|import \* as \w+ from ["']([^"']+)["']/g)) { const r = res(f, m[1] ?? m[2]); if (r) ns[f].add(r); }
  }
  const memo = new Map();
  const llama = (k) => {
    if (memo.has(k)) return memo.get(k);
    const [f, n] = k.split("#"), o = new Set();
    for (const m of (defs[f].get(n) ?? "").matchAll(/(\.)?\b([A-Za-z_]\w*)\b/g)) {
      const w = m[2];
      if (m[1]) { for (const r of ns[f]) if (exp[r].has(w)) o.add(`${r}#${w}`); }
      else if (w !== n && defs[f].has(w)) o.add(`${f}#${w}`);
      else if (imp[f].has(w)) { const [r, x] = imp[f].get(w); if (defs[r].has(x)) o.add(`${r}#${x}`); }
    }
    memo.set(k, o); return o;
  };
  const acciones = L.filter((x) => x.startsWith(ACC)).flatMap((f) => [...exp[f]].map((n) => [f, n, defs[f].get(n)]));
  const camino = (k0) => { const v = new Set([k0]), q = [[k0]]; while (q.length) { const p = q.shift(), k = p.at(-1); if (DEVUELVEN.has(k.split("#")[1])) return p; for (const x of llama(k)) if (!v.has(x) && !BARRIDO.test(x) && !REGLA.test(x)) { v.add(x); q.push([...p, x]); } } return null; };
  return { acciones, camino };
}

export function cancelarPideCobros({ existsSync, falla, sinComent, archivos }) {
  for (const f of [DC, I, P, ...MOTORES.map((m) => m[0])]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de cancelar con devolución");
  // (1)
  const { acciones, camino } = grafo(archivos.filter((x) => existsSync(x)), sinComent), llegan = new Set();
  for (const [f, n, b] of acciones) {
    const p = camino(`${f}#${n}`); if (!p) continue;
    const k = `${f.slice(ACC.length, -3)}#${n}`; llegan.add(k);
    if (!/"pay"/.test(b) && !PORQUE[k]) falla(G, f, 0, `${n} acaba devolviendo dinero (${p.slice(1).map((x) => x.split("#")[1]).join(" → ")}) y no mira el permiso «Cobros»`);
  }
  if (llegan.size < 25) falla(G, P, 0, `solo ${llegan.size} acciones llegan a una devolución: el guardián dejó de seguir las llamadas`);
  for (const k of Object.keys(PORQUE)) if (!llegan.has(k)) falla(G, `${ACC}${k.split("#")[0]}.ts`, 0, `${k}: la excepción ya no llega a una devolución; se quita de la lista`);
  const sal = sinComent(W + "lib/equipo-salida.ts"), pide = sal.indexOf("if (cancela.some((v) => v.dinero) && !x.pay) return no("), hace = sal.indexOf("await cancelarCitaNegocio("), eq = sinComent(ACC + "acciones-equipo.ts");
  if (pide < 0 || hace < pide || (eq.match(/resolverLoSuyo\(\{/g) ?? []).length !== 1 || !eq.includes('pay: !!(await accesoPanel(id, "pay")) })')) falla(G, ACC + "acciones-equipo.ts", 0, "quitar a alguien con citas pagadas devuelve sin «Cobros»");
  if (!/if \(!\(a\.kind === "owner" \|\| a\.partes\.includes\("all"\)\)\) return no\(/.test(cuerpo(sinComent(ACC + "acciones-drive.ts"), "driveCancelar"))) falla(G, ACC + "acciones-drive.ts", 0, "cancelar el viaje de DoorDash es solo del dueño o de quien tiene todo el panel");
  if (!sinComent(W + "lib/avisos.ts").includes('if (tpl !== "ord_cambio" && tpl !== "ord_exp" && await (await import("./encargos-ciclo")).avisarPasoEncargo(numero, tpl)) return;') || !/await avisarPedido\(num, "ord_cambio"\);/.test(cuerpo(sinComent(ACC + "acciones-pedidos.ts"), "pedidoAjuste"))) falla(G, W + "lib/avisos.ts", 0, "proponer un cambio por alergia avisa y nada más: no pasa por el aviso que devuelve un encargo");
  const reg = cuerpo(sinComent(W + "lib/cobros.ts"), "anotarRentaDeMas");
  if (!reg.includes("when 'siempre' then ${DE_MAS_SIEMPRE} when 'dia' then ${DE_MAS_DIA} when 'tarde' then ${DE_MAS_TARDE} when 'deposito' then p.kind = 'security' else false end") || !reg.includes('paymentId: id, centavos: p.amt, por: "policy", actorId: null, idem: `rdv-${id}`') || (reg.match(/\banotarDevolucionPago\(/g) ?? []).length !== 1)
    falla(G, W + "lib/cobros.ts", 0, "anotarRentaDeMas: solo devuelve entero lo que la regla dice que una renta cobró de más");
  // (2)
  for (const [f, n, a, fn] of MOTORES) {
    const b = cuerpo(sinComent(f), n), i = b.search(/const sinPermiso = faltaCobros\([^;]*, pagar\); if \(sinPermiso\) return sinPermiso;/), w = b.search(/(?<!for )(?<!key )\bupdate [a-z_]+ |\b(insert into|delete from) [a-z_]+|moverTramo\(|tramo_mover/);
    if (!/pagar: boolean\)/.test(b.slice(0, 260)) || i < 0) falla(G, f, 0, `${n} cancela con dinero de por medio sin pedir «Cobros» (faltaCobros)`);
    else if (w >= 0 && w < i) falla(G, f, 0, `${n} escribe antes de mirar el permiso «Cobros»`);
    const l = sinComent(ACC + a).split("\n").filter((x) => x.includes(`${fn}(`) && !x.includes("import "));
    if (!l.length || l.some((x) => !x.includes(`, ${PAGAR})`))) falla(G, ACC + a, 0, `${fn}: la acción no le pasa el permiso «Cobros» de verdad`);
  }
  // (3)
  const d = sinComent(DC);
  if (!d.includes('(o.status === "confirmed" && o.pay === "held") || ((o.pay === "captured" || o.pay === "partially_refunded") && (o.amount == null || o.amount > (o.refunded ?? 0)))')
    || !d.includes("(pagar !== true && (Array.isArray(o) ? o : [o]).some(hayQueDevolver) ? { ok: false, msg: FALTA_COBROS } : null)")) falla(G, DC, 0, "la regla de cuándo hace falta «Cobros» cambió");
  // (5)
  const e = cuerpo(sinComent(W + "lib/evento-privado.ts"), "leerEvp"), k = e.search(/if \(lock && !\(await c\.query\(`select 1 from operations o where o\.kind = 'private_event' and o\.number = \$2 and \$1::text in \(o\.user_id::text, o\.business_id\) for update of o`, args\)\)\.rowCount\) return null;/), l = e.indexOf("${SEL}");
  if (k < 0 || l < k || /\$\{lock \?/.test(e)) falla(G, W + "lib/evento-privado.ts", 0, "leerEvp: el candado va antes y aparte de la lectura del cobro");
  // (4)
  const t = sinComent(I), m1 = cuerpo(t, "marcarInsc"), m2 = cuerpo(t, "marcarGrupo"), corte = m1.indexOf("if (o.det.starts_on && !empezo(o)) return TODAVIA("), pasa = m1.indexOf('if (que === "empezo")');
  if (!t.includes('const empezo = (o: Op) => yaEmpezo(o.det.starts_on ? String(o.det.starts_on) : null, o.hoy, o.detail);')
    || !sinComent(W + "lib/inscripciones-comun.ts").includes('export const yaEmpezo = (inicio: string | null, hoy: string, detalle: string | null) => (inicio ? inicio <= hoy : detalle === "started");')) falla(G, I, 0, "«empezó» lo dice la fecha, no la marca");
  if (corte < 0 || pasa < corte) falla(G, I, 0, "marcarInsc: antes de su fecha no se marca «empezó» ni «terminó»");
  const c2 = m2.indexOf("if (g.inicio > g.hoy) return no("), w2 = m2.search(/(?<!for )\bupdate [a-z_]+ /);
  if (c2 < 0 || w2 < c2) falla(G, I, 0, "marcarGrupo: antes de su fecha no se marca");
  if (!m2.includes('else if (o.detail !== "started" && empezo(o))')) falla(G, I, 0, "marcarGrupo: a quien empieza más tarde no se le marca «empezó»");
}
