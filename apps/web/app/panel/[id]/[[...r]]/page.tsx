import { notFound, redirect } from "next/navigation";
import { conBusqueda } from "@/lib/busqueda";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { editorDe } from "@/lib/modulos-editor";
import { SinAcceso } from "../../SinAcceso";
import { menuPanel } from "@/lib/menu";
import { comboPanel } from "@/lib/combos";
import { verCarta } from "@/lib/carta-foto";
import * as SC from "@/lib/sin-cobros";
import { ajustesPedidos, pedidoNegocio, pedidosHoy, pedidosLista, quedaDelPedido, sinLoDeCobros, type FiltroPed } from "@/lib/pedidos";
import type { PedPanel } from "../../Pedidos";
import { mesaDetalle, mesasPanel, mesasPendientes, rsvAjustes, type FiltroMesa } from "@/lib/reservas";
import { citaPanel, citasLista, citasVivas, type FiltroCita } from "@/lib/citas-panel";
import { salidasNegocio } from "@/lib/citas-negocio";
import { repararEstimados } from "@/lib/estimados";
import { pausaDe } from "@/lib/urgencia-reclamo";
import { emergenciasPanel, solicitudPanel, solicitudesPanel, solicitudesRespondidas } from "@/lib/solicitudes";
import { planesNegocio } from "@/lib/planes";
import { rentaPanel, rentasNegocio } from "@/lib/rentas";
import { apartadoPanel, apartadosNegocio } from "@/lib/apartados";
import { oficiosPanel, rubroDe } from "@/lib/oficios";
import { ayudaCitaPanel, ayudasCitasNegocio } from "@/lib/ayuda-cita";
import { enRevisionDelEquipo } from "@/lib/ayuda-estafa";
import { garantiaDeAntes, notaGarantia } from "@/lib/garantia-reclamo";
import { pedidosPendientes } from "@/lib/pedidos";
import { ayudaPanel, ayudasNegocio } from "@/lib/ayuda";
import { avisoCancelaciones } from "@/lib/cancelaciones-aviso";
import type { RsvPanel } from "../../Reservas";
import { panelEnVivo } from "@/lib/panel-vivo";
import { accesoPanel, accesoPanelSoloLectura, datosPanel, primeraSeccion, puedeParte } from "@/lib/panel";
import { marcarSoloLectura, sinTextoDePersonas } from "@/lib/vista-equipo";
import { auditar } from "@/lib/admin";
import { resenaPanel, resenasPanel, resenasSinResponder, type FiltroPanel } from "@/lib/resenas";
import type { ResPanel } from "../../ResenasPanel";
import { eventosNovedad, itemsNovedad, novedadPanel, novedadesPanel, vacantesNovedad } from "@/lib/novedades";
import type { NovData } from "../../NovedadesPanel";
import type { CupData } from "../../CuponesPanel";
import { cuponesNegocio } from "@/lib/cupones";
import { horarioVac, solicitudesNuevas, vacantePanel, vacantesPanel, verSolicitud } from "@/lib/jobs";
import { db, tx } from "@/lib/db";
import { qAcceso } from "@/lib/acceso-db";
import { actualizarCuenta, cobrosPanel } from "@/lib/cobros";
import { corteDe, repartidoresDe } from "@/lib/repartidor";
import { cobrosIndependientes, enviosEncendido, enviosPanel, extrasDelEnvio } from "@/lib/envios-buscar";
import { busquedaVivo, sinRepartidorDe } from "@/lib/envios-panel";
import { terminosDeRepartidor } from "@/lib/repartidor-terminos";
import { envioDelNegocio } from "@/lib/reparto-envios";
import type { EnvPanel } from "../../Envios";
import type { JobsData } from "../../JobsPanel";
import { Panel, type Ruta, type TraspPanel } from "../../Panel";
import type { MsjPanel } from "../../MensajesPanel";
import { conversacionNegocio, hilosNegocio, puedeEscribirle } from "@/lib/mensajes";
import { serviciosPanel } from "@/lib/servicios";
import { herramientaRetail, rubroRetail } from "@/lib/retail";
import { faltaAceptar } from "@/lib/legal";
import { articulosRentaPanel } from "@/lib/rentas";
import { HojaTerminos } from "../../../(app)/HojaTerminos";
import { llave } from "@/lib/llaves-proveedores";
import { panelLimpio } from "@/lib/panel-limpio";
import { menuDelPanel, mueveFunciones } from "@/lib/panel-menu";
import { ENTORNO } from "@/lib/entorno";

/* /panel/{negocio} = Tu página · /panel/{negocio}/hoy = Hoy · /panel/{negocio}/pagina/{apartado} = un apartado de
   Tu página · ?det= abre el detalle (columna en escritorio, pantalla en el teléfono). El servidor decide quién entra.
   9n-23 · ?equipo=1 = «Panel del dueño» desde el Super Admin (Negocio 360°): alguien del equipo con neg:ver lo ve en SOLO LECTURA (accesoPanelSoloLectura,
   solo aquí), con el aviso arriba y cada sección que abre en la auditoría. Las acciones siguen con accesoPanel: lo que se intente guardar, el
   servidor lo rechaza. Nada de lo que se lee aquí marca, cobra ni abre lo privado (lib/vista-equipo.ts). */
/* 28 dic (LU) · Panel nuevo (interruptor panel.limpio): las pantallas propias de cada función, dentro de «Hoy y pedidos». */
const SUB_FUNCION = new Set(["pedidos", "citas", "reservaciones", "cotizaciones"]);
const SUBS = new Set(["hor", "fotos", "about", "equipo", "ver", "lic", "conf", "resenas", "nov", "cup", "dir"]);   // 9m · «dir»: Dirección y mapa
const DET = /^(stf:(new|[0-9a-f-]{36})|per:[0-9a-f-]{36}|lcp:[0-9a-f-]{36}|(item|mcat|mgrp):(new|\d{1,18})|combo:[1-9]\d{0,17}|carta|ped:\d{1,12}|enc:\d{1,18}|apr|rsv:R-\d{1,10}|rev:\d{1,18}|nov:(new|(edit|dup):\d{1,18}|\d{1,18})|cup:(new|edit:\d{1,18})|vac:(new|(edit|dup):\d{1,18}|\d{1,18})|vap:\d{1,18}|msg:\d{1,18}|svc:(new|new:extra|\d{1,18})|svm|esp:(lista|\d{1,18})|of:(new|new:\d{1,18}|sug:\d{1,18}|\d{1,18})|cita:C-\d{1,10}|mia:C-\d{1,10}|noche:N-\d{1,10}|insc:I-\d{1,10}|vis:D-\d{1,10}|grp:(new|list):\d{1,18}|fe:((hor|fecha|ayu|pais):new|fin|video|vel:(new|[0-9a-f-]{36}(:(datos|permiso|cancelar|fecha:(new|\d{1,18})))?))|inm:(new|\d{1,18})|auto:(new|\d{1,18})|sol:[PQEZ]-\d{1,10}|renta:T-\d{1,10}|art:(new|\d{1,18})|apt:A-\d{1,10}|merc:M-\d{1,10}|fiesta:F-\d{1,10}|evp:(aj|EP-\d{1,10})|env:E-\d{1,12}|envsr|rep:\d{1,18}|viaje:V-\d{1,10}|salida:\d{1,18}|evt:(new(:[a-z]{2,12})?|(edit|pat):\d{1,18}|\d{1,18}(@\d{1,18})?)|door:\d{1,18}@\d{1,18}(\.(reglas|vivo|historial|mesas|cierre))?)$/;
const FILTROS = new Set(["all", "pend", "cur", "done", "no"]);
/* PERM · Cada detalle (?det=) es de UNA parte del panel: sin ella no se abre ni se lee nada para él, venga de la sección que venga (guardián
   panelPartesSinFuga: cada prefijo de DET está aquí). «evp:aj» (los ajustes del evento privado) es de Lo que vendes; «evp:EP-…», de Hoy y pedidos. */
const DET_PARTE: Record<string, string> = {
  stf: "team", per: "team", lcp: "page", rev: "page", nov: "page", cup: "page",
  item: "cat", combo: "cat", carta: "cat", enc: "cat", mcat: "cat", mgrp: "cat", svc: "cat", svm: "cat", esp: "cat", grp: "cat", fe: "cat", inm: "cat", auto: "cat", of: "cat", art: "cat", vac: "cat", vap: "cat", "evp:aj": "cat",
  apr: "ord", ped: "ord", rsv: "ord", cita: "ord", noche: "ord", insc: "ord", vis: "ord", sol: "ord", renta: "ord", apt: "ord", merc: "ord", fiesta: "ord", viaje: "ord", salida: "ord", evp: "ord",
  msg: "msg", mia: "own", rep: "dlv", env: "dlv", envsr: "dlv", evt: "evt", door: "evt",
};

/* S-99 · Las partes que abre el equipo en un negocio reservado, y las pantallas de «Lo que vendes» que traen personas. */
const PARTES_RESERVADO = ["page", "cat"] as const;
const SUB_CON_PERSONAS = new Set(["pedidos", "reservaciones", "jobs", "inscripciones", "visitas", "encargos", "otrodia", "puestos", "fogon", "pasteles", "semana", "paradas"]);

/* AUT-60 · Direcciones que llevaban avisos ya mandados y que el panel nunca tuvo: siguen abriendo lo suyo. */
const VIEJAS: Readonly<Record<string, string>> = { resenas: "pagina/resenas", equipo: "pagina/equipo", menu: "vendes/menu", dlv: "entrega" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string; r?: string[] }>; searchParams: Promise<{ puesto?: string; det?: string; op?: string; f?: string; q?: string; b?: string; antes?: string; t?: string; vuelta?: string; equipo?: string; h?: string; m?: string; l?: string; p?: string; venta?: string; de?: string; dia?: string; ver?: string; rango?: string }> }) {
  const [{ id, r = [] }, sp0, lang, u, lim] = await Promise.all([params, searchParams, idioma(), yo(), panelLimpio()]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent(`/panel/${id}${r.length ? `/${r.join("/")}` : ""}`)}`);
  const sp: typeof sp0 = conBusqueda(`/panel/${encodeURIComponent(id)}${r.length ? `/${r.join("/")}` : ""}`, sp0, u.id); // S-75 · lo buscado llega en su llave (?b=)
  let ruta: Ruta;
  // 28 dic (LU) · Panel nuevo. Las direcciones propias (/pagina, /agregar, /hoy/{función}) con el interruptor apagado llevan a la pantalla de siempre, con toda su consulta. La raíz
  // entra como «Más» (la abre todo miembro) y, con el acceso ya mirado, va a la primera de SU menú (lib/panel-menu.ts).
  const resto = () => { const q = new URLSearchParams(Object.entries(sp0).filter((e): e is [string, string] => typeof e[1] === "string")).toString(); return q ? `?${q}` : ""; };
  const raiz = lim && r.length === 0, agregar = r.length === 1 && r[0] === "agregar", funcion = r.length === 2 && r[0] === "hoy" && SUB_FUNCION.has(r[1]!);
  if (!lim && (agregar || funcion || (r.length === 1 && r[0] === "pagina"))) redirect(`/panel/${encodeURIComponent(id)}${agregar ? "/vendes" : funcion ? "/hoy" : ""}${resto()}`);
  if (raiz || agregar) ruta = { sec: "mas", sub: agregar ? "agregar" : null, det: null };
  else if (funcion) ruta = { sec: "hoy", sub: r[1]!, det: null };
  else if (r.length === 1 && r[0] === "pagina") ruta = { sec: "pag", sub: null, det: null };
  else if (r.length === 0) ruta = { sec: "pag", sub: null, det: null };
  else if (r.length === 1 && r[0] === "hoy") ruta = { sec: "hoy", sub: null, det: null };
  else if (r.length === 1 && r[0] === "encargos") ruta = { sec: "hoy", sub: "encargos", det: null }; // P-2 · la agenda (Hoy y pedidos)
  else if (r.length === 1 && r[0] === "otro-dia") ruta = { sec: "hoy", sub: "otrodia", det: null }; // F-1 · los pedidos para otro día, por fecha
  else if (r[0] === "fogon" && (r.length === 1 || (r.length === 2 && r[1] === "nuevo") || (r.length === 3 && /^\d{1,18}$/.test(r[1]!) && ["cocinar", "recoge", "cancelar", "avisar", "mano", "cambiar"].includes(r[2]!)))) ruta = { sec: "hoy", sub: "fogon", det: null }; // F-3 · el Fogón (Hoy y pedidos)
  else if (r[0] === "pasteles" && r[1] === "ajustes" && (r.length === 2 || (r.length === 3 && /^(nuevo|\d{1,18})$/.test(r[2]!)))) ruta = { sec: "mod", sub: "pasteles", det: null }; // C-7c · lo que se ofrece: el menú
  else if (r[0] === "pasteles" && (r.length === 1 || (/^[0-9a-f-]{36}$/.test(r[1]!) && (r.length === 2 || (r.length === 3 && r[2] === "no"))))) ruta = { sec: "hoy", sub: "pasteles", det: null }; // C-7c · los pedidos de precio (Hoy y pedidos)
  else if (r[0] === "semana" && r[1] === "ajustes" && (r.length === 2 || (r.length === 3 && /^\d{1,18}$/.test(r[2]!)))) ruta = { sec: "mod", sub: "semana", det: null }; // C-10 · la oferta: el menú
  else if (r[0] === "semana" && (r.length === 1 || (/^\d{1,18}$/.test(r[1]!) && (r.length === 2 || (r.length === 3 && r[2] === "no"))))) ruta = { sec: "hoy", sub: "semana", det: null }; // C-10 · las semanas (Hoy y pedidos)
  else if (r[0] === "paradas" && (r.length === 1 || (r.length === 2 && (r[1] === "nueva" || /^\d{1,18}$/.test(r[1]!))) || (r.length === 3 && /^\d{1,18}$/.test(r[1]!) && ["mover", "cancelar", "irse"].includes(r[2]!)))) ruta = { sec: "hoy", sub: "paradas", det: null }; // C-9 · las paradas de un camión (Hoy y pedidos)
  else if (r.length === 1 && r[0] === "puestos") ruta = { sec: "mod", sub: "puestos", det: null }; // P-3 · puestos del mercado de agricultores (?puesto=)
  else if (r.length === 1 && r[0] === "clientes") ruta = { sec: "cli", sub: null, det: null };
  else if (r.length === 1 && r[0] === "citas") ruta = { sec: "citas", sub: null, det: null }; // E-6 · Mis citas
  else if (r.length === 1 && r[0] === "mensajes") ruta = { sec: "msg", sub: null, det: null };
  else if (r.length === 2 && r[0] === "pagina" && SUBS.has(r[1]!)) ruta = { sec: "pag", sub: r[1]!, det: null };
  else if (r.length === 1 && r[0] === "vendes") ruta = { sec: "mod", sub: null, det: null, ...(lim && sp.ver === "renta" ? { ver: "renta" as const } : {}) };
  else if (r.length === 1 && r[0] === "entrega") ruta = { sec: "dlv", sub: null, det: null };
  else if (r.length === 1 && r[0] === "envios") ruta = { sec: "env", sub: null, det: null };
  else if (r.length === 2 && r[0] === "envios" && r[1] === "cobros") ruta = { sec: "env", sub: "cobros", det: null };
  else if (r.length === 2 && r[0] === "hoy" && r[1] === "puestos") ruta = { sec: "hoy", sub: "puestos", det: null };
  else if (r.length === 1 && r[0] === "mas") ruta = { sec: "mas", sub: null, det: null };
  else if (r.length === 1 && r[0] === "compa") ruta = { sec: "cpa", sub: null, det: null };
  else if (r.length === 1 && r[0] === "eventos") ruta = { sec: "evt", sub: null, det: null };
  else if (r.length === 1 && r[0] === "cobros") ruta = { sec: "pay", sub: null, det: null };
  else if (r.length === 2 && r[0] === "cobros" && (r[1] === "cierre" || r[1] === "informes")) ruta = { sec: "pay", sub: r[1], det: null }; // Comida · Cierre del día e Informes
  else if (r.length === 2 && r[0] === "cobros" && r[1] === "plan") ruta = { sec: "pay", sub: "plan", det: null };
  else if (r.length === 2 && r[0] === "cobros" && r[1] === "patrocinio") ruta = { sec: "pay", sub: "patrocinio", det: null };   // C-002
  else if (r.length === 2 && r[0] === "vendes" && (r[1] === "menu" || r[1] === "pedidos" || r[1] === "reservaciones" || r[1] === "jobs" || r[1] === "servicios" || r[1] === "citas" || r[1] === "sillas" || r[1] === "herramienta" || r[1] === "productos" || r[1] === "inscripciones" || r[1] === "propiedades" || r[1] === "inventario" || r[1] === "visitas" || r[1] === "encargos" || r[1] === "actividad")) ruta = { sec: "mod", sub: r[1], det: null };
  else if (r.length === 1 && Object.hasOwn(VIEJAS, r[0]!)) redirect(`/panel/${encodeURIComponent(id)}/${VIEJAS[r[0]!]}${sp.equipo === "1" ? "?equipo=1" : ""}`);
  else notFound();
  if (typeof sp.det === "string" && DET.test(sp.det)) ruta.det = sp.det;
  // Comida, panel nuevo: «Clientes» (cli) no viene con «Hoy y pedidos». Quien la tiene sin «ord» entra como «Más» (la abre todo miembro, como la raíz) y, ya mirado el acceso, vuelve a
  // Clientes: ve sus fichas y ninguna solicitud. Sin «cli», o con el interruptor apagado en su ciudad, la dirección pide «ord» como siempre.
  const cliAcc = lim && ruta.sec === "cli" ? await accesoPanel(id, "cli") : null;
  const hayCli = !!cliAcc && !!(await qAcceso<{ si: number }>({ negocio: cliAcc.negocio.id }, `select 1 as si from businesses b where b.id = $1 and b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.clientes', b.city_id) and atiende_clientes(b.id, $2::uuid)`, [cliAcc.negocio.id, cliAcc.yo.id])).rows[0];
  const fichasSolo = hayCli && !puedeParte(cliAcc!.partes, "ord");
  if (fichasSolo) ruta.sec = "mas";
  const dueno = await accesoPanel(id, ruta.sec === "hoy" || ruta.sec === "cli" ? "ord" : ruta.sec === "citas" ? "own" : ruta.sec === "msg" ? "msg" : ruta.sec === "mod" ? "cat" : ruta.sec === "dlv" || ruta.sec === "env" ? "dlv" : ruta.sec === "pay" ? "pay" : ruta.sec === "evt" ? "evt" : ruta.sec === "mas" || ruta.sec === "cpa" ? undefined : ruta.sub === "equipo" ? "team" : "page"); // E-2 · Equipo es su propia parte
  // P-3 · Puestos es de «Lo que vendes»; quien solo tiene «Hoy y pedidos» (y sigue el aviso de un apartado) va a la misma pantalla por /hoy/puestos.
  if (!dueno && ruta.sec === "mod" && ruta.sub === "puestos" && (await accesoPanel(id, "ord"))) redirect(`/panel/${id}/hoy/puestos${typeof sp.puesto === "string" ? `?puesto=${encodeURIComponent(sp.puesto)}` : ""}`);
  if (!dueno && ruta.sec === "mod" && ruta.sub === "pasteles" && (await accesoPanel(id, "ord"))) redirect(`/panel/${id}/pasteles`); // C-7c · quien contesta precios sin llevar el menú
  if (!dueno && ruta.sec === "mod" && ruta.sub === "semana" && (await accesoPanel(id, "ord"))) redirect(`/panel/${id}/semana${r[2] ? `/${r[2]}` : ""}`); // C-10
  // 9n-23 · «Panel del dueño»: solo si no es del negocio, viene con ?equipo=1 y es del equipo con neg:ver (dentro de las ciudades de su rol).
  const equipo = !dueno && sp.equipo === "1" ? await accesoPanelSoloLectura(id) : null;
  const acc = dueno ?? equipo;
  if (!acc) {
    // PERM · Aterrizaje: quien es del equipo con acceso parcial y entra a /panel/{negocio} (o a Hoy, la pantalla de inicio de la app Negocios) sin
    // esa parte va a la primera sección que SÍ puede abrir (Mensajes, Lo que vendes…), no a «Sin acceso». Las demás rutas siguen negadas.
    if (sp.equipo !== "1" && (r.length === 0 || (r.length === 1 && (r[0] === "hoy" || r[0] === "citas")))) {
      const miembro = await accesoPanel(id);
      const s = miembro ? await primeraSeccion(miembro) : null;
      if (miembro && s !== null && s !== (r.length ? `/${r[0]}` : "")) redirect(`/panel/${miembro.negocio.id}${s}${ruta.det ? `?det=${encodeURIComponent(ruta.det)}` : ""}`);
    }
    const suyo = sp.equipo === "1" ? null : await accesoPanel(id, ""), va = suyo ? await primeraSeccion(suyo) : null;
    return <SinAcceso es={lang === "es"} equipo={!!suyo} ir={suyo && va !== null ? `/panel/${suyo.negocio.id}${va}` : null} />;
  }
  if (raiz) redirect(`/panel/${acc.negocio.id}${await primeraSeccion(acc)}${resto()}`);
  if (agregar && !mueveFunciones(acc)) redirect(`/panel/${acc.negocio.id}/mas${equipo ? "?equipo=1" : ""}`); // la vista del equipo y quien no lleva ninguna función
  // Seguridad · S-99 · Un negocio reservado en la vista del equipo abre solo su página y lo que vende: nada que diga una persona. Se decide aquí, por las partes, antes de leer
  // nada: sin «ord», «msg», «evt», «dlv» ni «pay» no se consulta ninguna cita, pedido, inscripción, visita, mensaje, evento ni cobro.
  let tapado = false;
  if (equipo?.negocio.reservado) {
    equipo.partes = [...PARTES_RESERVADO];
    const d0 = ruta.det?.split(":")[0] ?? "", dp = DET_PARTE[d0];
    tapado = !(["pag", "mas", "cpa"].includes(ruta.sec) || (ruta.sec === "mod" && !SUB_CON_PERSONAS.has(ruta.sub ?? ""))) || (!!dp && !puedeParte(equipo.partes, dp)) || d0 === "vap" || d0 === "vac";
  }
  // PERM · Hoy y Clientes son de quien VENDE (la barra no los enseña si el negocio no vende): un miembro con «Hoy y pedidos» de un negocio que no
  // vende y escribe /hoy o /clientes a mano va a su primera sección (primeraSeccion mira lo mismo), no a una pantalla vacía.
  if (dueno && ruta.sec === "citas" && puedeParte(acc.partes, "ord")) redirect(`/panel/${dueno.negocio.id}/hoy`); // quien ve todas las ve en Hoy
  if (dueno && (ruta.sec === "hoy" || ruta.sec === "cli") && !puedeParte(acc.partes, "page")) { const s = await primeraSeccion(dueno); if (s !== "/hoy") redirect(`/panel/${dueno.negocio.id}${s}`); }
  if (ruta.det) { const p = DET_PARTE[ruta.det === "evp:aj" ? "evp:aj" : ruta.det.split(":")[0]!]; if (!p || !puedeParte(acc.partes, p)) ruta.det = null; }
  if (equipo) {
    // Desde aquí, esta petición es de solo lectura: lo que se lee no marca, no cobra y no abre lo cifrado (lib/vista-equipo.ts).
    marcarSoloLectura();
    // Cada sección que abre queda en la auditoría (la ve el 360° del negocio). La misma sección por la misma persona, una vez cada 10 minutos (volver
    // a pintarla tras un intento rechazado no llena el historial).
    const sec = `${ruta.sec}${ruta.sub ? `/${ruta.sub}` : ""}`, det = ruta.det ?? "", neg = equipo.negocio;
    await tx(async (c) => {
      const ya = (await c.query(`select 1 from audit_entries where target_kind = 'business' and target_id = $1 and at > now() - interval '10 minutes' and action = 'negocio.ver_panel'
                                    and actor_id = $2 and after->>'seccion' = $3 and coalesce(after->>'detalle', '') = $4 limit 1`, [neg.id, equipo.yo.id, sec, det])).rowCount;
      if (!ya) await auditar(c, { actor: equipo.yo.id, action: "negocio.ver_panel", targetKind: "business", targetId: neg.id, city: neg.city_id, after: { seccion: sec, detalle: det || null, estado: neg.status }, reason: "Panel del dueño (solo lectura)" });
    });
  }
  if (tapado) {
    const es = lang === "es";
    return (
      <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center gap-2 px-5">
        <span className="font-mono text-[10px] font-extrabold tracking-[0.12em] text-text-muted">{es ? "RESERVADO" : "PRIVATE"}</span>
        <h1 className="font-display text-[24px] font-extrabold tracking-[-0.04em]">{es ? "Esta parte es reservada" : "This part is private"}</h1>
        <p className="text-[13.5px] text-text-2">{es ? "Lo que las personas piden en este negocio no sale en esta vista. Si hace falta para un caso, se abre desde el caso, con motivo." : "What people request at this business does not show in this view. If a case needs it, open it from the case, with a reason."}</p>
        <a href={`/admin/negocios/${acc.negocio.id}`} className="text-[13.5px] font-bold underline">{es ? "Volver al negocio" : "Back to the business"}</a>
      </main>
    );
  }
  const d = await datosPanel(acc, lang);
  if (!d) notFound();
  if (fichasSolo) ruta.sec = "cli";
  // 9u-2 (2) · Lo que To'Latino escribió sobre la página viaja solo a la pantalla que lo pinta: el motivo de ocultarla, suspenderla o cerrarla
  // y el del cierre temporal, a Hoy y a Tu página (avisosAdmin); las notas de las fotos que quitó, a Fotos y portada. En las demás secciones
  // (Mensajes, Lo que vendes, Cobros, Más…) no llegan al navegador (guardián notaInternaFueraDelArchivo; prueba nota9u2).
  if (!(ruta.sec === "hoy" || (ruta.sec === "pag" && !ruta.sub))) d.adm = { ...d.adm, reason: null, tempReason: null };
  if (!(ruta.sec === "pag" && ruta.sub === "fotos")) d.adm = { ...d.adm, fotos: [] };
  // 9u-2 (3) · Lo mismo con lo que el Panel guarda por sección y otras no pintan: el motivo de la pausa de Cotizaciones solo viaja a Lo que vendes ›
  // Servicios (serviciosBloques / oficiosBloques); el de la pausa de Staff y quién quitó To’Latino del equipo, a Tu página › Equipo y a la hoja de cada
  // persona (?det=stf:…); la nota del sello, a Tu página › Verificación. En las demás secciones llegan vacíos (guardián notaInternaFueraDelArchivo; nota9u2).
  if (!(ruta.sec === "mod" && ruta.sub === "servicios")) d.pausas = { ...d.pausas, cot: null };
  if (!(ruta.sec === "pag" && ruta.sub === "equipo")) d.pausas = { ...d.pausas, staff: null };
  if (acc.kind === "owner" && ruta.det?.startsWith("per:")) { const mid = ruta.det.slice(4), h = await (await import("@/lib/equipo-permisos")).cambiosDePartes(acc.negocio.id, mid); d.equipo = d.equipo.map((m) => (m.id === mid ? { ...m, cambios: h } : m)); } // JT · quién le cambió qué, solo al dueño
  if (!(ruta.sec === "pag" && ruta.sub === "equipo") && !ruta.det?.startsWith("stf:")) d.equipo = d.equipo.map((m) => ({ ...m, hidden: null }));
  if (!(ruta.sec === "pag" && ruta.sub === "ver")) d.ver = { ...d.ver, selloNote: null };
  // IV (POR-7) · «Cobros con tarjeta» es de todo negocio que cobra algo en la app (lib/cobros-modulos.ts) o que ya tiene cuenta (su historia no se esconde).
  // El que no cobra nada abre directo «Tu plan».
  if (ruta.sec === "pay" && !ruta.sub && !d.cobro.aplica && !d.cobro.tiene) ruta.sub = "plan";
  // Lo que vendes · Menú (Comida): el menú del negocio, calculado en el servidor.
  // La clase (menú o productos) sale de la única lista de editores (lib/modulos-editor.ts): la misma que usan el alta, los sugeridos y el Super Admin.
  const editor = editorDe(d.cat), menu = ruta.sec === "mod" && editor ? await menuPanel(d.id, editor) : undefined;
  // S-148 · Lo del cobro solo viaja a quien lleva Cobros (lib/sin-cobros.ts).
  const cobraPanel = acc.partes.includes("all") || acc.partes.includes("pay"), sinCob = <X, R>(x: X, f: (y: NonNullable<X>) => R): X | R => (x && !cobraPanel ? f(x) : x);
  const detPlato = /^(?:item|combo):([1-9]\d{0,17})$/.exec(ruta.det ?? "")?.[1];
  // C-6 · Si la lectura de la carta no se puede mirar, el menú se abre igual.
  if (menu?.mod === "menu" && dueno && !acc.soloVer) { const v = await verCarta(acc.negocio).catch(() => null); menu.carta = !!v && (v.on || v.lectura?.estado === "leyendo" || v.lectura?.estado === "lista"); }
  if (menu?.completo && menu.mod === "menu" && detPlato) menu.combo = await comboPanel(db(), d.id, detPlato);
  // E-6 · Mis citas: solo las que atiende quien mira, por su único lector (lib/citas-quien.ts).
  const mias = ruta.sec === "citas" && dueno ? await (async () => { const Q = await import("@/lib/citas-quien"), L = await Q.misCitas(d.id, acc.yo.id);
    return { ...L, det: ruta.det?.startsWith("mia:") ? await Q.miCita(d.id, acc.yo.id, ruta.det.slice(4)) : undefined }; })() : undefined;
  if (ruta.det?.startsWith("mia:") && !mias) ruta.det = null;
  // Pedidos (Comida): lo que pide cada sección, y el detalle solo con acceso a «Hoy y pedidos».
  const food = d.cat === "NEG-FOOD", ord = acc.partes.includes("all") || acc.partes.includes("ord");
  if ((ruta.det?.startsWith("ped:") || ruta.det?.startsWith("rsv:")) && !(food && ord)) ruta.det = null;
  if (ruta.det?.startsWith("enc:") && !(food && ruta.sec === "mod")) ruta.det = null;
  if (ruta.det === "apr" && !(food && ord && (ruta.sec === "hoy" || ruta.sec === "mod"))) ruta.det = null;
  if (ruta.sec === "pay" && (ruta.sub === "cierre" || ruta.sub === "informes") && !(lim && food)) redirect(`/panel/${d.id}/cobros${resto()}`);
  if (ruta.sub === "otrodia" && !food) redirect(`/panel/${d.id}/hoy`);
  if ((ruta.sub === "fogon" || ruta.sub === "pasteles" || ruta.sub === "semana" || ruta.sub === "paradas") && !food) redirect(`/panel/${d.id}/hoy`);
  if (ruta.sub === "encargos" && !food) redirect(`/panel/${d.id}${ruta.sec === "hoy" ? "/hoy" : "/vendes"}`);
  const f = (FILTROS.has(sp.f ?? "") ? sp.f : "all") as FiltroPed, q = typeof sp.q === "string" ? sp.q.slice(0, 40) : "";
  const ped: PedPanel | undefined = food ? {
    // PERM · Lo que trae pedidosHoy (nombres, montos) es de «Hoy y pedidos»: Lo que vendes › Pedidos (que pide «cat») solo lo recibe con «ord».
    hoy: ord && (ruta.sec === "hoy" || (ruta.sec === "mod" && ruta.sub === "pedidos")) ? await pedidosHoy(d.id, ruta.sec === "hoy" ? { persona: acc.soloVer ? null : acc.yo.id, h: sp.h, q, modo: sp.m, quien: sp.l, prog: sp.p === "1", antes: typeof sp.antes === "string" ? sp.antes : null, vivos: lim } : {}) : undefined,
    vivos: ord && ruta.sec === "hoy" && d.st.closedToday ? await (await import("@/lib/cerrar-hoy")).vivosDeHoy(d.id) : undefined, // C-4a
    lista: ord && ruta.sec === "cli" && sp.t !== "rsv" ? await pedidosLista(d.id, f, q, typeof sp.antes === "string" ? sp.antes : null) : undefined, f, q,
    det: ruta.det?.startsWith("ped:") ? await pedidoNegocio(d.id, ruta.det.slice(4), !!acc.soloVer).then((x) => (x && !puedeParte(acc.partes, "pay") ? sinLoDeCobros(x) : x)) : undefined,
    queda: lim && ruta.det?.startsWith("ped:") && ord && cobraPanel ? await quedaDelPedido(d.id, ruta.det.slice(4)) : undefined, // 28 dic (LU) · la comisión y lo que queda, solo a quien lleva Cobros
    aj: ruta.sec === "mod" || ruta.sec === "dlv" ? await ajustesPedidos(d.id) : undefined,
    drv: ruta.sec === "dlv" ? await (await import("@/lib/drive-panel")).driveAjustes(d.id) : undefined, // 9dd-6 · DoorDash de respaldo (null con «reparto.drive» apagado)
    ayuda: ruta.det?.startsWith("ped:") && ord ? sinCob(await ayudaPanel(d.id, ruta.det.slice(4)), SC.ayudaSinCobros) : undefined,
    ayudas: ruta.sec === "hoy" && ord ? await ayudasNegocio(d.id) : undefined,
    alergia: ruta.det?.startsWith("ped:") && ord && !acc.soloVer ? await (await import("@/lib/alergia-pedido")).peticionDePedido(ruta.det.slice(4), { negocio: d.id, persona: acc.yo.id }) : undefined,
    pausa: ruta.sec === "hoy" ? (await db().query<{ p: string }>(`select pause_until as p from menu_settings where business_id = $1 and pause_until > now()`, [d.id])).rows[0]?.p ?? null : undefined, puedePausa: puedeParte(acc.partes, "cat") && !acc.soloVer,
    cx: ruta.sec === "hoy" && ord ? await avisoCancelaciones(d.id) : undefined, // BZ · el aviso de la tasa de cancelaciones (solo con «Hoy y pedidos»)
  } : undefined;
  // Comida en el panel nuevo: la cocina (solo quien atiende pedidos), las estaciones y el tope (quien lleva Lo que vendes) y si este pedido tiene ticket.
  const comida = lim && food ? await (async () => {
    const C = await import("@/lib/cocina-panel"), K = await import("@/lib/cocina-estaciones"), n = ruta.det?.startsWith("ped:") ? ruta.det.slice(4) : null;
    // Las fichas de Clientes (la lista, sin pestaña pedida) y, con «Cobros y plan», el cierre y los informes: el permiso lo comprueban clientesDe, cierreDe e informeDe.
    const fichas = hayCli && (fichasSolo || (sp.t !== "ped" && sp.t !== "rsv" && !sp.f && !sp.q && !sp.antes));
    const clientes = hayCli ? { lista: fichas ? await (await import("@/lib/clientes-comida")).clientesDe(d.id, acc.yo.id, {}) : null } : null;
    let dinero: import("@/lib/cocina-panel").DineroPanel | null = null;
    if (!acc.soloVer && (ruta.sec === "pay" || (ruta.sec === "hoy" && !ruta.sub))) {
      const F = (await qAcceso<{ cierre: boolean; informes: boolean }>({ negocio: d.id }, `select flag_en_ciudad('comida.cierre', b.city_id) as cierre, flag_en_ciudad('comida.informes', b.city_id) as informes from businesses b where b.id = $1 and equipo_hoy_puede(b.id, $2::uuid, array['pay'])`, [d.id, acc.yo.id])).rows[0];
      if (F) {
        dinero = { ...F };
        const D = await import("@/lib/cierre-dia");
        if (ruta.sec === "pay" && ruta.sub === "cierre" && F.cierre) { const x = await D.cierreDe(d.id, acc.yo.id, typeof sp.dia === "string" ? sp.dia : null); if (x?.on) dinero.dia = x; }
        if (ruta.sec === "pay" && ruta.sub === "informes" && F.informes) { const rango = [1, 7, 30, 90].find((n) => String(n) === sp.rango) ?? 7, x = await D.informeDe(d.id, acc.yo.id, { dias: rango }); if (x) dinero.inf = { ...x, rango }; }
      }
    }
    // Sin datos (sin permiso, vista del equipo o apagado) no se dibuja: queda Cobros como siempre.
    if (ruta.sec === "pay" && ((ruta.sub === "cierre" && !dinero?.dia) || (ruta.sub === "informes" && !dinero?.inf))) ruta.sub = d.cobro.aplica || d.cobro.tiene ? null : "plan";
    return { clientes, dinero, cocina: ord && !acc.soloVer && ruta.sec === "hoy" && ruta.sub === "pedidos" ? await K.cocinaDe(d.id, acc.yo.id) : null,
      menu: ruta.sec === "mod" && ruta.sub === "menu" && puedeParte(acc.partes, "cat") ? await C.cocinaMenu(d.id) : null,
      ticket: ord && !acc.soloVer && n && (await K.ticketDe(d.id, acc.yo.id, n)) ? n : null,
      envio: ruta.sec === "dlv" && puedeParte(acc.partes, "dlv") ? await (await import("@/lib/tramos-panel")).tramosDe(d.id) : null };
  })() : undefined;
  // Reservaciones (Comida): las vivas para Hoy y el módulo, la lista de Clientes (?t=rsv), el detalle y los ajustes.
  // P-2 · Encargos (Comida): la entrada desde Hoy y Lo que vendes, la agenda (con «Hoy y pedidos»), lo que se puede marcar en el detalle y la
  // configuración (con «Lo que vendes»). Lo personalizado lo recorta el servidor para el equipo (lib/encargos.ts, vista de solo lectura).
  const enc = food && (ruta.sec === "hoy" || ruta.sec === "mod" || ruta.sub === "hor" || ped?.det?.encargo) ? await (async () => {
    const E = await import("@/lib/encargos-panel"), cat = puedeParte(acc.partes, "cat");
    const aj = await E.ajustesEncargo(d.id);
    const agenda = ord && ruta.sub === "encargos" && ruta.sec === "hoy" ? await E.agendaEncargos(d.id, null, "encargo") : undefined;
    // F-1 · Los pedidos para otro día: aparte. En el horario solo se dice cuántos siguen en pie.
    const ape = ord ? await (await import("@/lib/apertura-panel")).aperturaPanel(d.id, { agenda: ruta.sub === "otrodia", ajuste: ruta.det === "apr" || ruta.sub === "pedidos" }) : null;
    const ev = ped?.det?.encargo ? (await E.agendaEncargos(d.id, ped.det.encargo.fecha)).dias.flatMap((x) => x.encargos).find((x) => x.numero === ped.det!.numero) ?? null : null;
    return { on: aj.on, pend: ord ? Math.max(0, (agenda?.pendientes ?? await E.encargosPendientes(d.id)) - (ape?.pend ?? 0)) : 0, futuros: ord ? Math.max(0, (ped?.hoy?.nEncFuturos ?? 0) - (ape?.futuros ?? 0)) : 0, ape, agenda, det: ev, aj: cat && ruta.sec === "mod" ? aj : undefined };
  })() : undefined;
  // F-3 · El Fogón: la entrada en «Lo que vendes» y sus pantallas. Todo pide «Hoy y pedidos».
  // REP-1 · Los cobros en efectivo que subieron tarde llegan con la pantalla: si llegan después, empujan los botones y un toque cae en otro. Verlos pide «Hoy y pedidos», como repCobros.
  const cobros0 = ord && !acc.soloVer && (ruta.sec === "hoy" || ruta.sec === "dlv" || ruta.det?.startsWith("ped:") || ruta.det?.startsWith("merc:")) ? await (async () => {
    const T = await import("@/lib/cobro-tardio"), q = { negocio: d.id, userId: acc.yo.id, cobros: acc.kind === "owner" || puedeParte(acc.partes, "pay") }, n = ruta.det?.startsWith("ped:") || ruta.det?.startsWith("merc:") ? ruta.det.slice(ruta.det.indexOf(":") + 1) : null;
    const [a, r, p, z] = await Promise.all([T.listarCobros(q), T.listarPorDevolver(q), n ? T.listarCobros(q, { numero: n }) : null, n ? T.listarCobros(q, { numero: n, decididos: true }) : null]);
    return { abiertos: a.filas, devolver: r.filas, n, delPedido: p?.filas ?? [], decididos: z?.filas ?? [] };
  })().catch(() => null) : null; // si falla, la pantalla sale igual y el navegador lo vuelve a pedir
  const fog = food && ord && (ruta.sub === "fogon" || (ruta.sec === "mod" && !ruta.sub)) ? await (async () => {
    const F = await import("@/lib/fogon-panel-lee"), panel = await F.fogonPanel(d.id);
    if (!panel) return undefined;
    const vista = ruta.sub !== "fogon" ? "entrada" as const : r.length === 3 ? r[2] as "cocinar" | "recoge" | "cancelar" | "avisar" | "mano" | "cambiar" : r[1] === "nuevo" ? "nuevo" as const : "lista" as const;
    const num = (x: unknown) => (typeof x === "string" && /^\d{1,18}$/.test(x) ? x : null);
    const venta = vista === "nuevo" ? num(sp.venta) : num(r[1]), de = vista === "nuevo" && !venta ? num(sp.de) : null, dia = num(sp.dia), nuevo = vista === "nuevo" && !acc.soloVer;
    return { vista, panel, venta, de, platos: nuevo ? await F.platosParaFogon(d.id) : undefined, guardada: nuevo && (venta ?? de) ? await F.ventaGuardada(d.id, (venta ?? de)!) : null,
      cocinar: vista === "cocinar" ? await F.cocinarFogon(d.id, venta!, dia) : undefined, recoge: vista === "recoge" ? await F.recogeFogon(d.id, venta!, dia) : undefined,
      cancelar: vista === "cancelar" && !acc.soloVer ? await F.cancelarDatos(d.id, venta!) : undefined, avisar: vista === "avisar" && !acc.soloVer ? await (await import("@/lib/fogon-avisar")).avisarDatos(d.id, venta!) : undefined,
      cambiar: vista === "cambiar" && !acc.soloVer ? await F.cambiarDatos(d.id, venta!) : undefined, mano: vista === "mano" && !acc.soloVer ? await F.manoDatos(d.id, venta!) : undefined };
  })() : undefined;
  const entrada = !ruta.sub || (funcion && ruta.sub === "pedidos"); // 28 dic (LU) · el panel nuevo: lo que espera de pasteles, semanas y camión se dice también en Pedidos
  const med = food && (ord || ruta.sec === "mod") && (ruta.sub === "pasteles" || ((ruta.sec === "mod" || ruta.sec === "hoy") && entrada)) ? await (async () => {
    const M = await import("@/lib/medida-panel"), vista = ruta.sub !== "pasteles" ? "entrada" as const : r.length === 1 ? "lista" as const : r[1] === "ajustes" ? (r.length === 3 ? "pastel" as const : "ajustes" as const) : r.length === 3 ? "no" as const : "ver" as const;
    const panel = await M.medidasPanel(d.id, vista === "lista" ? "lista" : vista === "ajustes" || vista === "pastel" ? "ajustes" : ord ? "entrada" : "sin");
    return panel ? { vista, panel, id: vista === "pastel" ? r[2]! : vista === "ver" || vista === "no" ? r[1]! : null, m: vista === "ver" || vista === "no" ? await M.medidaPanel(d.id, r[1]!) : undefined } : undefined;
  })() : undefined;
  // C-10 · Comida por semana. Quién está apuntado es de «Hoy y pedidos»; la alergia que choca no la recibe el equipo que mira el panel.
  const sem = food && (ord || ruta.sec === "mod") && (ruta.sub === "semana" || (ruta.sec !== "cli" && entrada && (ruta.sec === "mod" || ruta.sec === "hoy"))) ? await (async () => {
    const S = await import("@/lib/semana-panel"), vista = ruta.sub !== "semana" ? "entrada" as const : r.length === 1 ? "lista" as const : r[1] === "ajustes" ? (r.length === 3 ? "semana" as const : "ajustes" as const) : r.length === 3 ? "no" as const : "semana" as const;
    const panel = sinCob(await S.semanaPanel(d.id, ord && !acc.soloVer ? acc.yo.id : null), SC.semanasSinCobros);
    if (!panel) return undefined;
    // Quien lleva solo el menú abre el de cada semana por los ajustes: los platos, sin nadie, y solo antes del corte.
    const una = async () => { const s = sinCob(await S.unaSemana(d.id, r[1] === "ajustes" ? r[2]! : r[1]!, acc.soloVer ? null : acc.yo.id), SC.semanaSinCobros); return !s || ord ? s : s.cerrada ? null : { ...s, quien: [] }; };
    const gente = !ord ? [] : acc.soloVer ? panel.gente.map((g) => ({ ...g, falta: null, peticion: null, motivo: g.motivo?.startsWith("peticion") ? null : g.motivo })) : panel.gente;
    return { vista, panel: { ...panel, gente }, s: vista === "semana" || vista === "no" ? await una() : undefined };
  })() : undefined;
  // C-9 · Las paradas de un camión, y quién recoge en la que se mira. Todo es de «Hoy y pedidos».
  const cam = food && ord && (ruta.sub === "paradas" || (entrada && (ruta.sec === "mod" || ruta.sec === "hoy"))) ? await (async () => {
    const una = ruta.sub === "paradas" && r[1] && r[1] !== "nueva" ? r[1] : null, panel = await (await import("@/lib/camion-panel")).panelCamion(d.id, una);
    if (!panel || (ruta.sub === "paradas" && !panel.encendido && !panel.paradas.length)) return ruta.sub === "paradas" ? redirect(`/panel/${d.id}/hoy`) : undefined;
    return { vista: ruta.sub !== "paradas" ? "entrada" as const : !r[1] ? "lista" as const : r[1] === "nueva" ? "nueva" as const : (r[2] ?? "una") as "una" | "mover" | "cancelar" | "irse", panel, p: una ? panel.paradas.find((x) => x.id === una) : undefined };
  })() : undefined;
  const tRsv = ruta.sec === "cli" && sp.t === "rsv";
  const rsv: RsvPanel | undefined = food ? {
    vivas: ord && (ruta.sec === "hoy" || (ruta.sec === "mod" && ruta.sub === "reservaciones")) ? (await mesasPanel(d.id, lang)).filas : undefined,
    lista: tRsv && ord ? await mesasPanel(d.id, lang, { estado: f as FiltroMesa, q, antes: typeof sp.antes === "string" ? sp.antes : null }) : undefined, f: f as FiltroMesa, q,
    pendPed: ruta.sec === "cli" && tRsv ? await pedidosPendientes(d.id) : undefined, pendRsv: ruta.sec === "cli" && ord ? await mesasPendientes(d.id) : undefined,
    esperan: ord && (tRsv || ruta.sec === "hoy" || (ruta.sec === "mod" && ruta.sub === "reservaciones")) ? await (await import("@/lib/mesa-espera")).esperanMesa(d.id) : undefined,
    fila: (ord && ruta.sec === "hoy") || (ruta.sec === "mod" && ruta.sub === "reservaciones") ? await (await import("@/lib/fila-hoy")).filaPanel(d.id, ord && !acc.soloVer) : undefined,
    det: ruta.det?.startsWith("rsv:") ? sinCob(await mesaDetalle(d.id, ruta.det.slice(4)), SC.mesaSinCobros) : undefined,
    aj: ruta.sec === "mod" ? (await rsvAjustes(d.id)) ?? undefined : undefined,
  } : undefined;
  // Reseñas (Tu página › Reseñas, su detalle y «Reseñas sin responder» en Hoy). Ver y responder piden acceso a Tu página.
  const pag = acc.partes.includes("all") || acc.partes.includes("page");
  // PERM · La hoja de una persona del equipo (?det=stf:) (y «Qué puede hacer», ?det=per:) es de Equipo: sin esa parte no se abre.
  if (/^(stf|per):/.test(ruta.det ?? "") && !puedeParte(acc.partes, "team")) ruta.det = null;
  const fRes = (["all", "norep", "5", "low"].includes(sp.f ?? "") ? sp.f : "all") as FiltroPanel;
  const res: ResPanel = {
    lista: ruta.sec === "pag" && ruta.sub === "resenas" ? await resenasPanel(d.id, fRes) : undefined, f: fRes,
    det: ruta.det?.startsWith("rev:") && pag ? await resenaPanel(d.id, ruta.det.slice(4)) : undefined,
    hoy: ruta.sec === "hoy" && pag && d.pro ? await resenasSinResponder(d.id) : undefined,
  };
  // Novedades (Tu página › Novedades, su detalle y el editor).
  const nd = ruta.det?.startsWith("nov:") && pag ? ruta.det.slice(4) : null, nid = nd ? nd.replace(/^(edit|dup):/, "") : null;
  const nov: NovData = {
    lista: ruta.sec === "pag" && ruta.sub === "nov" ? await novedadesPanel(d.id) : undefined,
    det: nid && /^\d+$/.test(nid) ? await novedadPanel(d.id, nid) : undefined,
    items: nd && (nd === "new" || /^(edit|dup):/.test(nd)) ? await itemsNovedad(d.id) : undefined,
    eventos: nd && (nd === "new" || /^(edit|dup):/.test(nd)) ? await eventosNovedad(d.id) : undefined,
    vacantes: nd && (nd === "new" || /^(edit|dup):/.test(nd)) ? await vacantesNovedad(d.id) : undefined,
  };
  // Cupones por monedas (5g · Tu página › Cupones por monedas y su editor): piden acceso a «Tu página».
  const cup: CupData = { lista: pag && ((ruta.sec === "pag" && ruta.sub === "cup") || ruta.det?.startsWith("cup:")) ? await cuponesNegocio(d.id) : undefined };
  // Jobs (Lo que vendes › Jobs, la vacante, la solicitud y el editor; «Solicitudes nuevas» en Hoy). Piden acceso a
  // «Lo que vendes»: las solicitudes traen nombre y teléfono. Abrir una solicitud nueva la marca «vista».
  const cat = acc.partes.includes("all") || acc.partes.includes("cat");
  const vd = cat && d.pro && /^va[cp]:/.test(ruta.det ?? "") ? ruta.det! : null;
  let jobId: string | null = vd?.startsWith("vac:") ? vd.slice(4).replace(/^(edit|dup):/, "") : null, appId: string | null = null;
  if (vd?.startsWith("vap:")) {
    appId = vd.slice(4);
    if (!acc.soloVer) await verSolicitud(d.id, appId); // 9n-23 · el equipo mirando no la marca «vista»
    jobId = (await db().query<{ j: string }>(`select job_id::text as j from job_applications where id = $1::bigint and business_id = $2`, [appId, d.id])).rows[0]?.j ?? null;
  }
  const jobs: JobsData = {
    lista: ruta.sec === "mod" && (ruta.sub === null || ruta.sub === "jobs") && cat ? await vacantesPanel(d.id) : undefined,
    det: jobId && /^\d+$/.test(jobId) ? await vacantePanel(d.id, jobId) : undefined, app: appId,
    hor: vd && /^vac:(new|edit:|dup:)/.test(vd) ? await horarioVac(d.id) : undefined,
    hoy: ruta.sec === "hoy" && cat && d.pro ? await solicitudesNuevas(d.id) : undefined,
  };
  if (ruta.det && /^va[cp]:/.test(ruta.det) && !cat) ruta.det = null;
  // Cobros (solo el dueño): al volver de Stripe se lee el estado real de la cuenta.
  if (ruta.sec === "pay" && sp.vuelta && !acc.soloVer) await actualizarCuenta(d.id).catch(() => undefined);
  // 6e · Cobros también muestra los pagos de eventos por fecha (la liquidación del martes).
  const cob0 = ruta.sec === "pay" && !ruta.sub ? await cobrosPanel(d.id, acc.yo.id) : null;
  const cob = cob0 ? { ...cob0, cuenta: { ...cob0.cuenta, dueno: await (await import("@/lib/banco-cobro")).esElDueno(acc), protegida: await (await import("@/lib/banco-cobro")).cuentaProtegida(d.id) }, tasas: await (await import("@/lib/cobro-panel")).tasasDelPanel(d.cat, d.mods, cob0.tasa), eventos: await (await import("@/lib/evt-liquidacion")).liquidacionesPanel(d.id, null), fogon: d.cat === "NEG-FOOD" ? await (await import("@/lib/fogon-liquidacion")).fogonCobros(d.id) : undefined, drive: await (await import("@/lib/drive-panel")).driveDeLaSemana(d.id) } : undefined; // 9dd-6 · la línea de DoorDash de la semana
  // CTA-2 · El traspaso del negocio: el pedido en curso (Hoy y Tu página, solo su dueño) y, en Cobros y plan, los envíos al banco en pausa por el cambio de dueño.
  // Esa pausa es de la cuenta del negocio: a quien alquila una silla no le toca y no se le dice. Al navegador no van los motivos de una pausa: solo si hay otra además de esta.
  const traspDe = acc.kind === "owner" && !acc.soloVer && (ruta.sec === "hoy" || ruta.sec === "pay" || (ruta.sec === "pag" && !ruta.sub)) ? await (await import("@/lib/traspaso")).estadoTraspaso(acc.yo.id, d.id).catch(() => null) : null;
  const tv = traspDe?.ok && traspDe.t?.puedeCancelar ? traspDe.t : null, pausas = ruta.sec === "pay" && acc.kind !== "renter" ? await (await import("@/lib/pagos-banco")).pausasDe(d.id).catch(() => []) : [];
  const trasp: TraspPanel = { t: tv ? { estado: tv.estado === "accepted" ? "accepted" : "offered", quien: tv.quien } : null,
    pausa: pausas.some((x) => x.causa === "traspaso") ? { suya: !!(traspDe?.ok && traspDe.confirmarCuenta), banco: traspDe?.ok ? traspDe.confirmarCuenta?.banco ?? null : null, otra: pausas.some((x) => x.causa !== "traspaso") } : null };
  // Tu plan (Cobros y plan): el estado del plan, los recibos y las tarjetas guardadas del dueño.
  // C-002 · Patrocinio (Cobros y plan › Patrocinio): lo vivo, lo reservado, los recibos, los puestos de hoy y la vista previa; y su fila en Tu página.
  const pat = ruta.sec === "pay" && ruta.sub === "patrocinio" ? (await (await import("@/lib/patrocinio")).patPanel(d.id, acc.yo.id, lang)) ?? undefined : undefined;
  const patRes = cobraPanel && ((ruta.sec === "pag" && !ruta.sub) || ruta.sec === "pay") ? await (await import("@/lib/patrocinio")).patResumen(d.id) : null;
  const plan = ruta.sec === "pay" && ruta.sub === "plan" ? await (async () => {
    const S = await import("@/lib/suscripcion"), { pasarela } = await import("@/lib/pagos/pasarela"), { misTarjetas } = await import("@/lib/cobros");
    return { plan: await S.planDe(d.id), recibos: await S.recibosPro(d.id), modo: pasarela.modo(), pk: await llave("STRIPE_PUBLISHABLE_KEY"), tarjetas: acc.soloVer ? [] : await misTarjetas(acc.yo.id) }; // 9n-23 · las tarjetas son del dueño: no se muestran las de quien mira
  })() : undefined;
  // Repartidores: Entrega (Tus repartidores, cuadre) y el detalle de un pedido de delivery (despacho).
  // 9n · El mercado también: Entrega (sus repartidores) y el detalle de un envío del mercado (ofrecer, asignar).
  // PERM · El detalle de un repartidor (?det=rep:) es de Entrega: sin la parte «dlv» no se abre en ninguna sección (ni se leen sus términos).
  if (ruta.det?.startsWith("rep:") && !puedeParte(acc.partes, "dlv")) ruta.det = null;
  const repsBase = (food && (ruta.sec === "dlv" || ruta.det?.startsWith("ped:") || ruta.det?.startsWith("rep:"))) || (d.cat === "NEG-MERC" && (ruta.sec === "dlv" || ruta.det?.startsWith("merc:") || ruta.det?.startsWith("rep:"))) ? await repartidoresDe(d.id) : undefined;
  // REP-1 · El corte del día (con quien ya no está en el equipo) es solo de Entrega.
  const corte = ruta.sec === "dlv" && repsBase && puedeParte(acc.partes, "dlv") ? await corteDe(d.id) : undefined;
  // W2 · El detalle de un repartidor: sus términos (los más nuevos primero; el servidor solo da los de ESTE negocio).
  const repTerm = ruta.det?.startsWith("rep:") && repsBase ? await terminosDeRepartidor(d.id, ruta.det.slice(4)) : null;
  // PERM · Sin «Entrega» (quien despacha desde el detalle de un pedido con «Hoy y pedidos») los repartidores llegan solo con lo que el despacho usa
  // (id, nombre, en línea, estado y cuántos lleva ahora): sin teléfono, código de invitación, vencimiento, entregas ni efectivo del día.
  const repsVis = repsBase && !puedeParte(acc.partes, "dlv") ? repsBase.map((r) => ({ id: r.id, nombre: r.nombre, tel: "", vehiculo: null, estado: r.estado, enLinea: r.enLinea, codigo: null, vence: null, hoy: { entregas: 0, efectivo: 0, propinas: 0, falta: 0, activos: r.hoy.activos } })) : repsBase;
  const reps = repsVis && repTerm ? repsVis.map((r) => (r.id === ruta.det!.slice(4) ? { ...r, terminos: repTerm } : r)) : repsVis;
  // Mensajes (2p): la lista, la conversación (marca leído) y «Mensajes sin responder» en Hoy. Piden acceso a Mensajes.
  const vMsg = !(acc.soloVer && acc.negocio.reservado) && (acc.partes.includes("all") || acc.partes.includes("msg")); // S-99
  // 7f · Respuestas automáticas de El Compa: Panel › El Compa (sus ajustes solo para quien lleva Mensajes: lo decide ajustesAuto) y Mensajes
  // («El Compa contesta por ti», «Sugerir respuesta con El Compa»). Lecturas baratas y a prueba de fallas: si fallan, la pantalla es la de siempre.
  const RA = ruta.sec === "cpa" || (ruta.sec === "msg" && vMsg) ? await import("@/lib/compa/respuesta-auto") : null;
  if (ruta.det?.startsWith("msg:") && !vMsg) ruta.det = null;
  const msj: MsjPanel = {
    lista: ruta.sec === "msg" && vMsg ? await hilosNegocio(d.id, "todas", typeof sp.antes === "string" ? sp.antes : null) : undefined,
    det: ruta.det?.startsWith("msg:") ? await conversacionNegocio(d.id, ruta.det.slice(4), acc.yo.id, typeof sp.op === "string" ? sp.op.slice(0, 20) : null) : undefined,
    op: typeof sp.op === "string" ? sp.op.slice(0, 20) : null, escribe: vMsg && /^(rsv|ped):/.test(ruta.det ?? "") ? await puedeEscribirle(d.id, ruta.det!.slice(4)) : false, // C-11a · «Escribirle» desde una mesa o un pedido
    hoy: ruta.sec === "hoy" && vMsg ? (await hilosNegocio(d.id, "sin", null, lim)).hilos.slice(0, 5) : undefined,
    n: vMsg ? (await qAcceso<{ n: number }>({ negocio: d.id }, `select count(*)::int as n from chat_threads where business_id = $1 and biz_unread > 0`, [d.id])).rows[0]?.n ?? 0 : 0,
    compa: ruta.sec === "msg" && RA ? await RA.estadoAutoMensajes(d.id).catch(() => null) : null,
    sugerir: ruta.det?.startsWith("msg:") && RA ? await RA.sugerirDisponible(d.id, ruta.det.slice(4)).catch(() => false) : false,
  };
  // Servicios y citas (Fase 3): Lo que vendes de un negocio de citas (servicios, reglas, sillas) y el editor.
  const conCitas = d.mods.some((m) => m === "svc" || m === "citas") || d.cat === "NEG-BELL";
  // Belleza pieza A, regla 6 · Con una cita o visita viva, Hoy, Clientes y el detalle siguen a mano aunque el módulo esté apagado o la categoría haya cambiado. Lo demás del módulo no se abre.
  const verCitas = conCitas || d.vivo.includes("appointment");
  // Auto y Hogar (Fase 4): sus servicios con forma de cobrar y Tu herramienta, en vez de los de Belleza.
  const oficio = !!rubroDe(d.cat), catOk = acc.partes.includes("all") || acc.partes.includes("cat");
  // Noche (4na): en Hoy también, para cambiar la fila de esta noche (la puerta: basta «Hoy y pedidos»).
  const nocheHoy = d.cat === "NEG-NOCHE" && ruta.sec === "hoy" && (catOk || acc.partes.includes("ord"));
  const svc = conCitas && !oficio && (((ruta.sec === "mod" || ruta.det?.startsWith("svc:") || ruta.det?.startsWith("grp:") || ruta.det?.startsWith("fe:") || ruta.det?.startsWith("inm:") || ruta.det?.startsWith("auto:") || ruta.det === "svm") && catOk) || nocheHoy) ? await serviciosPanel(d.id) : undefined;
  // PERM · Noche: quien solo tiene «Hoy y pedidos» recibe de Lo que vendes solo «Esta noche» (la fila); ni servicios, ni equipo, ni renta o comisión de sillas.
  const svcVis: typeof svc = svc && !catOk ? { rubro: null, model: svc.model, rent: null, comm: null, secciones: [], servicios: [], gente: [], pol: svc.pol, plazoMin: svc.plazoMin, on: svc.on, off: { svc: null, citas: null }, porPasar: [],
    sp: null, fiesta: null, trans: null, noche: svc.noche, edu: null, ninos: null, dep: null, fe: null, feEdu: null, inm: null, autos: null } : svc;
  const ofi = oficio && (ruta.sec === "mod" || ruta.det?.startsWith("of:")) && catOk ? (await oficiosPanel(d.id, d.cat)) ?? undefined : undefined;
  if (ruta.det?.startsWith("of:") && !ofi) ruta.det = null;
  // Mercados y Tiendas (4n): Tu herramienta (Balanza y pedidos / Tallas y apartados).
  const ret = rubroRetail(d.cat) && ruta.sec === "mod" && catOk ? (await herramientaRetail(d.id)) ?? undefined : undefined;
  // Mercados (4p): los pedidos de hoy, el detalle (pesar, no hay, mandar) y los productos para proponer un sustituto.
  const mercOk = d.cat === "NEG-MERC" && (acc.partes.includes("all") || acc.partes.includes("ord"));
  if (ruta.det?.startsWith("merc:") && !mercOk) ruta.det = null;
  const mercDlv = d.cat === "NEG-MERC" && ruta.sec === "dlv"; // 9n · Entrega del mercado (la sección ya pidió la parte «dlv»)
  // P-3 · Al por mayor: los ajustes y «Vender por caja» viven en Tu herramienta (parte «Lo que vendes»); los pedidos, en Hoy.
  const mayHerr = d.cat === "NEG-MERC" && ruta.sec === "mod" && catOk;
  const mercMod = d.cat === "NEG-MERC" && ruta.sec === "mod" && catOk, mercDrive = ruta.det?.startsWith("merc:") && mercOk ? ruta.det.slice(5) : null; // MER-0b · «Pedidos en línea» del mercado, y el viaje de DoorDash de su pedido
  const mped = mercOk || mercDlv || mayHerr ? await (async () => {
    const M = await import("@/lib/mercado"), W = await import("@/lib/mayoreo");
    const reglas = mayHerr ? await W.reglasMayoreo(db(), d.id) : null;
    const detMay = ruta.det?.startsWith("merc:") && mercOk ? sinCob(await W.vistaMayoreo(ruta.det.slice(5), { negocio: d.id, equipo: !!acc.soloVer }), SC.mayoreoSinCobros) : null;
    const tz = d.hoy.tz;
    // S-89 · Uno aceptado que pasó su hora, el armado que nadie recoge y cómo quedó el que se cerró por eso.
    const T = detMay && ["aceptado", "armando", "listo", "cancelado"].includes(detMay.estado) ? await import("@/lib/pedido-tarde") : null, vivoMay = detMay?.estado !== "cancelado";
    const tardeMay = T && detMay ? { otraHora: vivoMay ? await T.tardeDelPanel(d.id, detMay.numero) : null, sinRecoger: detMay.estado === "listo" ? await T.sinRecogerDelPanel(d.id, detMay.numero) : null, cierreTarde: vivoMay ? null : await T.cierreTarde({ negocio: d.id }, detMay.numero).then((z) => (z && !cobraPanel ? { ...z.negocio, dinero: { es: "", en: "" } } : z?.negocio ?? null)) } : null;
    const may = { tz, tarde: tardeMay, hoy: ruta.sec === "hoy" && mercOk ? await W.mayoreoPanel(d.id, !!acc.soloVer) : undefined, det: detMay, ...(reglas?.esMayorista ? { aj: reglas, prods: await W.productosMayoreo(d.id) } : {}) };
    if (ruta.sec === "hoy" && mercOk) await (await import("@/lib/cobros")).repararPagos(d.id).catch(() => undefined);
    return {
      may,
      pst: ruta.sec === "hoy" && mercOk && !acc.soloVer ? await (await import("@/lib/puestos")).puestosPorContestar(d.id) : undefined,
      vivos: ruta.sec === "hoy" && mercOk && d.st.closedToday ? await (await import("@/lib/cerrar-hoy")).vivosDeHoy(d.id) : undefined, // C-4a
      hoy: ruta.sec === "hoy" && mercOk ? await M.mercadoHoy(d.id) : undefined,
      det: ruta.det?.startsWith("merc:") && mercOk ? sinCob(await M.vistaMercado(ruta.det.slice(5), { negocio: d.id, equipo: !!acc.soloVer }), SC.mercadoSinCobros) : undefined,
      prods: ruta.det?.startsWith("merc:") && mercOk ? (await M.opcionesMercado(d.id, null))?.prods.filter((p) => p.puede).map((p) => ({ id: p.id, name: p.name, cents: p.cents, k: p.k })) : undefined,
      ...(mercDlv || mercMod ? await (async () => { const aj = await ajustesPedidos(d.id); return { aj, sinEnvio: await (await import("@/lib/merc-publico")).sinEnvioDe(d.id), cupo: mercMod && !d.pro ? await (await import("@/lib/pedir")).topeFreeDe(d.id) : null }; })() : {}),
      drv: mercDlv ? await (await import("@/lib/drive-panel")).driveAjustes(d.id) : undefined,
      ...(mercDrive ? await (async () => { const DP = await import("@/lib/drive-panel"), drive = sinCob(await DP.driveDePedido(d.id, mercDrive), SC.driveSinCobros); return { drive, driveNo: drive ? null : await DP.drivePorQueNo(d.id, mercDrive) }; })() : {}),
    };
  })() : undefined;
  // P-3 · Puestos: la lista, y el detalle de uno (?puesto=). Cada parte recibe solo lo suyo y lo recorta lib/puestos.ts (ve): sin «Hoy y pedidos» no se lee ningún
  // apartado ni nombre de cliente; sin «Lo que vendes», ni la invitación. La vista del equipo no recibe ninguna de las dos.
  const pst = d.cat === "NEG-MERC" && ((ruta.sec === "mod" && ruta.sub === null) || ruta.sub === "puestos") ? await (async () => {
    const P = await import("@/lib/puestos"), cat = puedeParte(acc.partes, "cat"), orden = !acc.soloVer && puedeParte(acc.partes, "ord"), ve = { cat: cat && !acc.soloVer, ord: orden }, x = await P.puestosPanel(d.id, ve);
    if (!x) return undefined;
    const det = ruta.sub === "puestos" && typeof sp.puesto === "string" ? await P.miPuesto({ negocio: d.id, actor: acc.yo.id }, sp.puesto, ve) : null;
    return { p: x, det, cat, ord: orden };
  })() : undefined;
  if (ruta.sub === "puestos" && !pst) redirect(`/panel/${d.id}/vendes`);
  // Fiestas (4v): las solicitudes de fecha que esperan respuesta, las próximas y el detalle. Responder pide «Hoy y pedidos».
  const fiesOk = d.cat === "NEG-FIESTA" && ord;
  if (ruta.det?.startsWith("fiesta:") && !fiesOk) ruta.det = null;
  const fies = fiesOk ? await (async () => {
    const F = await import("@/lib/fiestas-reservas");
    if (ruta.sec === "hoy") await (await import("@/lib/cobros")).repararPagos(d.id).catch(() => undefined);
    return { hoy: ruta.sec === "hoy" ? await F.fiestasHoy(d.id) : undefined, det: ruta.det?.startsWith("fiesta:") ? sinCob(await F.fiestaPanel(d.id, ruta.det.slice(7)), SC.reservaSinCobros) : undefined };
  })() : undefined;
  // Transporte (4y-1): los viajes que esperan respuesta, las salidas con pasajeros, el vehículo completo y el detalle.
  const viaOk = d.cat === "NEG-TRANS" && ord;
  if ((ruta.det?.startsWith("viaje:") || ruta.det?.startsWith("salida:")) && !viaOk) ruta.det = null;
  const via = viaOk ? await (async () => {
    const V = await import("@/lib/viajes");
    if (ruta.sec === "hoy") await (await import("@/lib/cobros")).repararPagos(d.id).catch(() => undefined);
    return { hoy: ruta.sec === "hoy" || ruta.det?.startsWith("salida:") ? await V.viajesHoy(d.id) : undefined, det: ruta.det?.startsWith("viaje:") ? sinCob(await V.viajePanel(d.id, ruta.det.slice(6)), SC.reservaSinCobros) : undefined };
  })() : undefined;
  // Citas (Belleza): las vivas para Hoy, Clientes › Citas y el detalle. Responder pide «Hoy y pedidos».
  if (ruta.det?.startsWith("cita:") && !(verCitas && ord)) ruta.det = null;
  // Auto y Hogar (4d): al mirar Hoy se reintenta lo que quedó a medias (cobros de una liquidación, retenciones de citas
  // que ya no siguen) y se renuevan las retenciones que pasan de 7 días.
  if (oficio && ord && ruta.sec === "hoy") await repararEstimados(d.id).catch(() => undefined);
  const fC = (["all", "pend", "cur", "done", "no"].includes(sp.f ?? "") ? sp.f : "all") as FiltroCita;
  // Tiendas (4q): el apartado con tallas usa el mismo motor y los mismos bloques que la Tienda de Auto y Hogar.
  const aptOk = oficio || d.cat === "NEG-TIENDA";
  // Mercados y Tiendas (4s): la ayuda con el pedido / la compra usa el mismo motor y bloque que la ayuda con la cita.
  const compra = d.cat === "NEG-MERC" || d.cat === "NEG-TIENDA";
  // 6i · Restaurantes: la ayuda con un evento privado (EP-…) usa el mismo motor y bloque que la ayuda con la cita.
  const citaVe = verCitas && ruta.det?.startsWith("cita:") ? await citaPanel(d.id, ruta.det.slice(5), acc.yo.id) : undefined, suSilla = !!citaVe?.silla?.mia; // S-105 · quien renta su silla ve su dinero
  const citas = (verCitas || compra || food || d.cat === "NEG-SALUD" || d.mods.includes("renta")) && ord ? { // S-86 · un negocio que solo renta también tiene sus rentas en Hoy
    vivas: verCitas && ruta.sec === "hoy" ? await citasVivas(d.id, acc.yo.id) : undefined,
    // 4e: pre-estimados y presupuestos que esperan su rango (Hoy) y su detalle.
    sol: oficio && ruta.sec === "hoy" ? await solicitudesPanel(d.id) : undefined,
    resp: oficio && ruta.sec === "hoy" ? await solicitudesRespondidas(d.id) : undefined,
    solDet: oficio && /^sol:[PQZ]-/.test(ruta.det ?? "") ? await solicitudPanel(d.id, ruta.det!.slice(4)) : undefined,
    // Emergencias 24/7 abiertas que puede tomar (arriba en Hoy) y el detalle de una.
    em: oficio && ruta.sec === "hoy" ? await emergenciasPanel(d.id) : undefined,
    fila: d.cat === "NEG-SALUD" && ruta.sec === "hoy" ? await (await import("@/lib/salud-fila")).filaConsultorio(d.id) : undefined, // DO-4 · la fila de hoy sin cita
    espera: d.cat === "NEG-SALUD" && conCitas && ruta.sec === "hoy" ? await (await import("@/lib/salud-espera")).esperasDelConsultorio(d.id) : undefined, // DO-3 · cuántas personas esperan cada día lleno
    urg: oficio && (ruta.sec === "hoy" || ruta.det?.startsWith("cita:")) ? await pausaDe(d.id, ruta.det?.startsWith("cita:") ? ruta.det.slice(5) : undefined) : undefined,
    planes: oficio && ruta.sec === "hoy" ? sinCob(await planesNegocio(d.id), SC.planesSinCobros) : undefined,
    // 4f-2: las rentas de herramienta (apartadas, fuera, devueltas con algo pendiente) y el detalle de una.
    rentas: (oficio || d.cat === "NEG-TRANS") && ruta.sec === "hoy" ? sinCob(await rentasNegocio(d.id), SC.rentasSinCobros) : undefined,
    // 4f-3: apartados de la Tienda (por confirmar, guardados, recogidos hoy) y el detalle de uno.
    apartados: aptOk && ruta.sec === "hoy" ? sinCob(await apartadosNegocio(d.id), SC.apartadosSinCobros) : undefined,
    aptDet: aptOk && ruta.det?.startsWith("apt:") ? sinCob(await apartadoPanel(d.id, ruta.det.slice(4), !!acc.soloVer), SC.apartadoSinCobros) : undefined,
    aptGuarda: aptOk && ruta.det?.startsWith("apt:") ? await (await import("@/lib/sin-recoger")).guardaDe({ negocio: d.id }, ruta.det.slice(4)) : undefined, // S8 · hasta cuándo lo guarda
    rentaDet: (oficio || d.cat === "NEG-TRANS") && ruta.det?.startsWith("renta:") ? sinCob(await rentaPanel(d.id, ruta.det.slice(6)), SC.rentaSinCobros) : undefined,
    emDet: oficio && /^sol:E-/.test(ruta.det ?? "") ? (await emergenciasPanel(d.id, ruta.det!.slice(4)))[0] ?? null : undefined,
    lista: verCitas && ruta.sec === "cli" ? await citasLista(d.id, fC, q, typeof sp.antes === "string" ? sp.antes : null, acc.yo.id) : undefined, f: fC, q,
    det: sinCob(citaVe, SC.citaSinCobros), deAntes: verCitas && !acc.soloVer && ruta.det?.startsWith("cita:") ? await garantiaDeAntes(d.id, ruta.det!.slice(5)) : null, // OC · de antes, con garantía vigente
    seg: verCitas && d.cat === "NEG-HOGAR" && ruta.det?.startsWith("cita:") && !acc.soloVer ? await (await import("@/lib/seguridad-cita")).seguridadDe(acc.yo.id, ruta.det.slice(5)) : undefined, // H-3 · solo quien va o el dueño
    salidas: verCitas && ruta.det?.startsWith("cita:") ? await salidasNegocio(d.id, ruta.det.slice(5), !!(await accesoPanel(id, "pay")), acc.yo.id) : undefined,
    ayuda: sinCob(await (async () => (verCitas && ruta.det?.startsWith("cita:") ? await ayudaCitaPanel(d.id, ruta.det.slice(5)).then(async (a) => a && { ...a, porGarantia: await notaGarantia(ruta.det!.slice(5), d.id) }) /* HGR-4 */ : compra && /^(merc|apt):/.test(ruta.det ?? "") ? await ayudaCitaPanel(d.id, ruta.det!.replace(/^(merc|apt):/, "")) : /^(fiesta|viaje|noche|insc|vis|evp):/.test(ruta.det ?? "") && ruta.det !== "evp:aj" ? await ayudaCitaPanel(d.id, ruta.det!.replace(/^(fiesta|viaje|noche|insc|vis|evp):/, "")) : undefined))(), suSilla ? (a) => a : SC.ayudaSinCobros),
    revisa: /^(insc|vis):/.test(ruta.det ?? "") ? await enRevisionDelEquipo(d.id, ruta.det!.replace(/^(insc|vis):/, "")) : undefined,
    ayudas: (verCitas || compra || food) && ruta.sec === "hoy" ? await ayudasCitasNegocio(d.id) : undefined,
  } : undefined;
  // Noche (4nc): mesas que esperan, mesas de esta noche, la lista para la puerta y el detalle. Responder pide «Hoy y pedidos».
  const nocOk = d.cat === "NEG-NOCHE" && ord;
  if (ruta.det?.startsWith("noche:") && !nocOk) ruta.det = null;
  // S-147 · Al teléfono dado de baja en la puerta no le llega quién va: solo lo que espera respuesta. Tampoco cambia la noche: su herramienta lo dice.
  const enNoche = d.cat === "NEG-NOCHE" && (ruta.sec === "hoy" || ruta.sec === "mod" || !!ruta.det?.startsWith("noche:"));
  const baja = equipo || !enNoche ? null : await (await import("@/lib/puerta-aparatos")).dadoDeBaja(d.id, acc.yo.id);
  const noc = nocOk && (ruta.sec === "hoy" || ruta.det?.startsWith("noche:")) ? await (async () => {
    const N = await import("@/lib/noche-reservas");
    if (ruta.sec === "hoy") await (await import("@/lib/cobros")).repararPagos(d.id).catch(() => undefined);
    const hoyN = ruta.sec === "hoy" ? sinCob(await N.nocheHoy(d.id), SC.listaNocheSinCobros) : undefined, detN = ruta.det?.startsWith("noche:") ? sinCob(await N.nochePanel(d.id, ruta.det.slice(6)), SC.nocheSinCobros) : undefined;
    return { baja: baja ? { ...baja.msg, pide: baja.pide } : null, hoy: baja && hoyN ? { ...hoyN, dudas: [], mesas: [], lista: [] } : hoyN, det: baja && detN && detN.st !== "pending" && detN.st !== "change_proposed" ? null : detN };
  })() : baja ? { baja: { ...baja.msg, pide: baja.pide } } : undefined;
  // Inscripciones (4ee): esperan, bajas pedidas, grupos, lista de espera y el detalle (datos del niño solo aquí, auditados). Pide «Hoy y pedidos».
  const insOk = ["NEG-EDU", "NEG-NINOS", "NEG-DEPORTE", "NEG-FE"].includes(d.cat) && ord;
  if (ruta.det?.startsWith("insc:") && !insOk) ruta.det = null;
  const ins = insOk && (ruta.sec === "hoy" || ruta.sub === "inscripciones" || ruta.det?.startsWith("insc:")) ? await (async () => {
    const I = await import("@/lib/inscripciones");
    if (ruta.sec === "hoy") await (await import("@/lib/cobros")).repararPagos(d.id).catch(() => undefined);
    // 9n-5: el plazo de Iglesias que dice la cabecera sale de Configuración (fe_responder_h), el mismo que decide la base.
    const { fe_responder_h: feResponderH } = await (await import("@/lib/config")).valores("fe_responder_h");
    return { feResponderH, panel: ruta.sec === "hoy" || ruta.sub === "inscripciones" ? sinCob(await I.inscPanel(d.id), SC.listaInscSinCobros) : undefined, det: ruta.det?.startsWith("insc:") ? sinCob(await I.inscDetalle(d.id, ruta.det.slice(5), acc.yo.id), SC.inscSinCobros) : undefined };
  })() : undefined;
  // Visitas y pruebas de manejo (4ie): esperan, hoy, próximas, por propiedad o carro y el detalle (la dirección del cliente de una prueba en
  // casa solo confirmada y auditada). Pide «Hoy y pedidos».
  const visOk = (["NEG-INMUEBLE", "NEG-DEALER"].includes(d.cat) || (d.vivo.includes("visit") && (ruta.sec === "hoy" || !!ruta.det?.startsWith("vis:")))) && ord;
  if (ruta.det?.startsWith("vis:") && !visOk) ruta.det = null;
  // E-3 · «Tu actividad por servicio»: solo en su pantalla y con la parte «Lo que vendes» (actividadPanel lo vuelve a comprobar). Solo conteos y minutos del propio negocio.
  const act = ruta.sec === "mod" && ruta.sub === "actividad" ? await (await import("@/lib/panel-actividad")).actividadPanel(acc) : undefined;
  const vis = visOk && (ruta.sec === "hoy" || ruta.sub === "visitas" || ruta.det?.startsWith("vis:")) ? await (async () => {
    const V = await import("@/lib/visitas-inm");
    // 9n-5: los textos dicen los plazos de Configuración (vis_responder_h, vis_purga_dias), los mismos que deciden la base y el barrido.
    const cfg = await (await import("@/lib/config")).valores("vis_responder_h", "vis_purga_dias");
    return { dl: d.cat === "NEG-DEALER", responderH: cfg.vis_responder_h, purgaDias: cfg.vis_purga_dias, panel: ruta.sec === "hoy" || ruta.sub === "visitas" ? await V.visPanel(d.id) : undefined, det: ruta.det?.startsWith("vis:") ? await V.visDetalle(d.id, ruta.det.slice(4), acc.yo.id) : undefined };
  })() : undefined;
  // Eventos (6a · DASH-EVENTOS): la lista, los formatos de su categoría, el organizador (verificado / bloqueado) y la ficha o el editor.
  // Pide la parte «evt» del equipo (el dueño siempre).
  const evtOk = d.evtAplica && (acc.partes.includes("all") || acc.partes.includes("evt"));
  if ((ruta.det?.startsWith("evt:") || ruta.det?.startsWith("door:")) && !evtOk) ruta.det = null;
  const evt = evtOk && (ruta.sec === "evt" || ruta.det?.startsWith("evt:") || ruta.det?.startsWith("door:")) ? await (async () => {
    const E = await import("@/lib/evt"), { valores } = await import("@/lib/config");
    // 6f · evt:{evento}@{fecha} = la FECHA QUE ESTÁS VIENDO de una serie (todo lo de la ficha es de esa fecha).
    // 6g · door:{evento}@{fecha} = el modo puerta del panel y el Monitor de esa fecha.
    const [eid = "", fver = null] = ruta.det?.startsWith("evt:") ? ruta.det.slice(4).replace(/^(edit|pat):/, "").split("@") : ruta.det?.startsWith("door:") ? ruta.det.slice(5).replace(/\.(reglas|vivo|historial|mesas|cierre)$/, "").split("@") : [""];
    const [lista0, formatos, generos, org, cfg, fee, b, mod, quien] = await Promise.all([
      E.eventosDelNegocio(d.id), E.formatosDe(d.cat, d.id), E.generos(), E.organizadorDe(d.id), valores("evt_revision_h", "evt_fotos_max", "evt_dias_adelante", "evt_fechas_max", "evt_dias_seguidos_max", "evt_pago_dia", "pagos_banco_dia"),
      db().query<{ bp: number; fixed: number }>(`select rate_bp as bp, fixed_cents as fixed from fee_rules where kind = 'bol' and effective_from <= now() and voided_at is null order by effective_from desc, id desc limit 1`),
      db().query<{ dir: string | null }>(`select address as dir from businesses where id = $1`, [d.id]),
      // 6b · El módulo Eventos: si su categoría lo admite, si está encendido y si To'Latino lo pausó (con el motivo).
      db().query<{ aplica: boolean; on: boolean; pausa: string | null }>(
        `select coalesce(c.allowed_modules, '[]'::jsonb) ? 'eventos' as aplica, 'eventos' = any(b.modules_on) as on, b.modules_off->'eventos'->>'reason' as pausa
           from businesses b join categories c on c.id = b.category_id where b.id = $1`, [d.id]),
      // 6b · QUIÉN VA: los RSVP del evento abierto (nombre + inicial; nunca teléfono).
      /^\d+$/.test(eid) ? (await import("@/lib/evt-publico")).ultimosRsvp(eid, 100, d.id) : Promise.resolve([]),
    ]);
    const lista = lista0.filas;
    // Seguridad · S-69 · El dinero de un evento, por fecha, solo sale del servidor para quien tiene también la parte «Cobros».
    const cobra = puedeParte(acc.partes, "pay");
    // 6c · Lo vendido del evento abierto, sus códigos y lo vendido de cada evento (barra de la lista). Solo de este negocio.
    const B6 = await import("@/lib/boletos"), C6 = await import("@/lib/codigos-evt");
    const [ventas, codigos, vendidos] = await Promise.all([/^\d+$/.test(eid) ? B6.ventasPanel(d.id, eid, fver, cobra).then((x) => sinCob(x, SC.ventasSinCobros)) : Promise.resolve(null), /^\d+$/.test(eid) ? C6.codigosDelEvento(d.id, eid) : Promise.resolve([]), B6.vendidosPorEvento(d.id)]);
    // 6d · Después de comprar: cortesías, devoluciones, transferencias, ayuda con órdenes y la lista de espera (sin teléfonos).
    const D6 = await import("@/lib/boletos-despues"), W6 = await import("@/lib/espera");
    const [despues, espera] = /^\d+$/.test(eid) && ventas ? await Promise.all([D6.despuesPanel(d.id, eid, cobra).then((x) => sinCob(x, SC.despuesSinCobros)), W6.esperaPanel(d.id, eid, fver)]) : [null, null];
    // 6e · Los cambios del evento abierto y su dinero por fecha (solo de este negocio).
    const [cambios, liq] = /^\d+$/.test(eid) ? await Promise.all([(await import("@/lib/evt-cambios")).cambiosPanel(d.id, eid, cobra).then((x) => sinCob(x, SC.cambiosSinCobros)), cobra ? (await import("@/lib/evt-liquidacion")).liquidacionesPanel(d.id, eid) : null]) : [null, null];
    // 6f · VENDIDOS (o SE APUNTARON) POR DÍA de la fecha que se ve: una consulta.
    const det6 = /^\d+$/.test(eid) ? await E.eventoPanel(d.id, eid) : null;
    const fv6 = det6 ? (det6.fechas.find((x) => x.id === fver) ?? det6.fechas.find((x) => x.st === "scheduled" && !x.pasada) ?? null)?.id ?? null : null;
    const chart = det6 && fv6 ? await (await import("@/lib/evt-series")).ventasPorDia(d.id, det6.kind === "span" ? det6.fechas.filter((x) => x.st === "scheduled").at(-1)?.id ?? fv6 : fv6) : null;
    // 6g · La puerta: porteros, reglas, la sesión del modo puerta de esta persona y el Monitor de la fecha (la del modo puerta o la que se ve).
    // S-67 · En un teléfono que está fuera de la puerta, el panel no enseña la puerta ni la lista de quién va.
    const fuera = !equipo && (await (await import("@/lib/puerta-aparatos")).desdeFuera(d.id, acc.yo.id));
    const cierra = fuera ? await (await import("@/lib/puerta-aparatos")).noDesdeFuera(d.id, acc.yo.id) : null; // S-147
    const puerta0 = det6 && !fuera ? await (await import("@/lib/puerta-equipo")).puertaPanel(d.id, eid, ruta.det?.startsWith("door:") && fver ? fver : fv6, acc.yo.id, lang === "es") : null;
    // 9a · El flujo completo (pantallas 36 a 41): reglas de aforo, entregas y, según la pestaña, monitor, historial, mesas o cierre. El negocio sale de accesoPanel (acc).
    const PP = await import("@/lib/puerta-panel"), tabP = /@\d+\.(reglas|vivo|historial|mesas|cierre)$/.exec(ruta.det ?? "")?.[1] as import("@/lib/puerta-panel").TabPuerta | undefined;
    const puerta = puerta0 ? { ...puerta0, flujo: await PP.flujoPanel(d.id, eid, puerta0.fecha, ruta.det?.startsWith("door:") ? tabP ?? "vivo" : "reglas", lang === "es") } : null;
    // C-003 · Patrocinar el evento (evt:pat:{evento}): solo quien maneja los cobros (además de Eventos); y en la ficha, si ya tiene uno vivo.
    const PE = await import("@/lib/patrocinio-evento");
    const pat = ruta.det?.startsWith("evt:pat:") && /^\d+$/.test(eid) && cobra ? await PE.patEvtPanel(d.id, eid, acc.yo.id, lang) : null;
    const patVivo = det6 && cobra ? await PE.patEvtVivo(d.id, eid) : false;
    return { pat, patVivo, cobra, puerta, puertaFuera: fuera ? fuera.msg : null, puertaCierra: cierra ? { ...cierra.msg, llave: cierra.llave } : null, telefonos: fuera ? [] : await (await import("@/lib/puerta-aparatos")).telefonosDe(d.id), porteros: d.pro ? [] : await (await import("@/lib/puerta-equipo")).porterosDe(d.id).then((L) => (fuera ? [] : L)), cambios, liq, lista, masPasados: lista0.mas, formatos, generos, org, det: det6, fver: fv6, chart, cfg: { revisionH: cfg.evt_revision_h, fotosMax: cfg.evt_fotos_max, diasAdelante: cfg.evt_dias_adelante, fechasMax: cfg.evt_fechas_max, diasMax: cfg.evt_dias_seguidos_max, pagoDia: cfg.evt_pago_dia, bancoDia: cfg.pagos_banco_dia },
      fee: sinCob(fee.rows[0] ?? null, () => null), hoy: d.hoy.fecha, dir: b.rows[0]?.dir ?? null, mod: mod.rows[0] ?? { aplica: false, on: false, pausa: null }, quien: fuera ? [] : quien, ventas: fuera && ventas ? { ...ventas, compradores: [], mesas: [] } : ventas, codigos, vendidos, despues: fuera ? null : despues, espera: fuera ? null : espera };
  })() : undefined;
  // 6i · Evento privado (restaurantes): las solicitudes en Hoy y su detalle piden «Hoy y pedidos»; los ajustes (Reservaciones › Evento privado),
  // «Lo que vendes». Solo de este negocio (evpPanel filtra por negocio).
  if (ruta.det?.startsWith("evp:") && !(food && (ruta.det === "evp:aj" ? catOk : ord))) ruta.det = null;
  // 9n-16 · Lo que se renta (editor del panel): en Lo que vendes y en su detalle, si la página tiene «Renta».
  // 9w-con · Envíos: solo con «reparto.envios» encendido en la ciudad del negocio y la parte «Entrega» del panel; apagado, la ruta no existe y la nav no sale.
  const envOn = !acc.soloVer && (d.kind === "owner" || d.partes.includes("all") || d.partes.includes("dlv")) && await enviosEncendido(d.city);
  if (ruta.sec === "env" && !envOn) notFound();
  if ((ruta.det?.startsWith("env:") || ruta.det === "envsr") && !envOn) ruta.det = null;
  const env: EnvPanel | null = !envOn ? null : await (async () => {
    const e: EnvPanel = {};
    if (ruta.sec === "env" && ruta.sub === "cobros" && cobraPanel) e.cobros = await cobrosIndependientes(d.id);
    else if (ruta.sec === "env") { const l = await enviosPanel(d.id); e.filas = l.filas; e.siguiente = l.siguiente; }
    if (ruta.det?.startsWith("env:")) {
      const n = ruta.det.slice(4), v = await envioDelNegocio(d.id, n).then((e) => sinCob(e, SC.envioSinCobros)), x = v ? await extrasDelEnvio(d.id, n) : null;
      if (v && x) {
        // W2 · La búsqueda en vivo, a quién puede llamar (el repartidor del tramo vivo) y el equipo al que se puede asignar. Todo lo decide el servidor.
        const vivo = v.tramos.find((t) => t.repartidor) ?? null;
        const { llamadaDisponible } = await import("@/lib/llamada");
        const llamar = vivo && (await llamadaDisponible({ userId: acc.yo.id, negocio: d.id }, vivo.id)).includes("driver") ? vivo.id : null;
        const sinTramo = v.tramos.some((t) => ["no_driver", "searching", "offered"].includes(t.estado));
        const eq = sinTramo ? (await repartidoresDe(d.id)).filter((r) => r.estado === "active").map((r) => ({ id: r.id, nombre: r.nombre, enLinea: r.enLinea })) : [];
        e.det = { e: v, linkVigente: x.linkVigente, buscarRestan: x.buscarRestan, listo: x.listo, cobrado: x.cobrado, busqueda: await busquedaVivo(d.id, n), llamarTramo: llamar, tramoSin: v.tramos.find((t) => ["no_driver", "searching", "offered"].includes(t.estado))?.id ?? null, equipo: eq };
      } else e.det = null;
    }
    if (ruta.det === "envsr") e.sinRep = await sinRepartidorDe(d.id);
    return e;
  })();
  // PERM · Lo que se renta es de «Lo que vendes»: ?det=art: desde otra sección no lo abre sin esa parte.
  if (ruta.det?.startsWith("art:") && !catOk) ruta.det = null;
  const arts = d.mods.includes("renta") && catOk && (ruta.sec === "mod" || ruta.det?.startsWith("art:")) ? await articulosRentaPanel(d.id) : undefined;
  // DI (0787) · Lo que está cerrado en su estado se le dice donde se enciende.
  if (ruta.sec === "mod" || ruta.det?.startsWith("art:") || ruta.det === "evp:aj") (d as import("@/lib/panel").DatosPanel).cerradas = await (await import("@/lib/formas-lugar")).formasCerradas(d.id);
  const evp = food ? await (async () => {
    const E = await import("@/lib/evento-privado"), { valores } = await import("@/lib/config"), { tarjetaDe } = await import("@/lib/cobros");
    const ajOn = catOk && ((ruta.sec === "mod" && ruta.sub === "reservaciones") || ruta.det === "evp:aj");
    return {
      hoy: ruta.sec === "hoy" && ord ? await E.evpHoy(d.id) : undefined,
      det: ord && ruta.det?.startsWith("evp:EP-") ? sinCob(await E.evpPanel(d.id, ruta.det.slice(4)), SC.evpSinCobros) : undefined,
      aj: ajOn ? { ...(await E.ajustesEvp(d.id)), min: (await valores("evp_anticipacion_dias")).evp_anticipacion_dias, tarjeta: !!(await tarjetaDe(d.id)).cuenta } : undefined,
    };
  })() : undefined;
  // 7e · Panel › El Compa (cualquier miembro activo): lo que la sección necesita para empezar, SOLO aquí y a prueba de fallas (si falla, la
  // sección dice que El Compa no está y lleva a Ayuda y Soporte; ninguna otra pantalla del panel espera a El Compa).
  const cpa = ruta.sec === "cpa" ? await (await import("@/lib/compa/asistente-panel")).asistentePanel(acc.yo.id, d.id, lang).catch(() => null) : undefined;
  const cpaAuto = ruta.sec === "cpa" && RA ? await RA.ajustesAuto(d.id, acc.partes).catch(() => null) : undefined;
  // 9e · La hoja «Aceptar los términos nuevos» también en Hoy del panel (la pantalla de inicio de la app Negocios), sin un detalle abierto.
  const faltan = ruta.sec === "hoy" && !ruta.det && !acc.soloVer ? await faltaAceptar(u.id).catch(() => []) : []; // 9n-23 · la hoja de términos es del dueño
  // 9al-7 · El alcohol (Comida y Mercados; Noche queda fuera, F5): Entrega › Alcohol, el detalle de un artículo, la lista con bebidas sugeridas (CA-7a), un pedido y Cobros. Solo lecturas;
  // cada parte con su acceso (dlv, cat, ord, pay) como su sección.
  const alcSec = (await import("@/lib/admin-alcohol-comun")).vendeAlcohol(d.cat) && ((ruta.sec === "dlv" && puedeParte(acc.partes, "dlv")) || ((ruta.det?.startsWith("item:") || menu?.sug?.alc.length) && puedeParte(acc.partes, "cat"))
    || ((ruta.det?.startsWith("ped:") || ruta.det?.startsWith("merc:")) && puedeParte(acc.partes, "ord")) || (ruta.sec === "pay" && !ruta.sub && cobraPanel));
  const alc = alcSec ? await (await import("@/lib/panel-alcohol")).alcoholPanel(d.id, { cobros: ruta.sec === "pay", pedido: ruta.det?.startsWith("ped:") || ruta.det?.startsWith("merc:") ? { numero: ruta.det.slice(ruta.det.indexOf(":") + 1), usuario: acc.yo.id } : null, entrega: ruta.sec === "dlv" }) : null;
  // CIT-3 · Hoy: cuántas reservas vivas quedaron en días que el negocio cierra (solo con «Hoy y pedidos»; si falla, Hoy sale igual).
  const sueltas = ruta.sec === "hoy" && ord && !acc.soloVer ? await import("@/lib/cierre-citas").then((C) => C.porResolver(d.id)).catch(() => []) : [];
  // AUT-83 · «Vendido hoy» en toda categoría (Comida ya la trae con sus pedidos): la misma cuenta de Cobros, solo con «Hoy y pedidos».
  const vendido = ruta.sec === "hoy" && ord ? ped?.hoy?.vendido ?? (await (await import("@/lib/cobros")).vendidoHoy(d.id)).cents : undefined;
  const porCerrar = sueltas.length, porOtra = sueltas.some((x) => x.tipo !== "hora");
  // S-73 · Lo que escribió una persona no viaja a la vista del equipo (lib/vista-equipo.ts). Lo del negocio (su menú, sus servicios, sus eventos) sigue igual.
  const ve = <T,>(x: T): T => (acc.soloVer ? sinTextoDePersonas(x) : x);
  // S-93 · Y la nota que el cliente dejó al negocio: solo si la hay (se lee con motivo; lib/nota-negocio.ts).
  const notaEq = acc.soloVer ? await (await import("@/lib/nota-negocio")).hayNotaParaNegocio(d.id, ruta.det) : null;
  const lim2 = lim ? { ...(await menuDelPanel(acc)), ...(ruta.sec === "hoy" && !ruta.sub && ord && vendido != null ? await import("@/lib/cobros").then(async (C) => { const [v, antes] = await Promise.all([C.vendidoHoy(d.id), C.semanaPasadaHoy(d.id)]); return { ventas: v.n, antes }; }) : {}) } : undefined; // 28 dic (LU) · el menú, ya recortado a lo de quien mira
  return <>{faltan.length ? <HojaTerminos es={lang === "es"} faltan={faltan} /> : null}<Panel comida={comida} lim={lim2} vendido={vendido} porCerrar={porCerrar} porOtra={porOtra} trasp={trasp} notaEq={notaEq} pst={pst} act={act} alc={alc} cpa={cpa} cpaAuto={cpaAuto} corte={corte} d={d} lang={lang} ruta={ruta} modoPruebas={ENTORNO !== "produccion"} compraPro={await (await import("@/lib/tiendas/reglas")).compraDigitalAqui()} menu={menu} ped={ve(ped)} enc={ve(enc)} fog={ve(fog)} med={ve(med)} sem={ve(sem)} cam={ve(cam)} cobros0={ve(cobros0)} rsv={ve(rsv)} res={res} nov={nov} cup={cup} jobs={ve(jobs)} cob={cob} reps={reps} plan={plan} pat={pat} patRes={patRes} msj={msj} svc={svcVis} citas={ve(citas)} mias={mias ? ve(mias) : mias} ofi={ofi} ret={ret} mped={ve(mped)} fies={ve(fies)} via={ve(via)} noc={ve(noc)} ins={ve(ins)} vis={ve(vis)} evt={evt} evp={ve(evp)} arts={arts} env={ve(env)} enVivo={await panelEnVivo().catch(() => true)} /></>;
}
