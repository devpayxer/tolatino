// 23 dic (ADM-10) · Guardián numeroAmbiguo (dinero): en Configuración «1,5» guardaba 15 y «12,5» guardaba 125, porque se borraba la coma antes de leer el número;
// y en el menú, la propina, los boletos y otros setenta campos, «6,75» quedaba en 675. La clase: un número que escribe una persona se lee en UN solo lugar,
// apps/web/lib/dinero-comun.ts (coma o punto con 1 o 2 cifras = decimal; lo que se lee de dos maneras se pregunta), en la pantalla y en el servidor.
//   (1) Super Admin, panel y sus lib: ningún .replace que deje «1,5» o «1.5» en «15» (o «1,5» en «1.5»), ni split/join de coma o punto, ni parseFloat/parseInt;
//   (2) TODA la app (app/ y lib/): ningún limpiador que borre o cambie la coma y deje el punto; ningún limpiador de solo cifras en una línea de dinero o de millas; ninguna caja
//       de dinero a mano (con «$» o teclado decimal: van cajaDinero, cajaCantidad, CampoDinero o CampoCantidad); ningún Number(…) de un campo de dinero en una pantalla;
//       ningún Number(…) * 100; ningún tope que recorte (Math.min o Math.max sobre lo leído): lo que se pasa se rechaza con su frase;
//   (3) cambiarConfig lee el dinero en dólares y lo demás en entero, y Configuración lo pide en dólares;
//   (4) el módulo no borra comas a ciegas: solo quita las de miles bien puestas (partes, MILES), y tecleo() deja la coma y el punto;
//   (5) la propina se lee igual en Pagar y en lib/pedir.ts, desde el texto escrito;
//   (6) un precio ya guardado que cambia diez veces o más se confirma en el servidor (pideConfirmar en cada archivo de CONFIRMAN);
//   (8) un monto que cambió de unidad sin cambiar de nombre rechaza la forma vieja (FORMA_VIEJA);
//   (9) los límites que se le dan al lector van en dólares: un tope en centavos sin dividir entre 100 no pasa;
//   (7) numero-escrito.ts, el puente viejo, solo lo usa Inmuebles.tsx (lista cerrada PENDIENTES: solo puede bajar; sin nadie que lo use, se borra).
// No son números: lo que conserva letras (códigos, licencias), los puntos de «dic.» en una fecha ya escrita, y las listas cerradas de abajo (cada una con su porqué y su cuenta).
// Al revés: pruebas/alreves/alrevesNumeroAmbiguo.cjs. Unidad: pruebas/unidad/numero-escrito.cjs. De punta a punta: pruebas/e2e/numero-ambiguo.cjs.
const G = "numeroAmbiguo";
export const NOMBRE = G;
const W = "apps/web/", MOD = `${W}lib/dinero-comun.ts`, PUENTE = `${W}lib/numero-escrito.ts`, PEDIR = `${W}lib/pedir.ts`, PAGAR = `${W}app/(app)/n/[id]/pagar/Pagar.tsx`, CFG = `${W}lib/config.ts`, PAN = `${W}app/admin/Configuracion.tsx`;
const AMBITO = /^apps\/web\/(?:app\/(?:admin|panel)\/|lib\/(?:admin-|panel|evt-admin|config(?=\.ts$)|ciudades\/|compa\/admin-)).*\.tsx?$/;
const TEL = "teléfono", COD = "código de un solo uso", FECHA = "fecha u hora", ZIP = "código postal", ID = "id de una fila", HORAS = "rango de horas (8–15), es texto";
// [archivo, lo que va justo antes de la limpieza, cuántas veces, por qué no es un número que se lee]
const LO_QUE_NO_ES_UN_NUMERO = [
  ["app/admin/CatalogoAlcohol.tsx", "setZips(v", 1, ZIP], ["app/admin/Ciudades.tsx", "set({ tel: v", 1, TEL], ["app/admin/Ciudades.tsx", "form.tel", 1, TEL], ["app/admin/Crecimiento.tsx", "setTel(v", 1, TEL],
  ["app/admin/HoyAdmin.tsx", "pon({ sale: v", 1, FECHA], ["app/admin/Integraciones.tsx", "setCodigo(v", 1, COD], ["app/admin/Integraciones.tsx", "setVence(v", 1, FECHA],
  ["app/admin/IntegracionesProveedores.tsx", "setCodigo(v", 3, COD], ["app/admin/IntegracionesWallet.tsx", "setCodigo(v", 1, COD], ["app/admin/dos-pasos/DosPasos.tsx", "setCodigo(v", 1, COD],
  ["app/admin/seguridad/MisDosPasos.tsx", "setCodigo(v", 1, COD], ["app/admin/acciones-colas.ts", 'String(mensaje ?? "0")', 1, ID], ["app/admin/acciones-tx.ts", 'String(pago ?? "")', 4, ID],
  ["app/admin/acciones-usuarios.ts", 'String(telefono ?? "")', 1, TEL],
  ["app/panel/AlcoholPanel.tsx", "F.set({ lid: x", 1, "número de registro del PLCB"], ["app/panel/Apartados.tsx", "c.setUi({ [key]: v", 2, COD], ["app/panel/Citas.tsx", "F.set({ hrs: v", 1, HORAS], ["app/panel/Cobros.tsx", "F.set({ codigo: v", 1, COD],
  ["app/panel/Entrega.tsx", "{ ...inv, t: v", 1, TEL], ["app/panel/Entrega.tsx", "inv.t", 1, TEL], ["app/panel/Equipo.tsx", "x.phone", 1, TEL], ["app/panel/Equipo.tsx", "F.set({ phone: v", 1, TEL], ["app/panel/Equipo.tsx", "m.phone", 1, TEL],
  ["app/panel/EventoPrivado.tsx", "set({ fecha: v", 1, FECHA], ["app/panel/EventosPanel.tsx", "Fc.set({ tel: v", 1, TEL], ["app/panel/EventosPanel.tsx", "set({ cp: v", 1, ZIP], ["app/panel/EventosPuerta.tsx", "nuevo.t", 1, TEL],
  ["app/panel/Fiestas.tsx", "c.setUi({ fiOtra: v", 1, FECHA], ["app/panel/Inmuebles.tsx", "set({ zip: v", 1, ZIP], ["app/panel/JobsPanel.tsx", '(a.phone ?? "")', 1, TEL], ["app/panel/Puestos.tsx", "V.t", 1, TEL],
  ["app/panel/Panel.tsx", "set({ desde: v", 2, FECHA], ["app/panel/Panel.tsx", "set({ hasta: v", 2, FECHA], ["app/panel/Panel.tsx", "set({ a: v", 1, FECHA], ["app/panel/Panel.tsx", "set({ b: v", 1, FECHA],
  ["app/panel/Panel.tsx", "F.set({ fundado: v", 1, "año de fundación"], ["app/panel/Servicios.tsx", "setF({ hrs: v", 1, HORAS], ["app/panel/[id]/exportar/Exportar.tsx", "setCode(v", 1, COD],
  ["app/panel/envios-bloques.ts", "S({ zip: v", 1, ZIP], ["app/panel/envios-bloques.ts", "a.tel", 1, TEL],
  ["lib/admin-alcohol-comun.ts", "=> { const d = v", 1, FECHA], ["lib/admin-buscar.ts", "const dig = q", 1, TEL], ["lib/admin-dm.ts", 'String(mensaje ?? "0")', 1, ID], ["lib/admin-negocios.ts", "const dig = f.q", 1, TEL], ["lib/admin-negocios.ts", "{ tel: f.q", 1, TEL], ["lib/admin-usuarios.ts", "{ tel: f.q", 1, TEL], ["lib/admin-usuarios.ts", "const dig = f.q", 1, TEL],
  ["lib/admin-busqueda-rastro.ts", 'String(b.tel ?? "")', 1, TEL],
  ["lib/ciudades/apertura.ts", 'String(t ?? "")', 1, TEL],
];
// (2) toda la app. Lo que no es de la app servida o no lee lo que escribe una persona, fuera.
const APP = /^apps\/web\/(?:app|lib)\/.*\.tsx?$/, FUERA = /^apps\/web\/(?:app\/diseno-|lib\/qr\/|lib\/dinero-comun\.ts$)/;
// Cajas de dinero fuera de la pieza común: UNA sola excepción, PENDIENTE, las de Inmuebles (las pasa otra sesión); su número solo baja, hasta 0. Lo demás de la lista no es una caja: archivos, sumas y valores ya leídos.
// [regla, archivo, cuántas veces, por qué]
const CERRADAS = [
  ["caja", "app/panel/Inmuebles.tsx", 5, "PENDIENTE: lo pasa la sesión de Inmuebles"],
  ["coma", "lib/drive-conciliacion-calculo.ts", 1, "un archivo de DoorDash, no lo escribe una persona"], ["coma", "lib/compa/verificar.ts", 2, "compara lo que dijo El Compa, no lee un campo"],
  ["x100", "lib/drive-conciliacion-calculo.ts", 1, "el mismo archivo de DoorDash, ya partido en dólares y centavos"], ["x100", "lib/margenes-calculo.ts", 1, "después de enPunto, ya partido"],
  ["x100", "lib/autos.ts", 1, "el cargo del alta, de botones"], ["x100", "lib/mercado.ts", 1, "el peso, ya leído por mercPesar"], ["x100", "lib/salud-pro.ts", 1, "dato guardado, en dólares"],
  ["tope", "lib/autos.ts", 1, "el cargo del alta contra el tope del estado, de botones"], ["tope", "lib/estimados.ts", 1, "suma de líneas guardadas"], ["tope", "lib/devolucion-cancelar.ts", 1, "lo que contestó la pasarela"],
];
// (6) dónde se edita un precio ya guardado
const CONFIRMAN = ["app/panel/acciones-menu.ts", "app/panel/acciones-oficios.ts", "app/panel/acciones-rentas.ts", "app/panel/acciones-servicios.ts", "lib/autos.ts", "lib/config.ts", "lib/evento-privado.ts", "lib/evt.ts", "lib/jobs.ts",
  "lib/margenes.ts", "lib/novedades.ts", "lib/reparto-paga.ts", "lib/reparto-prohibidos.ts", "lib/reparto-tarifas.ts", "lib/repartidor-terminos.ts", "app/admin/acciones-confianza.ts"];
// (8) un campo que cambió de unidad sin cambiar de nombre: la pantalla abierta antes mandaría 500 y sería $500. Se rechaza la forma vieja.
const FORMA_VIEJA = [["app/(app)/eventos/publicar/acciones.ts", 'typeof x.precio !== "string"'], ["lib/pedir.ts", 'typeof p.propina.texto !== "string" && (p.propina as { monto?: unknown }).monto != null']];
// Las opciones (de un plato y de un servicio) también son un precio guardado, y renombrarlas no se salta la confirmación.
const OPCIONES = ["app/panel/acciones-menu.ts", "app/panel/acciones-servicios.ts"];
const LIMPIA = /\.replace(?:All)?\(\s*(?:\/((?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n[])+)\/([a-z]*)|(["'])(.*?)\3)\s*,\s*(["'`])(.*?)\5\s*\)/g;
const FECHA_ESCRITA = /(?:month|weekday|hour): "(?:short|numeric)"|\bfecha(?:Casa|ConSigla)\(iso, /;

export function numeroAmbiguo({ existsSync, falla, sinComent, codigo }) {
  for (const f of [MOD, CFG, PAN]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  const vistas = new Map(LO_QUE_NO_ES_UN_NUMERO.map((x) => [x, 0]));
  let mirados = 0;
  for (const f of codigo) {
    if (!AMBITO.test(f)) continue;
    mirados++;
    const t = sinComent(f);
    t.split("\n").forEach((l, i) => {
      for (const m of l.matchAll(LIMPIA)) {
        const re = m[1] != null ? new RegExp(m[1], m[2]) : m[4], q = (x) => (m[0].startsWith(".replaceAll") ? x.replaceAll(re, m[6]) : x.replace(re, m[6]));
        if (q("1,5") !== "15" && q("1.5") !== "15" && q("1,5") !== "1.5") continue;
        if (/[A-Z]/i.test(q("Aa1,5"))) { if (!(m[1] ?? "").startsWith("[^")) { if (m[1] === "\\." && FECHA_ESCRITA.test(l.slice(Math.max(0, m.index - 260), m.index))) continue; } else continue; }
        const antes = l.slice(0, m.index), ex = LO_QUE_NO_ES_UN_NUMERO.find(([a, b]) => f === W + a && antes.endsWith(b));
        if (ex) { vistas.set(ex, vistas.get(ex) + 1); continue; }
        falla(G, f, i + 1, `«${(antes.slice(-30) + m[0]).trim()}» lee o limpia un número borrando la coma o el punto («1,5» → 15): usa lib/dinero-comun.ts`);
      }
      for (const m of l.matchAll(/\.split\((["'])([,.])\1\)\.join\((["'])\.?\3\)/g)) if (!(m[2] === "." && FECHA_ESCRITA.test(l.slice(Math.max(0, m.index - 260), m.index)))) falla(G, f, i + 1, "parte y une un número por la coma o el punto: usa lib/dinero-comun.ts");
      for (const m of l.matchAll(/\bparse(?:Float|Int)\(/g)) falla(G, f, i + 1, `${m[0]}…) lee «12,50» como 12 sin decirlo: usa lib/dinero-comun.ts`);
    });
  }
  // (2) toda la app
  const cuenta = new Map(CERRADAS.map((x) => [x, []]));
  const nota = (regla, f, linea, msg) => { const x = CERRADAS.find(([k, a]) => k === regla && f === W + a); if (x) cuenta.get(x).push(linea); else falla(G, f, linea, msg); };
  let todos = 0;
  for (const f of codigo) {
    if (!APP.test(f) || FUERA.test(f)) continue;
    todos++;
    const admin = AMBITO.test(f);
    sinComent(f).split("\n").forEach((l, i) => {
      const n = i + 1;
      if (!admin) for (const m of l.matchAll(LIMPIA)) {
        const re = m[1] != null ? new RegExp(m[1], m[2]) : m[4], q = (x) => (m[0].startsWith(".replaceAll") ? x.replaceAll(re, m[6]) : x.replace(re, m[6]));
        const dejaPunto = (q("1,5") === "15" && q("1.5") === "1.5") || q("1,5") === "1.5", soloCifras = q("1,5") === "15" && q("1.5") === "15";
        if ((/[A-Z]/i.test(q("Aa1,5")) && (m[1] ?? "").startsWith("[^")) || FECHA_ESCRITA.test(l.slice(Math.max(0, m.index - 260), m.index))) continue;
        if (dejaPunto) nota("coma", f, n, `«${m[0]}» borra o cambia la coma de un número («6,75» → 675): usa lib/dinero-comun.ts`);
        else if (soloCifras && /precio|price|monto|propina|\btip|mill|\bmiles\b|amount|pre: "\$"/i.test(l)) nota("coma", f, n, `«${m[0]}» deja «6,75» en 675 en un campo de dinero o de millas: usa lib/dinero-comun.ts`);
      }
      for (const m of l.matchAll(/im: "decimal"|inputMode=(?:\{\s*)?["']decimal["']|pre: ["'][+−-]?\$["']|type: "field", k: [^\n]{0,80}?(?:DÓLARES|DOLLARS)/g)) nota("caja", f, n, `una caja de dinero o de decimales a mano (${m[0]}): usa cajaDinero, cajaCantidad, CampoDinero o CampoCantidad`);
      for (const _ of l.matchAll(/\bNumber\([^\n]{0,60}?\) ?\|?\|? ?0?\)? ?\* ?100\b/g)) nota("x100", f, n, "pasa dólares a centavos con Number(…) * 100: usa leerDinero o centavosDe (lib/dinero-comun.ts)");
      for (const _ of l.matchAll(/Math\.(?:min|max)\((?:(?! = )[^\n]){0,80}?(?:\b(?:leerDinero|leerDolares|leerCentavos|centavosDe|numeroDe|enteroDe)\(|\bNumber\([^()\n]*(?:cents|price|precio|propina|\btip|monto|valor|fee|\bdep)\b)/g)) nota("tope", f, n, "recorta en silencio lo que escribió una persona: pásale min y max al lector y rechaza con su frase");
      if (f.endsWith(".tsx")) for (const m of l.matchAll(/\b(?:Number|parseFloat)\((?:[\w.!?[\]]*\.)?(?:precio|price|monto|pago|cobro|propina|tope|valor|dep|deposito|fee|cargo|costo|saldo|cents|amount|tip|tipAmt|rent)\b(?=\s*[)|?!])[^)]*\)/g)) nota("lector", f, n, `«${m[0]}» es otro lector de dinero en una pantalla («6,75» → NaN o 0): usa lib/dinero-comun.ts`);
    });
  }
  // (9) los límites del lector van en dólares: un tope en centavos (PRECIO_MAX = 100_000) sin / 100 deja pasar cien veces más.
  for (const f of codigo) if (APP.test(f) && !FUERA.test(f)) sinComent(f).split("\n").forEach((l, i) => {
    for (const m of l.matchAll(/\b(?:cajaDinero|leerDinero|leerDolares|leerCentavos)\([^\n]{0,160}?\b(?:min|max): ([A-Z][A-Z_]*_(?:MAX|MIN|CENTAVOS)|[A-Z_]*CENTAVOS[A-Z_]*)\b(?! ?\/ ?100)/g)) falla(G, f, i + 1, `el límite ${m[1]} va en centavos y el lector lo toma en dólares (cien veces más): divídelo entre 100 o ponlo en LIM_NUM`);
  });
  if (todos < 600) falla(G, "guardianes/fragmentos/numero-ambiguo.mjs", 0, `solo miró ${todos} archivos de la app: cambió el lugar`);
  for (const [x, L] of cuenta) if (L.length !== x[2]) falla(G, W + x[1], L[0] ?? 0, `la lista cerrada (${x[0]}: ${x[3]}) dice ${x[2]} y salen ${L.length}: ${L.length > x[2] ? "no puede subir, usa lib/dinero-comun.ts" : "bájala en el guardián"}`);
  // (7) el puente
  const usan = codigo.filter((f) => APP.test(f) && f !== PUENTE && /lib\/numero-escrito"|\.\/numero-escrito"/.test(sinComent(f)));
  for (const f of usan) if (f !== `${W}app/panel/Inmuebles.tsx`) falla(G, f, 0, "importa numero-escrito (el puente viejo): usa lib/dinero-comun.ts");
  if (existsSync(PUENTE) && !usan.length) falla(G, PUENTE, 0, "ya nadie usa el puente numero-escrito.ts: bórralo");
  if (existsSync(PUENTE) && sinComent(PUENTE).trim() !== 'export * from "./dinero-comun";') falla(G, PUENTE, 0, "el puente solo reexporta dinero-comun: ningún otro lector");
  if (mirados < 100) falla(G, "guardianes/fragmentos/numero-ambiguo.mjs", 0, `solo miró ${mirados} archivos del Super Admin y del panel: cambió el lugar`);
  for (const [x, n] of vistas) if (n !== x[2]) falla(G, W + x[0], 0, `la excepción «${x[1]}» (${x[3]}) sale ${n} veces y la lista dice ${x[2]}: revísala`);
  const u = (f) => sinComent(f).replace(/\s+/g, " "), c = u(CFG), p = u(PAN), mo = u(MOD);
  if (!c.includes('const n = typeof valorTxt === "string" && k.endsWith("_cents") ? leerDinero(valorTxt) : leerEntero(valorTxt, { signo: x.min < 0 }); if (!n.ok) return { ok: false, msg: n.msg.es, en: n.msg.en }; v = n.v;'))
    falla(G, CFG, 0, "cambiarConfig no lee el valor con dinero-comun (dinero en dólares, lo demás entero)");
  if (!p.includes('valor: f.key.endsWith("_cents") ? { k: E2("VALOR NUEVO (DÓLARES)", "NEW VALUE (DOLLARS)"), ini: (f.v / 100).toFixed(2)')) falla(G, PAN, 0, "Configuración no pide el dinero en dólares");
  if (!mo.includes('const MILES = /^[1-9]\\d{0,2}(?:([.,])\\d{3})(?:\\1\\d{3})*$/;') || !mo.includes('if (d.length !== 3) return { ent: a, frac: d };') || !mo.includes('return MILES.test(a) && !a.includes(ult) ? { ent: a.split(/[.,]/).join(""), frac: d } : F.forma;')
    || !mo.includes('if (signos.length > 1) return MILES.test(x) ? { ent: x.split(ult).join(""), frac: "" } : F.forma;') || (mo.match(/\.split\(/g) ?? []).length !== 2 || (mo.match(/replace(?:All)?\((?:\/,|\/\[,|"[,.]")/g) ?? []).length !== 1 || !mo.includes('const t = enPunto(escrito, { dinero: true }); if (t === null) return null;'))
    falla(G, MOD, 0, "el módulo quita comas sin mirar que sean de miles");
  if (!mo.includes('return dec < 3 && puedeMiles ? pregunta(x, a, d) : { ent: a, frac: d };')) falla(G, MOD, 0, "«1.250» se adivina: hay que preguntar (pregunta)");
  if (!mo.includes("v.replace(/[^\\d.,$+\\-−\\s]/g, \"\")")) falla(G, MOD, 0, "tecleo() no deja la coma y el punto en la caja");
  if (!mo.includes("antes > 0 && (ahora >= antes * 10 || ahora * 10 <= antes)")) falla(G, MOD, 0, "cambioGrande no pide confirmar desde diez veces exactas");
  // (5) la propina
  if (!u(PEDIR).includes("leerDinero(p.propina.texto, LIM_NUM.propina)") || !u(PAGAR).includes("leerDinero(t, LIM_NUM.propina)") || !u(PAGAR).includes("...LIM_NUM.propina")) falla(G, PEDIR, 0, "la propina no se lee igual en Pagar y en lib/pedir.ts (leerDinero del texto escrito, LIM_NUM.propina)");
  // (6) diez veces
  for (const f of CONFIRMAN) if (!existsSync(W + f) || !u(W + f).includes("pideConfirmar(")) falla(G, W + f, 0, "guarda un precio que ya existía sin confirmar un cambio de diez veces o más (pideConfirmar)");
  for (const f of OPCIONES) if (!/parejas\([\s\S]{0,300}?campo: `opcion:/.test(u(W + f))) falla(G, W + f, 0, "las opciones cambian su precio sin confirmar diez veces o más (parejas + pideConfirmar)");
  for (const [f, x] of FORMA_VIEJA) if (!u(W + f).includes(x) || !u(W + f).includes("PANTALLA_VIEJA")) falla(G, W + f, 0, "acepta el monto en la forma vieja (otra unidad con el mismo nombre): rechaza lo que no es texto con PANTALLA_VIEJA");
}
