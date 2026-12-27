// S-41 (23 dic) · Guardián anuncioDeViviendaRevisado (vivienda para mayores y dirección reservada).
// (1) La vivienda «para mayores de 62» sale solo con su declaración confirmada: la ficha, Buscar, la reserva de visitas y los filtros llevan MAYORES_OK, y
//     otra calle u otro código postal la devuelven a revisión.
// (2) Con «solo la zona», diceLaDireccion mira todos los textos que sí salen.
// Al revés: pruebas/alreves/alrevesAnuncioVivienda.cjs. Prueba: pruebas/e2e/s41-anuncio-vivienda.cjs.
const G = "anuncioDeViviendaRevisado";
export const NOMBRE = G;

export function anuncioDeViviendaRevisado({ existsSync, falla, sinComent, codigo }) {
  const una = (f) => (existsSync(f) ? sinComent(f).replace(/\s+/g, " ") : "");
  const L = "apps/web/lib/", pide = (f, trozo, msg) => { if (!una(f).includes(trozo)) falla(G, f, 0, msg); };

  // (1)
  pide(`${L}visible-publico.ts`, "export const MAYORES_OK = (pl: string) => `${pl}.senior_status in ('none', 'ok')`;", "MAYORES_OK: sin declarar o confirmada, nada más");
  // Todo lector público de property_listings con su artículo «live» lleva MAYORES_OK; los de dentro (panel, equipo, cuentas) van aquí con su porqué.
  const DENTRO = new Map([
    ["lib/admin-analitica.ts", "cuentas del equipo"], ["lib/resenas.ts", "el estado de una operación ya hecha"], ["app/admin/acciones-negocios.ts", "acciones del equipo"], ["lib/vivienda-cola.ts", "la revisión misma"],
  ]);
  let lectores = 0;
  for (const f of codigo) {
    if (!/^apps\/web\/(lib|app)\/.*\.tsx?$/.test(f) || DENTRO.has(f.slice(9))) continue;
    for (const m of una(f).matchAll(/`[^`]*(?:from|join) property_listings (\w+)(?:`|(?:(?!`,| `\)).)*?`(?=[,)]))/g)) {
      const q = m[0];
      if (!/i\.status = 'live'/.test(q) || !/\.status (?:in \('available', 'pending'\)|= 'available')/.test(q)) continue;
      if (/seats_total, seats_booked|g\.id::text|excepto|pl\.item_id <> \$2/.test(q) || (f.endsWith("lib/inmuebles.ts") && /as abre|visit_pattern/.test(q))) continue; // las horas y el tope de Free: no se pintan
      lectores++;
      if (!/\$\{MAYORES_(?:OK|O_SUYA)\(/.test(q)) falla(G, f, 0, `lee propiedades a la vista sin MAYORES_OK: ${q.slice(0, 90)}…`);
    }
  }
  if (lectores < 4) falla(G, `${L}visible-publico.ts`, 0, `solo se hallaron ${lectores} lectores de propiedades a la vista (se esperaban 4 o más): el guardián dejó de verlos`);
  const I = `${L}inmuebles.ts`;
  pide(I, 'const V = h.props.filter((p) => visible(p.status) && !p.adm && (p.seniorSt === "none" || p.seniorSt === "ok"))', "los filtros y la tarjeta salen de lo que se ve");
  pide(I, 'antes?.senior === "ok" && antes.kind === "mayores" && igual(antes.addr, addr) && igual(antes.zip, zip)', "la confirmación vale para esa dirección");
  pide(`${L}visible-publico.ts`, "export const MAYORES_O_SUYA = (pl: string, i: string, op: string) => `(${MAYORES_OK(pl)} or ${DE_LA_OPERACION(i, op)})`;", "MAYORES_O_SUYA: confirmada, o el artículo de esa operación");
  pide(`${L}vivienda-cola.ts`, "if (confirma && x.rev !== visto) return", "se confirma lo que se vio, no lo que se guardó después");
  pide(`${L}compa/contexto-negocio.ts`, 'and not exists (select 1 from property_listings pl where pl.item_id = i.id and not (${MAYORES_OK("pl")} and pl.status in (\'available\', \'pending\')))', "El Compa solo cuenta las propiedades a la vista");
  pide(I, 'if (seniorSt === "review" || (senior && cambioTexto)) await', "por revisar o con textos nuevos, abre su caso");

  // (2)
  pide(I, "if (zona && [name.es, name.en, desc.es, desc.en, papers.es, papers.en, lease.es, lease.en, ...fees.flatMap((f) => [f.label.es, f.label.en])].some((t) => diceLaDireccion(t, addr)))", "«solo la zona» se mira en todos los textos que salen");
}
