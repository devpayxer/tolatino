// 23 dic (Hogar H-2, pieza 4) · Guardián opcionesConPrecio (dinero): las opciones de un servicio cobran lo que el negocio dijo y lo que el cliente vio.
//   (1) opcionesDeOficio (lib/opciones-svc.ts) rechaza y nunca recorta: hasta 3 grupos, de 2 a 5 opciones, y cada precio como texto por leerDinero; una sin precio no pasa;
//   (2) oficioGuardar (Auto y Hogar) escribe solo lo que pasó por ahí, con «Gratis», la peor combinación y el cambio de diez veces mirados con esas opciones; sin el campo, las conserva;
//       y en un presupuesto las opciones no llevan precio (la lista y la comparación dicen el de la visita, y la cita cobra ese);
//   (3) la reserva compara los nombres de lo elegido, antes de retener la tarjeta, y la pantalla los manda; «Reservar otra vez» no trae una posición que hoy es otra cosa;
//   (4) una opción sugerida sin precio no se publica: ni el alta ni otro archivo escriben svc_opts;
//   (5) el editor y la hoja del cliente dicen «por pie²» o «por hora» cuando el precio de la opción se multiplica.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesOpcionesConPrecio.cjs. Lo que pasa de verdad: pruebas/e2e/hogar-opciones.cjs.
const G = "opcionesConPrecio";
export const NOMBRE = G;
const L = "apps/web/lib/", P = "apps/web/app/panel/", N = "apps/web/app/(app)/n/[id]/";
const OS = `${L}opciones-svc.ts`, AO = `${P}acciones-oficios.ts`, AS = `${P}acciones-servicios.ts`, V = `${L}visitas.ts`, C = `${L}citas.ts`, PO = `${P}Oficios.tsx`, VI = `${N}visita/Visita.tsx`, OF = `${N}Oficios.tsx`;

export function opcionesConPrecio({ existsSync, falla, sinComent, archivos }) {
  for (const f of [OS, AO, AS, V, C, PO, VI, OF]) if (!existsSync(f)) return falla(G, f, 0, "falta el archivo");
  const una = (f) => sinComent(f).replace(/\s+/g, " "), si = (c, f, m) => { if (!c) falla(G, f, 0, m); };
  const fn = (t, x) => { const i = t.search(new RegExp(`function ${x}[(<]`)), j = i < 0 ? -1 : t.slice(i + 10).search(/ (?:export|async function|function) /); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : i + 10 + j); };
  // (1)
  const o = fn(una(OS), "opcionesDeOficio");
  si(["if (v.length > L.grupos) return no(", "if (O.length < L.min || O.length > L.max) return no(", 'if (typeof x?.p !== "string" || !x.p.trim()) return no(', "const p = leerDinero(x.p, LIM_OPCION); if (!p.ok) return no(", "o.push({ n, p: p.v, m });"].every((x) => o.includes(x)) && !/\.slice\(|\bent\(|parseFloat|Math\.(?:round|min)/.test(o),
    OS, "opcionesDeOficio rechaza lo que no vale (grupos, opciones y un precio sin poner), lee el precio con leerDinero y no recorta nada");
  // (2)
  const g = fn(una(AO), "oficioGuardar"), en = (x) => g.indexOf(x), escribe = en("insert into items (");
  const pasos = ["const o = opcionesDeOficio(p.opts); if (!o.ok) return no(o.es, o.en);", "suben.push(...cambiosDeOpciones(opts, o.v)); opts = o.v;", "const pide = pideConfirmar(suben, confirmado ?? p?.confirma); if (pide) return pide;", "if (gratis && gratisCobra(v.v.a, opts)) return no(", "peorCombinacion(v.v.a.sz ?? [v.v.cents], opts);"];
  si(pasos.every((x) => en(x) > 0 && en(x) < escribe) && g.includes("let opts: OpcionSvc[] = antes?.opts ?? []; if (p?.opts !== undefined) {") && g.includes("gratis, JSON.stringify(opts)];") && !/JSON\.stringify\(p\??\.opts/.test(g),
    AO, "oficioGuardar escribe las opciones que pasaron por sus reglas («Gratis», la peor combinación y el cambio de diez veces), y las conserva si no se mandan");
  si(una(AS).includes("const opts = extra ? [] : opcionesDeBelleza(p?.opts);"), AS, "servicioGuardar escribe las opciones por opcionesDeBelleza");
  si(g.includes("if (presCobra(v.v.k, opts)) return no(") && en("if (presCobra(v.v.k, opts)) return no(") < escribe && en("if (presCobra(v.v.k, opts)) return no(") > en("opts = o.v;") && una(OS).includes('opcionSinPrecio = (k: string): boolean => k === "pres"') && una(OS).includes("opcionSinPrecio(k) && G.some((g) => g.o.some((o) => o.p !== 0))"),
    AO, "un presupuesto no cobra por sus opciones: su precio en la app es el de la visita, y oficioGuardar rechaza las que suman o restan");
  // (3)
  const v = una(V), cmp = v.indexOf('if (!warr && (visto?.o !== undefined ? !mismosNombres(visto.o, nombresElegidos(calc.ol, calc.al)) : rubro === "hogar" && calc.ol.length > 0)) { await c.query("rollback"); return no(');
  si(cmp > 0 && cmp < v.indexOf("pasarela.retener({"), V, "enviarVisita compara los nombres de lo elegido con los de ahora, antes de retener la tarjeta");
  si(/visto: \{ total, dep, u: uni0, o: nombresElegidos\(/.test(una(VI)), VI, "la pantalla manda los nombres de lo que el cliente eligió (visto.o)");
  si(una(C).includes("optIdx: await eleccionVigente(r.det)") && fn(una(C), "eleccionVigente").includes("x.t.es === y.g.es && x.o[k]?.n.es === y.o.es"), C, "«Reservar otra vez» trae lo elegido solo si hoy se llama igual");
  // (4)
  const dos = new Set([AO, AS]);
  for (const f of archivos.filter((x) => /^apps\/web\/(?:lib|app)\/.*\.tsx?$/.test(x) && !dos.has(x) && existsSync(x))) {
    const t = una(f); if (t.includes("svc_opts") && /insert into items \([^)]*svc_opts|update items set[^`]*svc_opts =|svc_opts = \$/.test(t)) falla(G, f, 0, "las opciones de un servicio se escriben solo al guardarlo en su editor, con su precio dicho");
  }
  // (5)
  const p = una(PO), of = una(OF);
  si(p.includes("porU = porUnidadL(svcU, es)") && (p.match(/\$\{porU \? ` · \$\{porU\.toUpperCase\(\)\}` : ""\}/g) ?? []).length === 2 && p.includes("ejemploOpcion({ ...svcU,"), PO, "el editor dice por qué unidad se cobra la opción y enseña un total de ejemplo");
  si(of.includes("price: precioOpcionL(s, o.p, es)"), OF, "la hoja del cliente dice el precio de la opción con su unidad");
}
