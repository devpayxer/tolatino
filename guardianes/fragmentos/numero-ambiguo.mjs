// 23 dic (ADM-10) · Guardián numeroAmbiguo (dinero): en Configuración «1,5» guardaba 15 y «12,5» guardaba 125, porque se borraba la coma antes de leer el número.
// La clase: en el Super Admin, en el panel del negocio y en sus lib, un número nunca se lee (ni se limpia al teclear) quitándole o cambiándole la coma o el
// punto, ni con parseFloat/parseInt («12,50» → 12). Se lee con apps/web/lib/numero-escrito.ts, que rechaza lo ambiguo con su frase.
//   (1) ningún .replace que deje «1,5» o «1.5» en «15» (o «1,5» en «1.5»), ni split/join de coma o punto, ni parseFloat/parseInt;
//   (2) toda caja con «$» delante dice al lado lo mal escrito (malEscrito);
//   (3) cambiarConfig lee el dinero en dólares y lo demás en entero con el módulo, y Configuración lo pide en dólares;
//   (4) el módulo no borra comas a ciegas: solo quita las de miles bien puestas, y tecleo() deja la coma y el punto.
// No son números: lo que conserva letras (códigos, licencias), los puntos de «dic.» en una fecha ya escrita, y LO_QUE_NO_ES_UN_NUMERO (lista cerrada).
// Al revés: pruebas/alreves/alrevesNumeroAmbiguo.cjs. Unidad: pruebas/unidad/numero-escrito.cjs. De punta a punta: pruebas/e2e/numero-ambiguo.cjs.
const G = "numeroAmbiguo";
export const NOMBRE = G;
const W = "apps/web/", MOD = `${W}lib/numero-escrito.ts`, CFG = `${W}lib/config.ts`, PAN = `${W}app/admin/Configuracion.tsx`;
const AMBITO = /^apps\/web\/(?:app\/(?:admin|panel)\/|lib\/(?:admin-|panel|evt-admin|config(?=\.ts$)|ciudades\/|compa\/admin-)).*\.tsx?$/;
const TEL = "teléfono", COD = "código de un solo uso", FECHA = "fecha u hora", ZIP = "código postal", ID = "id de una fila", HORAS = "rango de horas (8–15), es texto";
// Los bloques de Envíos son funciones puras que no importan nada más (guardián maquetas9wSoloPruebas): dejan lo escrito tal cual y el servidor (repProponer, con
// numero-escrito) dice lo mal escrito en su nota de error. La regla (1) sí les vale.
const SIN_IMPORTAR = `${W}app/panel/envios-bloques.ts`;
// [archivo, lo que va justo antes de la limpieza, cuántas veces, por qué no es un número que se lee]
const LO_QUE_NO_ES_UN_NUMERO = [
  ["app/admin/CatalogoAlcohol.tsx", "setZips(v", 1, ZIP], ["app/admin/Ciudades.tsx", "set({ tel: v", 1, TEL], ["app/admin/Ciudades.tsx", "form.tel", 1, TEL], ["app/admin/Crecimiento.tsx", "setTel(v", 1, TEL],
  ["app/admin/HoyAdmin.tsx", "pon({ sale: v", 1, FECHA], ["app/admin/Integraciones.tsx", "setCodigo(v", 1, COD], ["app/admin/Integraciones.tsx", "setVence(v", 1, FECHA],
  ["app/admin/IntegracionesProveedores.tsx", "setCodigo(v", 3, COD], ["app/admin/IntegracionesWallet.tsx", "setCodigo(v", 1, COD], ["app/admin/dos-pasos/DosPasos.tsx", "setCodigo(v", 1, COD],
  ["app/admin/seguridad/MisDosPasos.tsx", "setCodigo(v", 1, COD], ["app/admin/acciones-colas.ts", 'String(mensaje ?? "0")', 1, ID], ["app/admin/acciones-tx.ts", 'String(pago ?? "")', 4, ID],
  ["app/admin/acciones-usuarios.ts", 'String(telefono ?? "")', 1, TEL],
  ["app/panel/AlcoholPanel.tsx", "F.set({ lid: x", 1, "número de registro del PLCB"], ["app/panel/Apartados.tsx", "c.setUi({ [key]: v", 2, COD], ["app/panel/Citas.tsx", "F.set({ hrs: v", 1, HORAS],
  ["app/panel/Entrega.tsx", "{ ...inv, t: v", 1, TEL], ["app/panel/Entrega.tsx", "inv.t", 1, TEL], ["app/panel/Equipo.tsx", "x.phone", 1, TEL], ["app/panel/Equipo.tsx", "F.set({ phone: v", 1, TEL], ["app/panel/Equipo.tsx", "m.phone", 1, TEL],
  ["app/panel/EventoPrivado.tsx", "set({ fecha: v", 1, FECHA], ["app/panel/EventosPanel.tsx", "Fc.set({ tel: v", 1, TEL], ["app/panel/EventosPanel.tsx", "set({ cp: v", 1, ZIP], ["app/panel/EventosPuerta.tsx", "nuevo.t", 1, TEL],
  ["app/panel/Fiestas.tsx", "c.setUi({ fiOtra: v", 1, FECHA], ["app/panel/Inmuebles.tsx", "set({ zip: v", 1, ZIP], ["app/panel/JobsPanel.tsx", "a.phone", 1, TEL],
  ["app/panel/Panel.tsx", "set({ desde: v", 2, FECHA], ["app/panel/Panel.tsx", "set({ hasta: v", 2, FECHA], ["app/panel/Panel.tsx", "set({ a: v", 1, FECHA], ["app/panel/Panel.tsx", "set({ b: v", 1, FECHA],
  ["app/panel/Panel.tsx", "F.set({ fundado: v", 1, "año de fundación"], ["app/panel/Servicios.tsx", "setF({ hrs: v", 1, HORAS], ["app/panel/[id]/exportar/Exportar.tsx", "setCode(v", 1, COD],
  ["app/panel/envios-bloques.ts", "S({ zip: v", 1, ZIP], ["app/panel/envios-bloques.ts", "a.tel", 1, TEL],
  ["lib/admin-alcohol-comun.ts", "=> { const d = v", 1, FECHA], ["lib/admin-buscar.ts", "const dig = q", 1, TEL], ["lib/admin-dm.ts", 'String(mensaje ?? "0")', 1, ID], ["lib/admin-negocios.ts", "const dig = f.q", 1, TEL],
  ["lib/admin-usuarios.ts", "const dig = f.q", 1, TEL], ["lib/ciudades/apertura.ts", 'String(t ?? "")', 1, TEL],
];
const LIMPIA = /\.replace(?:All)?\(\s*(?:\/((?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n[])+)\/([a-z]*)|(["'])(.*?)\3)\s*,\s*(["'`])(.*?)\5\s*\)/g;
const FECHA_ESCRITA = /(?:month|weekday|hour): "(?:short|numeric)"/;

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
        falla(G, f, i + 1, `«${(antes.slice(-30) + m[0]).trim()}» lee o limpia un número borrando la coma o el punto («1,5» → 15): usa lib/numero-escrito.ts`);
      }
      for (const m of l.matchAll(/\.split\((["'])([,.])\1\)\.join\((["'])\.?\3\)/g)) if (!(m[2] === "." && FECHA_ESCRITA.test(l.slice(Math.max(0, m.index - 260), m.index)))) falla(G, f, i + 1, "parte y une un número por la coma o el punto: usa lib/numero-escrito.ts");
      for (const m of l.matchAll(/\bparse(?:Float|Int)\(/g)) falla(G, f, i + 1, `${m[0]}…) lee «12,50» como 12 sin decirlo: usa lib/numero-escrito.ts`);
    });
    // (2) la caja con «$»: desde su «type: "field"» hasta el bloque siguiente
    for (const m of t.matchAll(/pre: "\$"/g)) {
      const a = t.lastIndexOf('type: "field"', m.index), b = t.indexOf('type: "', m.index), caja = a < 0 ? "" : t.slice(a, b < 0 ? undefined : b);
      if (f !== SIN_IMPORTAR && caja && caja.includes("onChange") && !caja.includes("lock: true") && !caja.includes("malEscrito(")) falla(G, f, t.slice(0, m.index).split("\n").length, "una caja de dinero no dice al lado lo mal escrito (malEscrito)");
    }
  }
  if (mirados < 100) falla(G, "guardianes/fragmentos/numero-ambiguo.mjs", 0, `solo miró ${mirados} archivos del Super Admin y del panel: cambió el lugar`);
  for (const [x, n] of vistas) if (n !== x[2]) falla(G, W + x[0], 0, `la excepción «${x[1]}» (${x[3]}) sale ${n} veces y la lista dice ${x[2]}: revísala`);
  const u = (f) => sinComent(f).replace(/\s+/g, " "), c = u(CFG), p = u(PAN), mo = u(MOD);
  if (!c.includes('const n = typeof valorTxt === "string" && k.endsWith("_cents") ? leerDinero(valorTxt) : leerEntero(valorTxt, { signo: x.min < 0 }); if (!n.ok) return { ok: false, msg: n.msg.es, en: n.msg.en }; v = n.v;'))
    falla(G, CFG, 0, "cambiarConfig no lee el valor con numero-escrito (dinero en dólares, lo demás entero)");
  if (!p.includes('valor: f.key.endsWith("_cents") ? { k: E2("VALOR NUEVO (DÓLARES)", "NEW VALUE (DOLLARS)"), ini: (f.v / 100).toFixed(2)')) falla(G, PAN, 0, "Configuración no pide el dinero en dólares");
  if (!mo.includes('const miles = /^[1-9]\\d{0,2}(?:,\\d{3})+(?:\\.\\d*)?$/.test(x);') || !mo.includes('if (x.includes(",") && !miles) return no(F.coma);') || (mo.match(/split\(","\)/g) ?? []).length !== 1 || /replace(?:All)?\((?:\/,|\/\[,|"[,.]")/.test(mo))
    falla(G, MOD, 0, "el módulo quita comas sin mirar que sean de miles");
  if (!mo.includes("v.replace(/[^\\d.,$+\\-−\\s]/g, \"\")")) falla(G, MOD, 0, "tecleo() no deja la coma y el punto en la caja");
}
