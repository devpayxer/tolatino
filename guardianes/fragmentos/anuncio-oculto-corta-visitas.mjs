// S-40 (23 dic) · Guardián anuncioOcultoCortaVisitas (datos personales y seguridad de quien va a una visita). Cuando To'Latino saca de la vista una propiedad
// o un carro, sus visitas vivas no siguen como si nada. (1) Toda función que escribe items.status = 'hidden' decide qué pasa con ellas en la misma
// transacción (retirarAnuncio o visitasDelAnuncio). (2) Lo que queda en espera (EN_PAUSA) no
// entrega la dirección ni el recordatorio, y no se confirma ni se acepta otra hora. (3) Pedir, responder y aceptar esperan el candado del artículo.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesAnuncioOculto.cjs. Prueba: pruebas/e2e/s40-anuncio-oculto.cjs.
const G = "anuncioOcultoCortaVisitas";
export const NOMBRE = G;

export function anuncioOcultoCortaVisitas({ existsSync, falla, sinComent, codigo }) {
  const V = "apps/web/lib/visitas-inm.ts";
  if (!existsSync(V)) return falla(G, V, 0, "falta el motor de las visitas");
  const una = (t) => t.replace(/\s+/g, " ");
  const funciones = (f) => sinComent(f).split(/\n(?=(?:export )?(?:async )?function )/).map((t) => [/(?:async )?function (\w+)/.exec(t)?.[1] ?? "", una(t)]);

  // (1)
  let vistas = 0;
  for (const f of codigo) {
    if (!/^apps\/web\/(lib|app)\/.*\.tsx?$/.test(f) || !/update items (?:\w+ )?set [^`]*status = /.test(sinComent(f))) continue;
    for (const [n, t] of funciones(f)) {
      if (!/update items (?:\w+ )?set (?:(?! where )[^`])*\bstatus = '?(?:hidden|\$\d)/.test(t)) continue;
      vistas++;
      if (!/\b(?:retirarAnuncio|visitasDelAnuncio)\(/.test(t)) falla(G, f, 0, `${n || "este código"} oculta un artículo y no dice qué pasa con sus visitas vivas: retirarAnuncio(c, negocio, item, "equipo") en la misma transacción`);
    }
  }
  if (vistas < 5) falla(G, V, 0, `solo se hallaron ${vistas} funciones que ocultan un artículo (se esperaban 5 o más): el guardián dejó de verlas`);

  const em = "apps/web/lib/escrito-a-mano.ts";
  if (existsSync(em) && !(new Map(funciones(em)).get("revisarEscritos") ?? "").includes("if (!suyo) await visitasDelAnuncio(c, negocio, f.id, true, true);")) falla(G, em, 0, "revisarEscritos: lo que espera al equipo deja sus visitas en espera");

  // (2) y (3)
  const F = new Map(funciones(V)), t = una(sinComent(V)), pide = (n, trozo, msg) => { if (!(F.get(n) ?? "").includes(trozo)) falla(G, V, 0, `${n}: ${msg}`); };
  if (!t.includes("ip.business_id = o.business_id and ip.status = 'hidden'))`")) falla(G, V, 0, "EN_PAUSA: una visita viva cuyo artículo está oculto");
  if (!t.includes("${EN_PAUSA} as pausa from operations o")) falla(G, V, 0, "toda visita se lee con su pausa (SEL)");
  pide("direccionCliente", "if (o.pausa) return null;", "en espera, la dirección no sale");
  pide("visDetalle", "o.status in ('confirmed', 'done') and not ${EN_PAUSA}`", "en espera, el negocio tampoco ve la casa del cliente");
  pide("barrerVisitas", "between now() and now() + interval '2 hours' and not ${EN_PAUSA}", "en espera no hay recordatorio");
  pide("barrerVisitas", 'await retirarUna(c, o.id, grupoVivo(o), "equipo");', "en espera y sin tiempo, se cancela con aviso");
  // Seguridad · S-112: todas las visitas del anuncio se cancelan igual.
  for (const n of ["retirarAnuncio", "pausarVisitas", "barrerVisitas"]) if (!F.has(n) || /help_requests/.test(F.get(n))) falla(G, V, 0, `${n}: las visitas de un anuncio retirado se cancelan todas con la misma regla, sin mirar sus casos de ayuda`);
  pide("avisarRetiradas", 'x.caso ? "vis_vendido_caso" : "vis_vendido"', "a la persona con un caso abierto se le dice que su caso sigue");
  if (/caso/.test(F.get("avisarNegAnuncio") ?? "caso")) falla(G, V, 0, "avisarNegAnuncio: el aviso del negocio es uno por anuncio, igual para todas");
  for (const n of ["candadoAnuncio", "cerrarAnuncio"]) if (!/await candadoNegocio\(c, negocio\); await c\.query\(`select 1 from items [^`]* for (?:share|update)`/.test(F.get(n) ?? "")) falla(G, V, 0, `${n}: los candados van en un orden, negocio y después artículo (el del equipo): al revés, dos a la vez se cortan`);
  for (const [f, n] of [["apps/web/lib/inmuebles.ts", "cambiarEstadoPropiedad"], ["apps/web/lib/autos.ts", "cambiarEstadoCarro"], ["apps/web/lib/vivienda-cola.ts", "revisarMayores"], ["apps/web/lib/ayuda-estafa.ts", "pausarPorAyuda"]]) {
    const x = new Map(funciones(f)).get(n) ?? "", i = x.indexOf("cerrarAnuncio(c,"), j = x.search(/for update of|update items|update (?:property|vehicle)_listings|\.revisarArticulo\(/);
    if (i < 0 || j < i) falla(G, f, 0, `${n}: primero cerrarAnuncio(c, negocio, item), y después lo demás`);
  }
  const antes = (n, a, b, msg) => { const x = F.get(n) ?? "", i = x.indexOf(a), j = x.indexOf(b); if (i < 0 || j < 0 || i > j) falla(G, V, 0, `${n}: ${msg}`); };
  antes("pedirVisita", "await candadoAnuncio(c, negocio, f.item);", "await itemDe(c, x, String(f.item))", "el candado del artículo va antes de mirarlo");
  for (const n of ["responderVisita", "decidirOtraHora"]) {
    antes(n, "await candadoAnuncio(c,", "const o = await leer(c,", "el candado del artículo va antes de leer la visita");
    antes(n, "if (o.pausa) return enPausaMsg();", "set status = 'confirmed'", "no se confirma mientras el anuncio está en pausa");
  }
}
