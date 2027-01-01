// 22 dic (CA-7a, porción P; docs/diseno/plan/ca7a.md, P1, P2 y P6; decisión DH; permisos) · Guardián controlEnTodoLector: lo que pide permiso o revisa un abogado no sale por ningún sitio.
//   (1) EL control es uno: CONTROL_OK (lib/visible-publico.ts) llama a articulo_permitido (0533) y va dentro de las cinco definiciones de «lo que se ve»; una novedad ligada
//       a un artículo lleva NOVEDAD_CONTROL_OK (con ella, toda consulta que use post_en_hoy o post_en_vivo para enseñar);
//   (2) toda consulta de apps/web/lib que lee `items` lleva el control, una vez por lectura. Las que no lo llevan están CONTADAS en SIN_CONTROL con su motivo (el panel del
//       dueño, el equipo, o algo ya pedido o confirmado): una lectura nueva sin el predicado sube la cuenta y cae. app/panel y app/admin no se miran: solo los abren el
//       negocio y el equipo, que ven todo;
//   (3) la base decide: permiso_vigente (0532; desde la 0807, por permiso_de_persona y licencia_vale; hoy la 1260 y la 1239) compara la fecha en cada consulta y no da por buena una clase sin regla; el disparador items_origen_fijo (0534) no deja quitar
//       ni cambiar la plantilla ni la subcategoría; oficioGuardar lo rechaza con su mensaje y la copia de un plato conserva lo que le da su control;
//       ni la de un estado por la de otro; lo que va a la dirección del cliente pregunta también por el estado de esa dirección (A_DOMICILIO, P4);
//   (4) cambiar el control o encender lo de abogado pide cat:encender, motivo y auditoría;
//   (5) C-0a · el control de una subcategoría entera vive SOLO en subcategory_controls (0570): permiso o abogado. Se decide con la vista subcategorias_controladas; abogado no lo cumple
//       ninguna licencia, fusionar o separar no lo quita, y nadie agrega esa subcategoría ni sus sugeridos (SIN_ABOGADO en el alta, el panel y el equipo). Una cita ya reservada
//       cambia de hora aunque su control la oculte (ESTA_EN_LA_CITA), y nada más pasa por ahí.
// Al revés: pruebas/alreves/alrevesControlLector.cjs. Pruebas: control-permisos-base y control-permisos.
const G = "controlEnTodoLector";
export const NOMBRE = G;
const DM = "packages/db/migrations", VP = "apps/web/lib/visible-publico.ts", LIB = "apps/web/lib", AO = "apps/web/app/panel/acciones-oficios.ts", AM = "apps/web/app/panel/acciones-menu.ts",
  AS = "apps/web/app/admin/acciones-catalogo-sub.ts", C0 = "0570_control_de_subcategoria.sql", LV = `${DM}/0807_licencia_vigente.sql`, PV = `${DM}/1260_permiso_vigente_una_sola.sql`;
const u = (t) => t.replace(/\s+/g, " ");
const PRED = /\$\{(CONTROL_OK|PLATO_VIVO|PRODUCTO_MERCADO_VIVO|ARTICULO_TIENDA_VIVO|SERVICIO_VIVO|SERVICIO_BELLEZA|REGLA|EN_SU_PAGINA)\b/g;
const PANEL = "herramienta o pantalla del dueño", EQUIPO = "pantalla del equipo", OP = "de algo ya pedido o confirmado";
// archivo → [lecturas de items sin el control, por qué]
export const SIN_CONTROL = {
  "cocina-estaciones.ts": [2, `C-4b: ${PANEL}: cuántos platos tiene cada estación de su cocina, y en qué estación se prepara cada uno`],
  "camion.ts": [1, "C-9: los minutos de más que tarda lo que ya eligió, para decir las horas de la parada; el pedido lo revisa pedir.ts"],
  "vivienda-reporte.ts": [2, "Br-2: de qué propiedad habla un reporte de discriminación (vale aunque ya no se vea) y la lista del equipo"], "vivienda-textos.ts": [1, `Br-2: ${EQUIPO}: el repaso de vivienda justa lee el texto de lo publicado, no lo enseña`],
  "derechos.ts": [2, `${EQUIPO}: el nombre de lo que señala un aviso de derechos de autor, y la lista para señalarlo`], "derechos-vuelta.ts": [1, `${EQUIPO}: comprueba que lo oculto por un aviso ya no se ve`],
  "admin-alcohol.ts": [1, EQUIPO], "admin-analitica.ts": [4, EQUIPO], "admin-catalogo.ts": [1, EQUIPO], "admin-colas.ts": [6, EQUIPO], "admin-especialidades.ts": [1, EQUIPO], "admin-impuestos.ts": [1, `${EQUIPO}: lo que un negocio de otro estado no vende por no tener su tasa`], "admin-negocios.ts": [1, EQUIPO], "admin-precios.ts": [3, EQUIPO], "admin-rep-neg.ts": [1, `${EQUIPO}: la propiedad reportada, también cuando ya no se ve`], "admin-permisos.ts": [2, `${EQUIPO}: cuántos negocios ofrecen lo que pide cada permiso, y los servicios que cambiaron de tipo`],
  "alcohol-entrega.ts": [3, OP], "alcohol-venta.ts": [1, "clasifica lo que ya pasó por pedir o por el mercado"], "archivo-publico.ts": [2, "quién es del negocio que usa una foto (Seguridad · S-84): decide un permiso, no muestra el artículo"], "apartados.ts": [3, `la tasa de lo que ya se eligió, y dos ${OP}`],
  "autos.ts": [7, `${PANEL}; dos son del borrador que espera el impuesto (Va-1g)`], "pausas.ts": [3, `${EQUIPO}: los candados de lo que pone en pausa`], "ayuda-estafa.ts": [4, `${EQUIPO}: la pausa por estafa`], "buscar-platos.ts": [2, "los candidatos por texto de porQue: la consulta los filtra después con REGLA"],
  "catalogo-sub.ts": [3, "lo que se le pregunta al cliente, la edad mínima de lo que pide (S-1) y la especialidad para el ejemplo de la nota (S-1b, solo un texto); reservar pasa por su motor"], "chofer.ts": [2, OP], "citas-flujo.ts": [1, OP], "fuera-de-horario.ts": [1, `${OP}: si el servicio de una cita viva se quitó o se ocultó (solo el negocio lo ve)`], "citas-negocio.ts": [1, `${OP}: quién del equipo hace ese servicio`], "citas-pro.ts": [1, "los datos de la consulta; enviarCitaPro reserva por citas-salud, que lo mira"],
  "citas-salud.ts": [1, "cuántos días puede atender cada persona cada servicio (S-58): no enseña el artículo; la ficha y el motor ya lo leen con su control"], "citas.ts": [2, "precios por persona y el margen de un servicio ya filtrado"], "crecimiento/campanas.ts": [1, `${EQUIPO}: cuántos artículos tiene`], "datos/exportar.ts": [1, "la copia de los datos del dueño"],
  "fogon-panel-lee.ts": [2, `${PANEL}: qué platos de su menú puede poner y lo guardado de una venta; al publicar lo decide productosDe, que sí lo lleva`],
  "fogon-panel.ts": [1, `${PANEL}: armar una venta con fecha; lo que se vende (fogon.ts › productosDe) sí lo lleva`],
  "catering-panel.ts": [1, `${PANEL}: qué platos de su menú ofrece; lo que ve la persona (catering.ts) sí lo lleva`],
  "combos.ts": [7, `${PANEL}: armar un combo; leerCombos, que alimenta la ficha, sí lo lleva`], "deporte.ts": [1, PANEL], "edu.ts": [4, PANEL], "encargos.ts": [1, `las existencias que vuelven ${OP}`], "mayoreo.ts": [1, PANEL], "estimados.ts": [1, OP], "fiestas.ts": [1, PANEL], "fiestas-reservas.ts": [1, `${OP}: si el paquete de una fecha pedida sigue publicado, antes de aceptarla`], "fotos-catalogo.ts": [1, PANEL],
  "frenar-negocio.ts": [5, `${EQUIPO}: lo pagado de un artículo que el equipo ocultó por seguridad, para devolverlo`], "hoy.ts": [3, "la foto del artículo de una novedad ya filtrada con NOVEDAD_CONTROL_OK"], "inmuebles.ts": [9, PANEL], "inscripciones.ts": [3, "el panel del dueño y, al confirmar o aceptar, si el equipo tiene oculto el servicio (S-46): no se enseña nada"], "menu.ts": [1, PANEL], "mercado.ts": [2, OP],
  "noche-reservas.ts": [1, OP], "noche.ts": [1, PANEL], "novedades.ts": [2, "el artículo de una novedad ya filtrada con NOVEDAD_CONTROL_OK, y la lista del dueño"], "oficios.ts": [3, PANEL],
  "especialidad-servicio.ts": [4, `${PANEL}: sus servicios sin especialidad, publicados o no, y el barrido que le avisa (S-91); no enseña nada al público`],
  "escrito-a-mano.ts": [4, "la revisión de lo escrito a mano: guarda y decide, no enseña al público"], "onb/alta-sigue.ts": [1, PANEL], "onb/alta-auto.ts": [1, PANEL], "onb/alta-catalogo.ts": [4, PANEL], "panel-alcohol.ts": [1, PANEL], "panel.ts": [1, PANEL], "pedir.ts": [1, OP], "permisos-negocio.ts": [2, "el panel del dueño: justo lo suyo que no sale por su control, y qué sugeridos ya tiene"], "partes-vivas.ts": [2, `el servicio de un plan ya contratado (S-46): dos ${OP}`], "planes.ts": [4, `el plan que opcionesPlan acaba de validar, y tres ${OP}`],
  "platos-guardados.ts": [1, "qué tiene guardado la persona; si sale hoy lo dice EN_SU_PAGINA"], "recordatorios-veh.ts": [2, `el recordatorio ${OP}; abrir el servicio pasa por su ficha`], "rentas.ts": [2, `${PANEL}, y lo ya apartado`],
  "resenas.ts": [3, "nombres de lo que un cliente ya compró o recomendó"], "retail.ts": [2, PANEL], "salud-pro.ts": [3, PANEL], "servicios.ts": [2, PANEL],
  "solicitudes.ts": [4, `${OP}, y el nombre del servicio que candidatosPq acaba de validar`], "transporte.ts": [3, `salidas del chofer con asientos ya reservados y ${PANEL}`], "viajes.ts": [1, OP], "viaje-permiso.ts": [3, "pregunta por un servicio que servicio() o el panel ya leyeron con su control: solo dice si su permiso está vigente; y articuloALaVista lee el estado de ahora de un servicio ya pedido, con su fila tomada (S-46)"],
  "visible-publico.ts": [2, "SERVICIOS_CONTADOS: si el negocio tiene filas; las que cuenta pasan por SERVICIO_VIVO"], "visitas-inm.ts": [4, `los dos candados del artículo (S-40), si está en pausa y si se renta o se vende al marcarla desde una visita (Br-2, el dueño), ${OP}`], "vivienda-cola.ts": [2, EQUIPO],
};
/* Los textos entre comillas invertidas de un archivo, cada uno sin los de dentro (que salen aparte). */
function plantillas(t) {
  const L = [];
  const lee = (i) => {
    let j = i + 1, own = "";
    while (j < t.length) {
      if (t[j] === "\\") { own += t.slice(j, j + 2); j += 2; continue; }
      if (t[j] === "`") { L.push(own); return j + 1; }
      if (t[j] === "$" && t[j + 1] === "{") {
        const k0 = j; let d = 1; j += 2; let txt = t.slice(k0, j);
        while (j < t.length && d) { if (t[j] === "`") { j = lee(j); continue; } if (t[j] === "{") d++; else if (t[j] === "}") d--; txt += t[j]; j++; }
        own += txt; continue;
      }
      own += t[j]; j++;
    }
    return j;
  };
  for (let i = 0; i < t.length;) i = t[i] === "`" ? lee(i) : i + 1;
  return L;
}

export function controlEnTodoLector({ readFileSync, readdirSync, existsSync, falla, sinComent, ultimaFn }) {
  for (const f of [VP, AO, AM, AS]) if (!existsSync(f)) return falla(G, f, 0, "falta una pieza del control");
  // (1)
  const vp = sinComent(VP), def = (n) => (vp.match(new RegExp(`export const ${n} = [^\\n]*(?:\\n[^\\n]*)?`)) ?? [""])[0];
  if (!/or articulo_permitido\(\$\{i\}\.business_id, \$\{i\}\.template_id, \$\{i\}\.subcategory_id, \$\{i\}\.created_at\)\)`;/.test(def("CONTROL_OK"))
    || !def("CONTROL_OK").includes("<> all ((select plantillas_con_control())::bigint[])") || !def("CONTROL_OK").includes("<> all ((select subcategorias_en_permiso())::text[])") || !def("CONTROL_OK").includes("or ${i}.business_id <> all ((select negocios_en_permiso())::text[]) end and ${i}.business_id <> all ((select cocinas_de_casa())::text[]))"))
    falla(G, VP, 0, "CONTROL_OK ya no manda a articulo_permitido todo lo que tiene control (con sus cuatro listas leídas una vez por consulta)");
  // 24 dic (docs/diseno/plan/comida-en-casa.md) · Quien declara que cocina en su casa necesita el permiso de comida casera para todo, además del de su especialidad; lo decide la base.
  const cc = u(ultimaFn("cocinas_de_casa")), ck = u(ultimaFn("cocina_de_casa_control")), ca = u(ultimaFn("articulo_permitido"));
  if (!cc.includes("where b.category_id = 'NEG-FOOD' and b.works_from_home)") || !ck.includes("min(coalesce(p.control_grace_until, 'infinity'))") || !ck.includes("where p.license_need = 'licencia_alimentos_casa' and s.category_id = 'NEG-FOOD'") || !ck.includes("select min(p.control_at)")
    || !/and not exists \(select 1 from businesses b cross join lateral cocina_de_casa_control\(\) k where b\.id = p_business and b\.category_id = 'NEG-FOOD' and b\.works_from_home and not \(p_state is null and coalesce\(p_created < k\.desde, false\) and now\(\) < k\.plazo\) and not permiso_vigente\(p_business, 'licencia_alimentos_casa', now\(\), p_state\)\);/.test(ca))
    falla(G, `${DM}/0859_cocinas_de_casa.sql`, 0, "quien declara que cocina en su casa vende sin el permiso de comida casera");
  const np = u(ultimaFn("negocios_en_permiso"));
  if (!np.includes("s text[] := subcategorias_en_permiso()") || !np.includes("where b.subcategory_ids && s and (b.category_id = 'NEG-PRO' or b.subcategory_ids <@ s))")) falla(G, LV, 0, "negocios_en_permiso ya no es la lista de negocios con TODAS sus subcategorías en permiso (en Profesionales, con ALGUNA)");
  const n1 = u(ultimaFn("negocio_en_permiso"));
  if (!n1.includes("s text[] := subcategorias_en_permiso()") || !n1.includes("where b.id = p_business and b.subcategory_ids && s and (b.category_id = 'NEG-PRO' or b.subcategory_ids <@ s))")) falla(G, LV, 0, "negocio_en_permiso ya no dice lo mismo que negocios_en_permiso");
  // Fusionar o separar en bloque no quita el permiso: lo rechaza la base en el registro que las dos funciones escriben.
  const fc = u(ultimaFn("subcategory_merges_control"));
  if (!fc.includes("if a.ctl <> 'normal' and a.ctl <> b.ctl then raise exception") || !fc.includes("elsif a.ctl <> 'normal' and (b.desde > a.desde or b.gracia > a.gracia) then raise exception") || !fc.includes("new.into_control := b.ctl;")
    || !fc.includes("and b.ctl <> 'normal' and b.ctl <> old.into_control and a.ctl <> b.ctl then raise exception") || (fc.match(/from subcategories s left join subcategory_controls k on k\.subcategory_id = s\.id where s\.id = new\.(from|into)_id;/g) ?? []).length !== 2
    || (fc.match(/case k\.control when 'permiso' then 'permiso:' \|\| k\.license_need when 'abogado' then 'abogado' else 'normal' end as ctl/g) ?? []).length !== 2)
    falla(G, `${DM}/${C0}`, 0, "fusionar o separar una subcategoría puede quitar el permiso de lo que mueve");
  // Las tres primeras lo escriben tal cual (el extractor de sql9u no llega un nivel más en lib/platos-guardados.ts): idéntico a CONTROL_OK.
  const texto = (def("CONTROL_OK").match(/`([\s\S]*)`;/) ?? ["", "¿?"])[1];
  for (const [n, t] of [["PLATO_VIVO", texto], ["PRODUCTO_MERCADO_VIVO", texto], ["ARTICULO_TIENDA_VIVO", texto], ["SERVICIO_VIVO", "${CONTROL_OK(i)}"], ["SERVICIO_BELLEZA", "${CONTROL_OK(i)}"]])
    if (!def(n).split("\n")[0].includes(` and ${t} and `)) falla(G, VP, 0, `${n} deja salir lo que su control no permite`);
  if (!def("NOVEDAD_CONTROL_OK").includes("or novedad_permitida(${p}.item_id))") || !u(ultimaFn("novedad_permitida")).includes("and not articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at)")) falla(G, VP, 0, "una oferta ligada a un artículo con control sale igual");
  // Lo que se cuenta es lo que se ve: perfil_fuerza (la fuerza del perfil) lleva el mismo control que SERVICIOS_CONTADOS.
  if (!u(ultimaFn("perfil_fuerza")).includes(` and ${texto.replace(/\$\{i\}/g, "i").replace("i.business_id <> all ((select negocios_en_permiso())::text[])", "not (select negocio_en_permiso(b.id))") /* un solo negocio: lo pregunta una vez */} and not (i.price_cents <= 0`)) falla(G, `${DM}/0533_control_por_subcategoria.sql`, 0, "perfil_fuerza cuenta servicios que su control no deja salir (debe contar lo mismo que SERVICIOS_CONTADOS)");
  // (2)
  const archivos = []; (function rec(d) { for (const f of readdirSync(d)) { const p = `${d}/${f}`; if (!/\./.test(f)) rec(p); else if (/\.tsx?$/.test(f)) archivos.push(p); } })(LIB);
  const vistos = new Set();
  for (const p of archivos.sort()) {
    const t = sinComent(p), k = p.slice(LIB.length + 1);
    if (/\bitems\b/.test(t)) {
      let n = 0;
      for (const s of plantillas(t)) n += Math.max(0, (s.match(/\b(from|join)\s+items\b/g) ?? []).length - (s.match(PRED) ?? []).length);
      const [tope, porque] = SIN_CONTROL[k] ?? [0, ""]; if (n) vistos.add(k);
      if (n > tope) falla(G, p, 0, `${n} lectura(s) de items sin el control (${tope} permitida(s)${porque ? `: ${porque}` : ""}): la nueva lleva CONTROL_OK o una definición que lo incluya; si no la ve el público, se cuenta en SIN_CONTROL con su motivo`);
      else if (n < tope) falla(G, p, 0, `SIN_CONTROL cuenta ${tope} lecturas sin el control y hay ${n}: baja la cuenta`);
      if (/\b(from|join) items\b/.test(t.replace(/`(?:\\.|[^`\\])*`/g, "")) && /["'][^"'\n]*\b(from|join) items\b/.test(t.replace(/`(?:\\.|[^`\\])*`/g, ""))) falla(G, p, 0, "una consulta de items escrita entre comillas normales: el guardián solo lee plantillas de texto");
    }
    if (!/^(admin-|visible-publico)/.test(k)) for (const s of plantillas(t)) if (/\bpost_en_(hoy|vivo)\((\w+|\$\{\w+\})\)/.test(s) && !s.includes("${NOVEDAD_CONTROL_OK(") && !(NOV_SIN[k] ?? []).some((x) => s.includes(x)))
      falla(G, p, 0, "una consulta enseña novedades sin NOVEDAD_CONTROL_OK: saldría la oferta de un artículo que su control no deja salir");
  }
  // El aviso a los seguidores decide con su propia consulta (sin post_en_vivo): también lleva el control de la oferta que nombra.
  if (!plantillas(sinComent(`${LIB}/novedades.ts`)).some((s) => s.includes("p.followers_notified_at is not null as ya") && s.includes('and ${NOVEDAD_CONTROL_OK("p")}) as lista'))) falla(G, `${LIB}/novedades.ts`, 0, "el aviso a los seguidores nombra una oferta que su control no deja salir");
  for (const k of Object.keys(SIN_CONTROL)) if (!vistos.has(k)) falla(G, `${LIB}/${k}`, 0, "está en SIN_CONTROL y ya no lee items sin el control: quítalo de la lista");
  // (3)
  // Manda la última definición: hoy la 1260 (permiso_vigente y permiso_de_persona) y la 1239 (licencia_vale).
  const pp = u(ultimaFn("permiso_de_persona")), lv = u(ultimaFn("licencia_vale")), pv = u(ultimaFn("permiso_vigente")), ap = u(ultimaFn("articulo_permitido")), of = u(ultimaFn("items_origen_fijo"));
  // La cuenta vive en permiso_de_persona (qué licencia cumple la clase, y de quién) y en licencia_vale (si vale ese día); permiso_vigente la pide sin persona (guardián licenciaVigente: su cuerpo entero).
  if (!pv.trim().startsWith("select permiso_de_persona(p_business, p_class, null::uuid, p_at, p_state)")
    || !["l.business_id = p_business and l.kind = r.kind and l.status = 'valid' and (l.member_id is null or (l.member_id = p_member and exists (select 1 from business_members m where m.id = l.member_id and m.business_id = p_business and m.status = 'active')))",
      "unnest(array[estado_negocio(p_business), coalesce(p_state, estado_negocio(p_business))])", "and ((r.scope = 'US' and not k.local_issuer) or coalesce(l.state, lc.state) = s.state)", "then s.state else 'US' end", "r.license_class = p_class and r.status = 'on'",
      "exists (select 1 from license_rules x where x.license_class = p_class and x.scope = s.state)", "and not exists ( select 1 from unnest", "where not exists ( select 1 from license_rules r", "and (p_class <> 'licor' or k.alcohol)", "and (not k.alcohol or l.id = alcohol_licencia_vigente(p_business, p_at))", "and licencia_vale(l.id, p_at)"].every((x) => pp.includes(x))
    || !["l.status = 'valid'", "and (k.local_issuer is not true or k.alcohol or l.expires_on is not null)", "and (k.alcohol is not true or al.license_id is not null)", "and (l.expires_on is not null or al.license_id is not null or k.no_vence or l.sin_fecha_hasta >= fecha_en_ciudad(l.city_id, p_at))", "(l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at))", "(al.license_id is null or (al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at)))"].every((x) => lv.includes(x)))
    falla(G, PV, 0, "permiso_vigente ya no exige la licencia del negocio, verificada, de cada estado (el suyo y el del cliente; la de una autoridad local, también con regla US), sin vencer y con una regla para su clase");
  // El estado del negocio sale de la base, por su id: nunca de lo que diga quien llama.
  const en = readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).flatMap((x) => u(readFileSync(`${DM}/${x}`, "utf8").replace(/--[^\n]*/g, "")).match(/create (?:or replace )?function estado_negocio\(p_business text\) returns text .*?;/g) ?? []);
  if (!en.length || en.some((x) => !/\bfrom businesses b\b/.test(x) || !/\bb\.id = p_business\b/.test(x))) falla(G, LV, 0, "estado_negocio ya no sale del propio negocio");
  if (!ap.includes("and p.subcategory_id = any(b.subcategory_ids) and (b.category_id = 'NEG-PRO' or not exists (select 1 from unnest(b.subcategory_ids) u(id) where not exists (select 1 from subcategorias_controladas q where q.subcategory_id = u.id)))) end")) falla(G, LV, 0, "lo escrito a mano sin subcategoría ya no pide lo de las subcategorías del negocio (todas; en Profesionales, alguna)");
  if (!ap.includes("case t.control when 'permiso' then not permiso_vigente(p_business, t.license_need, now(), p_state) when 'abogado' then t.status = 'off' else false end") || !ap.includes("and (p.control = 'abogado' or not permiso_vigente(p_business, p.license_need, now(), p_state))") || !ap.includes("and not (p_state is null and coalesce(p_created < p.control_at, false)"))
    falla(G, `${DM}/${C0}`, 0, "articulo_permitido ya no decide por el control de la plantilla y de la subcategoría");
  // P3 · El control de una subcategoría actúa con su categoría encendida: UNA definición (la vista) y su fecha la pone la base una sola vez.
  let vista = "", piden = "", pone = "", empieza = "";
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) {
    const t = u(readFileSync(`${DM}/${f}`, "utf8").replace(/--[^\n]*/g, "")); for (const v of t.matchAll(/create (?:or replace )?view subcategorias_(controladas|piden_permiso) as (.*?);/g)) if (v[1] === "controladas") vista = v[2]; else piden = v[2];
    for (const m of t.matchAll(/(drop trigger (?:if exists )?|create trigger )(categories_control_empieza|subcategories_control_empieza|subcategory_controls_fecha) ([^;]*);/g)) { const s = m[1].startsWith("create") ? m[3] : ""; if (m[2] === "categories_control_empieza") empieza = s; else if (m[2] === "subcategory_controls_fecha") pone = s; }
  }
  if (!vista.endsWith("from subcategory_controls k join subcategories s on s.id = k.subcategory_id join categories c on c.id = s.category_id where c.catalog_on")) falla(G, `${DM}/${C0}`, 0, "subcategorias_controladas ya no es «con control y con su categoría encendida»");
  if (!piden.endsWith("from subcategorias_controladas k where k.control = 'permiso'")) falla(G, `${DM}/${C0}`, 0, "subcategorias_piden_permiso ya no es «en permiso y con su categoría encendida»");
  if (!u(ultimaFn("subcategorias_en_permiso")).includes("select array_agg(k.subcategory_id) from subcategorias_controladas k)")) falla(G, `${DM}/${C0}`, 0, "subcategorias_en_permiso ya no trae todas las que tienen control (permiso y abogado)");
  for (const n of ["subcategorias_en_permiso", "articulo_permitido", "negocio_en_permiso"]) { const t = u(ultimaFn(n)); if (/subcategory_(profiles|controls)/.test(t) || !/subcategorias_(controladas|en_permiso)/.test(t)) falla(G, `${DM}/${C0}`, 0, `${n} decide con otra definición: la única es subcategorias_controladas`); }
  if (!u(ultimaFn("subcategory_controls_fecha")).includes("new.control_at := coalesce(case when tg_op = 'UPDATE' then old.control_at end, (select now() from subcategories s join categories c on c.id = s.category_id where s.id = new.subcategory_id and c.catalog_on))")
    || (u(ultimaFn("control_empieza")).match(/update subcategory_controls k set control_at = now\(\)[^;]*k\.control_at is null;/g) ?? []).length !== 2 || !pone.startsWith("before insert or update on subcategory_controls for each row") || !/when \(new\.catalog_on and not old\.catalog_on\)/.test(empieza))
    falla(G, `${DM}/${C0}`, 0, "desde cuándo pide permiso una subcategoría: al empezar a actuar, una sola vez y puesto por la base (apagar y encender no exime)");
  if (!of.includes("current_setting('tolatino.catalogo_mueve', true) = 'on'") || !of.includes("raise exception")) falla(G, `${DM}/0534_nadie_se_quita_el_control.sql`, 0, "items_origen_fijo deja quitar la plantilla o la subcategoría de un artículo");
  // P4 · Lo que va a la dirección del cliente pregunta también por SU estado, sacado de la dirección en el servidor.
  const ee = u(ultimaFn("articulo_en_estado"));
  if (!ee.includes("where i.id = p_item and estado_negocio(b.id) is distinct from p_state and (i.template_id") || !ee.includes("and not articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at, coalesce(p_state, '--'))"))
    falla(G, LV, 0, "articulo_en_estado ya no exige el permiso en el estado del cliente (o deja pasar un estado que no se sabe)");
  for (const [k, n] of Object.entries(A_DOMICILIO)) {
    const t = sinComent(`${LIB}/${k}`), hay = (t.match(/!\(await atiendeEnDestino\(/g) ?? []).length + (t.match(/\barticulo_en_estado\(i\.id, /g) ?? []).length;
    if (hay < n) falla(G, `${LIB}/${k}`, 0, `reserva a la dirección del cliente sin mirar el permiso en su estado (${hay} de ${n}: atiendeEnDestino o articulo_en_estado)`);
  }
  const DISP = { items_origen_fijo: "un artículo puede quitarse su control", subcategory_merges_control: "fusionar o separar quita el permiso de lo que mueve", licenses_vencimiento: "la fecha de una licencia entra sin que el equipo la verifique" }, puesto = {};
  for (const f of readdirSync(DM).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) {
    const t = u(readFileSync(`${DM}/${f}`, "utf8").replace(/--[^\n]*/g, ""));
    for (const m of t.matchAll(/(drop trigger (?:if exists )?|create trigger |disable trigger )(items_origen_fijo|licenses_vencimiento|subcategory_merges_control)\b/g)) puesto[m[2]] = m[1].startsWith("create");
    if (!/^0534_/.test(f) && /tolatino\.catalogo_mueve/.test(t)) falla(G, `${DM}/${f}`, 0, "solo Fusionar y Separar (0534) mueven un artículo de subcategoría");
  }
  for (const [d, q] of Object.entries(DISP)) if (!puesto[d]) falla(G, DM, 0, `falta el disparador ${d}: ${q}`);
  const ao = u(sinComent(AO)), iP = ao.indexOf("if ((antes?.sub && sub !== antes.sub) || (antes?.tpl && tpl !== antes.tpl)) return no("), iS = ao.indexOf("if (p?.subcategory_id == null) sub = t.sub;");
  if (iP < 0 || iS < 0 || iP < iS) falla(G, AO, 0, "oficioGuardar deja quitar o cambiar el sugerido o la especialidad de un servicio");
  const am = u(sinComent(AM)), dup = am.slice(am.indexOf("export async function platoDuplicar("), am.indexOf("returning id::text", am.indexOf("export async function platoDuplicar(")));
  for (const x of ["template_id", "subcategory_id", "age_min", "in_store_only", "alcohol_class", "alcohol_ml", "restricted"]) if (dup.split(new RegExp(`\\b${x}\\b`)).length !== 3) falla(G, AM, 0, `la copia de un plato pierde ${x}: se quita su control al duplicar`);
  // (4)
  const as = u(sinComent(AS)), pe = as.slice(as.indexOf("export async function plantillaEstado("), as.indexOf("export async function plantillaControl(")), pc = as.slice(as.indexOf("export async function plantillaControl("), as.indexOf("export async function plantillaMover("));
  if (!pe.includes('if (encender && x.control === "abogado" && !s.puede("cat", "encender")) return SIN_ENCENDER(E2);')) falla(G, AS, 0, "encender lo que revisa un abogado ya no pide cat:encender");
  const iE = pc.indexOf('if (!s.puede("cat", "encender")) return SIN_ENCENDER(E2);'), iU = pc.indexOf("update service_templates set control = $2");
  if (iE < 0 || iU < iE || !pc.includes("if (!m) return no(") || !pc.includes('action: "catalogo.sub.plantilla_control"') || !pc.includes("reason: m }")) falla(G, AS, 0, "cambiar el control de un sugerido pide cat:encender, motivo y auditoría");
  // (4) Las reglas por estado y el control de una subcategoría entera: un solo archivo las escribe, y por una sola puerta (cat:encender, motivo, auditoría); el licor nunca entra aquí.
  const PERM = "apps/web/app/admin/acciones-permisos.ts", ap4 = existsSync(PERM) ? u(sinComent(PERM)) : "", puerta = ap4.slice(ap4.indexOf("async function hacer("), ap4.indexOf("export async function reglaAgregar("));
  const iP4 = puerta.indexOf('if (!s || !s.puede("cat", "editar") || !s.puede("cat", "encender")) return no('), iM4 = puerta.indexOf("if (!m) return no("), iT4 = puerta.indexOf("await tx((c) => fn(c, s, E2, m, n))");
  if (iP4 < 0 || iM4 < iP4 || iT4 < iM4 || [...ap4.matchAll(/export async function \w+\([^)]*\)[^{]*\{ return hacer\(motivo, /g)].length !== [...ap4.matchAll(/export async function /g)].length || [...ap4.matchAll(/await auditar\(c, /g)].length < 3 || (ap4.match(/reason: m \}/g) ?? []).length < 3)
    falla(G, PERM, 0, "las reglas por estado y el control de una subcategoría se cambian con cat:encender, motivo y auditoría, por la misma puerta");
  if (!ap4.includes('x !== "licor" && Object.hasOwn(PERMISO_ETIQ, x)') || !ap4.includes("if (!k || k.alcohol) return") || !ap4.includes("if (e && e !== scope) return")) falla(G, PERM, 0, "una regla nueva es de una licencia que existe, que no es de licor y de ese estado");
  // GN · Encender juntos los sugeridos de un permiso: solo los de ESE permiso y ESA categoría (nunca los de abogado), los que la pantalla enseñaba, con su categoría encendida, una regla viva y sin saltarse edad ni forma de cobrar.
  const ge = ap4.slice(ap4.indexOf("export async function grupoEstado("), ap4.indexOf("export async function subControl("));
  for (const [x, que] of [["where subcategory_id = any($1::text[]) and control = 'permiso' and license_need = $2 and status = $3 order by service_templates.id for update", "solo los de ese permiso"], ["if (encender && k.on !== true) return", "con su categoría encendida"],
    ["if (encender && !(await c.query(`select 1 from license_rules where license_class = $1 and status = 'on' limit 1 for share`, [clase])).rowCount) return", "con una regla viva"], ["if (T.length !== vistos) return", "los que la pantalla enseñaba"],
    ["return !x.edad && !!p && (x.mod === \"svc\" ? p.kinds.includes(x.k) : modulos.includes(x.mod));", "sin saltarse edad ni forma de cobrar"], ["where id = any($1::bigint[])`, [van, ", "escribe solo los que pasaron"]])
    if (ge.split(x).length !== 2) falla(G, PERM, 0, `encender juntos los sugeridos de un permiso: ${que}`);
  if ((ap4.match(/update service_templates\b/g) ?? []).length !== 1) falla(G, PERM, 0, "encender juntos los sugeridos de un permiso: escribe solo los que pasaron");
  // Quién enseña o cambia el control en crudo (también apagado): la ficha del Catálogo, Permisos por estado y su acción. Los demás, por la vista.
  const CRUDO = ["apps/web/lib/admin-catalogo.ts", "apps/web/lib/admin-permisos.ts", PERM];
  const todos = []; (function rec(d) { for (const e of readdirSync(d, { withFileTypes: true })) { const f = `${d}/${e.name}`; if (e.isDirectory()) rec(f); else if (/\.tsx?$/.test(f)) todos.push(f); } })("apps/web/app");
  for (const f of [...todos, ...archivos]) if (!CRUDO.includes(f) && /\bsubcategory_controls\b/.test(sinComent(f))) falla(G, f, 0, "lee el control de una subcategoría en crudo: usa subcategorias_controladas (o subcategorias_piden_permiso para las licencias)");
  // Su sitio de antes (subcategory_profiles, 0533) ya no se lee en ninguna parte.
  for (const f of [...todos, ...archivos]) for (const s of plantillas(sinComent(f))) { const al = [...s.matchAll(/\bsubcategory_profiles (?:as )?(\w+)/g)].map((m) => m[1]);
    if (al.some((a) => new RegExp(`\\b${a}\\.(control|license_need|control_at|control_grace_until)\\b`).test(s)) || /\b(control|license_need|control_at|control_grace_until)\b[^`]* from subcategory_profiles where/.test(s) || /update subcategory_profiles set[^`]*\b(control|license_need|control_at|control_grace_until) = /.test(s)) falla(G, f, 0, "lee o escribe el control en subcategory_profiles: desde la 0570 vive en subcategory_controls"); }
  if (!u(ultimaFn("subcategory_profiles_control")).includes("(new.control, new.license_need, new.control_at, new.control_grace_until) is distinct from (old.control, old.license_need, old.control_at, old.control_grace_until)) then raise exception")) falla(G, `${DM}/${C0}`, 0, "las columnas viejas del control vuelven a escribirse: habría dos sitios");
  for (const f of [...todos, ...archivos]) if (f !== PERM && /(insert into|update|delete from) license_rules\b/i.test(sinComent(f))) falla(G, f, 0, "solo app/admin/acciones-permisos.ts escribe las reglas por estado");
  if (!pc.includes('(control === "abogado" && x.control !== "abogado") || !regla ? "off" : x.status')) falla(G, AS, 0, "un sugerido que pasa a abogado se queda encendido");
  if ((as.match(/set[^`]*\bcontrol = /g) ?? []).length !== 1) falla(G, AS, 0, "el control de un sugerido se cambia en un solo sitio: plantillaControl");
  // (5) Lo que revisa un abogado no lo agrega nadie: cada puerta por la que un negocio recibe una subcategoría o un sugerido.
  const PUERTAS = [
    [`${LIB}/catalogo-sub.ts`, "SIN_ABOGADO = (id: string) => `not exists (select 1 from subcategorias_controladas sk where sk.subcategory_id = ${id} and sk.control = 'abogado')`", 1, "la regla"],
    [`${LIB}/catalogo-sub.ts`, 'from unnest($1::text[]) u(id) where ${SIN_ABOGADO("u.id")}', 1, "la lista sin las de abogado"],
    [`${LIB}/onb/alta-catalogo.ts`, 'and ${SIN_ABOGADO("v.id")}', 1, "los sugeridos del alta y del panel"], [`${LIB}/onb/alta-catalogo.ts`, 'and ${SIN_ABOGADO("s.id")}', 1, "las subcategorías del alta"],
    ["apps/web/app/(app)/publica/page.tsx", 'from subcategorias_vivas v where ${SIN_ABOGADO("v.id")}', 1, "las opciones de Publica"], ["apps/web/app/(app)/publica/acciones.ts", 'from subcategorias_vivas v where category_id = $1 and ${SIN_ABOGADO("v.id")}', 1, "lo que Publica guarda"],
    [`${LIB}/oficios.ts`, "plantillasDe(await sinAbogado([...perfiles.keys()]))", 1, "los sugeridos de Auto y Hogar"],
    [AO, "if (sub !== null && (sub !== antes?.sub || tpl !== (antes?.tpl ?? null)) && !(await sinAbogado([sub], c)).length) return no(", 1, "guardar un servicio en el panel"],
    [`${LIB}/admin-especialidades.ts`, 'and not (${SIN_ABOGADO("s.id")})', 1, "la especialidad que pone el equipo"], [`${LIB}/admin-especialidades.ts`, "s.status = 'on' and ${SIN_ABOGADO(\"s.id\")}) or s.id = any($3::text[])", 1, "las opciones del equipo"],
    ["apps/web/app/admin/acciones-negocios.ts", "validarEspecialidades(c, x.cat, subs, x.subs)", 1, "lo que el negocio ya tenía"],
  ];
  for (const [f, x, veces, que] of PUERTAS) if (u(sinComent(f)).split(x).length - 1 !== veces) falla(G, f, 0, `una subcategoría que revisa un abogado se puede agregar: ${que}`);
  for (const f of [...todos, ...archivos]) if (!/\/(catalogo-sub|admin-catalogo|oficios)\.ts$/.test(f) && /\bplantillasDe\(/.test(sinComent(f))) falla(G, f, 0, "una subcategoría que revisa un abogado se puede agregar: plantillasDe se lee por plantillasCat o con sinAbogado");
  // Solo la puerta de (4) escribe o quita el control, y el de abogado lleva su motivo en los dos idiomas.
  const sc = ap4.slice(ap4.indexOf("export async function subControl("));
  if (!sc.includes("if (razon && (razon.es.length < 5 || razon.en.length < 5)) return") || (sc.match(/delete from subcategory_controls/g) ?? []).length !== 1 || (sc.match(/insert into subcategory_controls/g) ?? []).length !== 1 || !sc.includes('action: "catalogo.sub.control"'))
    falla(G, PERM, 0, "el control de una subcategoría se pone y se quita en subControl, con su motivo ES/EN y su auditoría");
  for (const f of [...todos, ...archivos]) if (f !== PERM && /(insert into|update|delete from) subcategory_controls\b/i.test(sinComent(f))) falla(G, f, 0, "solo subControl (app/admin/acciones-permisos.ts) escribe el control de una subcategoría");
  // Lo ya reservado cambia de hora; reservar de nuevo pasa siempre por el control.
  const ci = u(sinComent(`${LIB}/citas.ts`));
  if (!def("DE_LA_OPERACION").includes("`(${op}::bigint is not null and exists (select 1 from operations oc where oc.id = ${op}::bigint and oc.business_id = ${i}.business_id and (${i}.id::text in (oc.details->>'svcId', oc.details->>'item', oc.details->>'item_id') or exists (select 1 from operation_lines ol where ol.operation_id = oc.id and ol.item_id = ${i}.id))))`;")
    || !def("ESTA_EN_LA_CITA").includes("`(${DE_LA_OPERACION(i, op)} and ")) falla(G, VP, 0, "DE_LA_OPERACION solo vale para el artículo de ESA operación de ESE negocio");
  // Las demás propuestas de cambio: [archivo, cuántas lecturas la llevan, los dos (o uno) sitios que pasan la operación, cuántos lectores hay]. Ninguna más.
  for (const [k, n, pasan] of DE_LA_OP) {
    const t = u(sinComent(`${LIB}/${k}`)), usa = (t.match(/\$\{DE_LA_OPERACION\(/g) ?? []).length;
    if (usa !== n || (t.match(/\(\$\{CONTROL_OK\("i"\)\} or \$\{DE_LA_OPERACION\("i", "\$\d"\)\}\)/g) ?? []).length !== n) falla(G, `${LIB}/${k}`, 0, "lo de una operación ya hecha se lee como (CONTROL_OK or DE_LA_OPERACION), y solo donde se propone un cambio");
    for (const x of pasan) if (!t.includes(x)) falla(G, `${LIB}/${k}`, 0, `el negocio no puede proponer otra hora, salida o grupo de una solicitud ya hecha cuando su artículo tiene control: falta «${x}»`);
  }
  if ([["noche-reservas.ts", 2], ["inscripciones.ts", 2], ["visitas-inm.ts", 2], ["viajes.ts", 1]].some(([k, n]) => (u(sinComent(`${LIB}/${k}`)).match(/\b(?:servicio|itemDe|salidasDe)\([^;]*?, o\.id\)/g) ?? []).length !== n)) falla(G, `${LIB}/noche-reservas.ts`, 0, "pedir de nuevo no lleva una operación: solo las propuestas de cambio pasan o.id");
  for (const f of [...todos, ...archivos]) if (f !== VP && !DE_LA_OP.some(([k]) => f === `${LIB}/${k}`) && /DE_LA_OPERACION/.test(sinComent(f))) falla(G, f, 0, "DE_LA_OPERACION se salta el control: solo en los motores contados en DE_LA_OP");
  if ((ci.match(/\$\{ESTA_EN_LA_CITA\(/g) ?? []).length !== 1 || !ci.includes('(${SERVICIO_BELLEZA("i")} or ${ESTA_EN_LA_CITA("i", "$2")})') || !ci.includes("servicios(c, x, G, sinOp ?? null)")
    || [...todos, ...archivos].some((f) => f !== VP && f !== `${LIB}/citas.ts` && /ESTA_EN_LA_CITA/.test(sinComent(f))))
    falla(G, `${LIB}/citas.ts`, 0, "ESTA_EN_LA_CITA solo deja mover de hora lo que ya está en esa cita: reservar pasa por SERVICIO_BELLEZA");
  // Qué licencias se ofrecen a una categoría lo dice license_kind_categories: una que solo cumple un permiso no sale a quien no la necesita.
  for (const f of [...todos, ...archivos]) for (const s of plantillas(sinComent(f))) if (/\blicense_kinds\b/.test(s) && !/\bfrom licenses l join license_kinds\b/.test(s) && /\bk\.category_id\b|from license_kinds where category_id/.test(s)) falla(G, f, 0, "ofrece licencias por license_kinds.category_id: usa license_kind_categories");
}
/* Motores que llevan el servicio a la dirección del cliente → cuántas veces preguntan por su estado. */
// Los motores que, al proponer un cambio de una operación ya hecha, vuelven a leer su artículo.
const DE_LA_OP = [["noche-reservas.ts", 1, ["await servicio(c, negocio, String(o.det.item), o.id)", "await servicio(db(), negocio, String(o.det.item), o.id)"]],
  ["inscripciones.ts", 1, ["await servicio(c, negocio, String(o.det.item_id), o.id)", "await servicio(db(), negocio, String(o.det.item_id), o.id)"]],
  ["visitas-inm.ts", 3, ["await itemDe(c, x, String(o.det.item_id), o.id)", "await itemDe(db(), x, String(o.det.item_id), o.id)"]], ["transporte.ts", 1, []], ["viajes.ts", 0, ["await salidasDe(negocio, ymd, db(), o.id)"]]];
const A_DOMICILIO = { "visitas.ts": 1, "solicitudes.ts": 5, "fiestas-reservas.ts": 1, "viajes.ts": 1 };
/* Novedades: lo que es del dueño o de quien ya la vio (no enseña el artículo). Un trozo exacto de la consulta. */
const NOV_SIN = {
  "traduccion.ts": ["from post_comments"], "hoy.ts": ["where p.business_id = $1 and p.status = 'live'"],
  "novedades.ts": ["insert into post_views", "case when post_en_hoy(p) then greatest("],
};
