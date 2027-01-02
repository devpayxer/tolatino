import { DibujoCliente } from "@tolatino/ui/limpio-dibujos";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { after } from "next/server";
import { yo } from "@/lib/cuenta";
import { valor } from "@/lib/config";
import { guardados } from "@/lib/categoria";
import { contexto, evento } from "@/lib/eventos";
import { ficha, fusionadoEn, registrarVista, hoyConTarjeta, hoyLoQueSePide, hoyNoVende, hoySinPedidos } from "@/lib/ficha";
import { menuPublico } from "@/lib/pedir";
import { tarjetaDe } from "@/lib/cobros";
import { conUnidades } from "@/lib/unidades-menu";
import { rsvPublica } from "@/lib/reservas";
import { conSiglasDe } from "@/lib/zona-servidor";
import { filaPublica } from "@/lib/fila-hoy";
import { citasPublica } from "@/lib/citas";
import { oficiosPublico } from "@/lib/oficios-publico";
import { saludPublico } from "@/lib/salud-publico";
import { proPublico } from "@/lib/pro-publico";
import { tiendaPublica } from "@/lib/rentas";
import { seccionesTienda, vitrinaTienda } from "@/lib/tienda-vitrina";
import { horasApartado, pagoRecogerDe, tiendaMia, tiendaPopulares, tiendaVenta } from "@/lib/apartados";
import { reglaPlan } from "@/lib/layaway";
import { mercPublico } from "@/lib/merc-publico";
import { catalogoMayoreo } from "@/lib/mayoreo";
import { mercadoPuestos } from "@/lib/puestos";
import { platosGuardadosDe } from "@/lib/platos-guardados";
import { fiestaPublico } from "@/lib/fiestas-publico";
import { transPublico } from "@/lib/trans-publico";
import { nochePublica } from "@/lib/noche-publico";
import { inscPublica } from "@/lib/inscripciones-publico";
import { faqFe, fePublica, hoyFe } from "@/lib/fe-publico";
import { faqInm, hoyInm, inmPublica } from "@/lib/inmuebles-publico";
import { autosPublica, faqAutos, hoyAutos } from "@/lib/autos-publico";
import { contratoTexto } from "@/lib/deporte-comun";
import { edadTexto } from "@/lib/ninos-comun";
import { coverTexto, filaCorta, filaCuando, hNoche, LINEA_NOCHE } from "@/lib/noche-comun";
import { diaFiesta } from "@/lib/fiestas-comun";
import { resumenResenas } from "@/lib/resenas";
import { novedadesFicha } from "@/lib/novedades";
import { vacantesFicha } from "@/lib/jobs";
import { eventosDelOrganizador } from "@/lib/evt-publico";
import { idioma } from "@/lib/idioma";
import { textosT } from "@/lib/cms";
import { PieWeb } from "../../_legal/PieWeb";
import { ubicacion } from "@/lib/ubicacion";
import { Ficha } from "./Ficha";
import { FichaNueva } from "./FichaNueva";
import { FichaLimpia } from "./limpio/Puerta";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { CamionEntrada, FogonEntrada, PastelesEntrada, SemanaEntrada } from "./limpio/Entradas";
import { fogonDeFicha } from "@/lib/fogon-cliente";
import { pastelesDe } from "@/lib/medida";
import { PastelesPieza as PastelesPiezaDeSiempre } from "./PastelesPieza";
import { semanaEnFicha } from "@/lib/semana";
import { camionEnFicha } from "@/lib/camion";
import { CamionPieza as CamionPiezaDeSiempre } from "./Paradas";
import { diaTexto, horaPared } from "@/lib/encargos-comun";
import { SemanaPieza as SemanaPiezaDeSiempre } from "./SemanaPieza";
import { FogonPieza as FogonPiezaDeSiempre } from "./FogonPieza";
import { CFG_FICHA } from "@/lib/ficha-nueva";
import { BASE_URL } from "@/lib/correo";
import { auditar, staff } from "@/lib/admin";
import { tx } from "@/lib/db";
import { AvisoEquipo } from "./AvisoEquipo";
import { PaginaSeFue } from "../../NegocioSeFue";
import { negocioIdo } from "@/lib/negocio-se-fue";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd as usdC } from "@/lib/dinero-comun";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, lang] = await Promise.all([params, idioma()]);
  const f = await ficha(id, lang);
  // 9h · SEO: canónico y Open Graph con la foto de portada (lo público de la ficha).
  if (!f) return { title: "To'Latino" };
  const url = `${BASE_URL()}/n/${encodeURIComponent(f.id)}`;
  return { title: `${f.nombre} · To'Latino`, description: f.subsLinea, alternates: { canonical: url },
    openGraph: { title: f.nombre, description: f.subsLinea, type: "website", url, ...(f.fotos[0] ? { images: [{ url: f.fotos[0] }] } : {}) } };
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; p?: string; d?: string; h?: string; editar?: string; equipo?: string; plato?: string; producto?: string }> }) {
  const [{ id }, lang, u, sp] = await Promise.all([params, idioma(), yo(), searchParams]);
  const loc = await ubicacion(u);
  let f = await ficha(id, lang, loc);
  // 9n · «Ver como cliente» de un negocio que no está activo (oculto, suspendido, en borrador, cerrado): solo el equipo con neg:ver, desde el
  // 360° (?equipo=1), con aviso arriba y cada apertura en la auditoría. Para cualquier otra persona sigue sin existir. No cuenta como vista.
  let vistaEquipo = false;
  if (!f && sp.equipo === "1") {
    const s = await staff();
    if (s?.puede("neg", "ver")) {
      f = await ficha(id, lang, loc, { equipo: true });
      if (f) {
        vistaEquipo = true;
        const fid = f.id, st = f.situacion;
        await tx((c) => auditar(c, { actor: s.id, action: "negocio.ver_como_cliente", targetKind: "business", targetId: fid, after: { estado: st }, reason: "Ver como cliente (negocio no activo)" }));
      }
    }
  }
  if (!f) {
    // 9n-8 · La página de un negocio fusionado lleva al que quedó (enlaces viejos, guardados y buscadores).
    const into = await fusionadoEn(id);
    if (into) permanentRedirect(`/n/${into}`);
  }
  // H-1b (P2) · Un negocio que dejó de dar servicio: quien tiene algo vivo con él ve su aviso y lo suyo, también cuando su página sigue abierta para los demás (su dueño
  // pidió borrar la cuenta). Un negocio que sigue da null.
  if (!vistaEquipo) {
    const ido = u ? await negocioIdo(u.id, id) : null;
    if (ido) return <PaginaSeFue x={ido} es={lang === "es"} />;
  }
  if (!f) notFound();
  const [ua, ctx] = [(await headers()).get("user-agent"), await contexto()];
  const fid = f.id;
  if (!vistaEquipo) {
    after(() => registrarVista(fid, u?.id ?? null, ua, ctx.dev).catch(() => undefined));
    after(() => evento("ver_ficha", { ref: fid, ciudad: loc.c.id, userId: u?.id ?? null }, ctx));
  }
  const [evts, fav, menu, rsv, res, nov, jobs, svc, ofi, tienda, salud, prof, merc, fiesta, trans, noche, insc, fe, inm, dl, puestos, fila] = await Promise.all([
    // 6b · Ficha › Eventos: solo réplica de sus fechas vivas, en Pro.
    f.pro ? eventosDelOrganizador(f.id, u?.id ?? null, lang === "es") : Promise.resolve([]),
    guardados(u?.id ?? null, [f.id]),
    f.cat === "NEG-FOOD" ? menuPublico(f.id, lang, u?.id ?? null).then(conUnidades) : Promise.resolve(null),
    f.cat === "NEG-FOOD" ? rsvPublica(f.id, u?.id ?? null).then((x) => conSiglasDe(x, f.id, u?.id)) : Promise.resolve(null),
    resumenResenas(f.id, u?.id ?? null),
    f.pro ? novedadesFicha(f.id, u?.id ?? null) : Promise.resolve(null),
    f.pro ? vacantesFicha(f.id, u?.id ?? null) : Promise.resolve([]),
    f.cat === "NEG-BELL" || f.cat === "NEG-TIENDA" ? citasPublica(f.id, u?.id ?? null) : Promise.resolve(null),
    f.cat === "NEG-AUTO" || f.cat === "NEG-HOGAR" ? oficiosPublico(f.id, u?.id ?? null) : Promise.resolve(null),
    // Tiendas (4q): lo mismo que la Tienda de Auto y Hogar, con tallas y las horas que guarda la tienda (24/48/72).
    f.cat === "NEG-AUTO" || f.cat === "NEG-HOGAR" || f.cat === "NEG-TIENDA" || f.cat === "NEG-TRANS" ? Promise.all([tiendaPublica(f.id), tiendaVenta(f.id, u?.id ?? null), tiendaMia(u?.id ?? null, f.id), horasApartado(f.id), f.cat === "NEG-TIENDA" ? reglaPlan(f.id) : null, platosGuardadosDe(u?.id ?? null, f.id)]).then(async ([L, V, mia, horas, plan, g]) => ({ L, V, local: f.cat === "NEG-TIENDA" ? await vitrinaTienda(f.id, !!plan) : null, mia: { ...mia, pagoLinea: f.cat === "NEG-TIENDA" && await pagoRecogerDe(f.id), encargos: f.cat === "NEG-TIENDA" && V.some((x) => x.encargo) && await (await import("@/lib/apartados-encargo")).tomaEncargos(f.id) }, horas, plan, g, pop: f.cat === "NEG-TIENDA" ? await tiendaPopulares(f.id, V) : [] })) : Promise.resolve(null),
    // Doctores (4i): servicios con el precio según tu seguro, quién atiende y «Tu seguro».
    f.cat === "NEG-SALUD" ? saludPublico(f.id, u?.id ?? null) : Promise.resolve(null),
    // Profesionales (4k): el total (honorario + gobierno), la licencia y lo que no puede.
    f.cat === "NEG-PRO" ? proPublico(f.id) : Promise.resolve(null),
    // Mercados (4o): productos por libra, corte o punto, y si toma pedidos.
    f.cat === "NEG-MERC" ? Promise.all([mercPublico(f.id, u?.id ?? null).then(async (m) => m && { ...m, tarjeta: m.ord && (await tarjetaDe(f.id)).on }), catalogoMayoreo(f.id, u?.id ?? null)]).then(([mp, may]) => {
      // P-3 · Lo que va por caja sale en «Al por mayor», no en la lista de siempre.
      if (!mp || !may) return mp;
      const caja = new Set(may.productos.map((x) => x.id));
      return { ...mp, may, prods: mp.prods.filter((p) => !caja.has(p.id)), pop: mp.pop.filter((x) => !caja.has(x)) };
    }) : Promise.resolve(null),
    // Fiestas (4u): servicios con su forma de cobrar, el calendario real y «Tu fecha».
    f.cat === "NEG-FIESTA" ? fiestaPublico(f.id, u?.id ?? null) : Promise.resolve(null),
    // Transporte (4x): precio cerrado, la próxima salida con asientos y la licencia.
    f.cat === "NEG-TRANS" ? transPublico(f.id) : Promise.resolve(null),
    // Noche (4nb): el cover de esta noche, la fila con su hora, la lista y las mesas.
    f.cat === "NEG-NOCHE" ? nochePublica(f.id) : Promise.resolve(null),
    // Educación, Niños y Deporte (4ed): cursos, programas o membresías con sus grupos, la licencia del DHS y el contrato.
    f.cat === "NEG-EDU" || f.cat === "NEG-NINOS" || f.cat === "NEG-DEPORTE" ? inscPublica(f.id) : Promise.resolve(null),
    // Iglesias, Bienes Raíces y Venta de Autos (4id): horarios y servicios; propiedades con la zona (nunca la dirección); carros con el total en la puerta.
    f.cat === "NEG-FE" ? fePublica(f.id) : Promise.resolve(null),
    f.cat === "NEG-INMUEBLE" ? inmPublica(f.id) : Promise.resolve(null),
    f.cat === "NEG-DEALER" ? autosPublica(f.id) : Promise.resolve(null),
    // P-3 · Mercado de agricultores: los puestos (null si no lo es o el interruptor está apagado en su ciudad).
    f.cat === "NEG-MERC" ? mercadoPuestos(f.id) : Promise.resolve(null),
    f.cat === "NEG-FOOD" && f.pro ? filaPublica(f.id, u?.id ?? null) : Promise.resolve(null), // C-11a · la fila de hoy
  ]);
  // A-2 · HOY dice el pago como es: con tarjeta donde se pide o se aparta pagando en la app; si no, «en el local», como siempre.
  const conTarjeta = menu && !menu.vacio && menu.pide && menu.tarjeta ? { otra: menu.efectivo }
    : merc && merc.ord && merc.tarjeta ? { otra: merc.h.pk && merc.h.cash ? (merc.h.env ? "recoger" as const : "siempre" as const) : null }
    : tienda?.mia.pagoLinea ? { otra: "local" as const } : null;
  if (menu && !menu.vacio && menu.pide) f.hoy = hoyLoQueSePide(f.hoy, { dl: !!menu.estado.dlv || menu.estado.encargos.entrega, pk: menu.estado.modes.includes("pickup") || menu.estado.encargos.on }, lang); // COM-33
  if (conTarjeta) f.hoy = hoyConTarjeta(f.hoy, conTarjeta.otra, lang);
  // C-1 · Comida pide por su menú (o por encargo), Mercados por sus productos y Tiendas aparta lo que tiene en catálogo; sin eso, delivery o recoger es llamando.
  const conCupo = f.pro || (menu?.estado.freeLeft ?? 0) > 0; // Free con el tope del mes gastado: tampoco se pide en la app
  const sePideEnLaApp = !!(menu && !menu.vacio && conCupo && (menu.pide || menu.estado.encargos.on)) || !!merc?.ord || !!(merc && !merc.lleno && "may" in merc && merc.may) || (f.cat === "NEG-TIENDA" && !!tienda && tienda.L.length + tienda.V.length > 0);
  if (!sePideEnLaApp) f.hoy = f.cocinaNo ? hoyNoVende(f.hoy, lang) : hoySinPedidos(f.hoy, !!f.telefono, lang, !!merc?.lleno);
  // P-3 · Con puestos, lo que se aparta se paga en el puesto.
  if (puestos) f.hoy = { ...f.hoy, sub: lang === "es" ? "Pagas en el puesto." : "You pay at the stall." };
  // 4id · La tarjeta de Hoy, la FAQ, el rótulo de las reseñas y la variante sin local de las tres (neg-fe-kind / neg-inm-kind /
  // neg-dealer-kind post). El servidor decide: columnas con datos reales; la FAQ de Tu página gana a la automática.
  if (fe || inm || dl) {
    const es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), hoyTxt = f.semana.find((w) => w.hoy)?.v ?? "";
    const h = fe ? hoyFe(fe, es, hoyTxt) : inm ? hoyInm(inm, es, hoyTxt) : hoyAutos(dl!, es, hoyTxt);
    f.hoy = { ...f.hoy, sub: h.sub, cols: h.cols };
    if (fe) fe.td = h.cols; else if (inm) inm.td = h.cols; else if (dl) dl.td = h.cols;
    if (f.pro) {
      const auto = fe ? faqFe(fe, es) : inm ? faqInm(inm, es) : faqAutos(dl!, es);
      const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
      f.faqs = [...auto.filter((x) => !f.faqs.some((y) => norm(y.q) === norm(x.q))), ...f.faqs];
    }
    // Reseñas (fe L114, inm L99, dealer L115; §6 #13: la funeraria no cuenta verificadas porque no tiene operación en la app).
    if (res) res.negocio.verL = fe ? (fe.kind === "fun" || fe.kind === "tienda" ? { ok: null, no: E2("RESEÑAS DE VECINOS", "NEIGHBOR REVIEWS") } : { ok: E2("VERIFICADAS POR FECHA O CATECISMO", "VERIFIED BY DATE OR CATECHISM"), no: E2("RESEÑAS DE VECINOS QUE VAN · AQUÍ NO SE COBRA NI SE RESERVA", "REVIEWS FROM NEIGHBORS WHO GO · NOTHING TO PAY OR BOOK HERE") })
      : inm ? { ok: E2("VERIFICADAS POR VISITA O CITA", "VERIFIED BY VISIT OR BOOKING"), no: E2("RESEÑAS DE VECINOS · AÚN SIN VISITAS VERIFICADAS", "NEIGHBOR REVIEWS · NO VERIFIED VISITS YET") }
      : { ok: E2("VERIFICADAS POR PRUEBA DE MANEJO O CITA", "VERIFIED BY TEST DRIVE OR BOOKING"), no: E2("RESEÑAS DE VECINOS · AÚN SIN PRUEBAS VERIFICADAS", "NEIGHBOR REVIEWS · NO VERIFIED TEST DRIVES YET") };
    // Sin local (fe L152–153, inm L137–138, dealer L156). Un cuarto vive en la casa de quien lo renta: la ficha NUNCA lleva la dirección ni
    // el punto del negocio (guardián direccionAlConfirmar); la dirección llega al confirmar la visita.
    const radio = fe?.negocio.radio ?? inm?.negocio.radio ?? dl?.negocio.radio ?? null;
    const sinLocal = inm?.kind === "cuarto" ? { zona: radio ? E2(`Zona donde trabaja · hasta ${radio} mi`, `Service area · up to ${radio} mi`) : E2(`Cuartos en ${f.ciudad.charAt(0)}${f.ciudad.slice(1).toLowerCase()}`, `Rooms in ${f.ciudad.charAt(0)}${f.ciudad.slice(1).toLowerCase()}`), meta: E2("LA DIRECCIÓN TE LLEGA AL ACEPTAR LA VISITA", "ADDRESS SENT WHEN THE VISIT IS ACCEPTED") }
      : fe?.kind === "oracion" && radio ? { zona: `${fe.negocio.whatsapp ? E2("Por teléfono y WhatsApp", "By phone and WhatsApp") : E2("Por teléfono", "By phone")}${E2(` · va a hospitales hasta ${radio} mi`, ` · visits hospitals up to ${radio} mi`)}`, meta: E2("NO TIENE LOCAL · ATIENDE POR TELÉFONO", "NO OFFICE · BY PHONE") }
      : dl && !f.direccion && radio ? { zona: E2(`Zona donde trabaja · hasta ${radio} mi`, `Service area · up to ${radio} mi`), meta: E2("VA A DONDE ESTÁ EL CARRO", "COMES TO WHERE THE CAR IS") }
      : null;
    if (sinLocal) Object.assign(f, { direccion: null, lat: null, lng: null, zona: sinLocal.zona, direccionMeta: sinLocal.meta, amenK: E2("CÓMO TRABAJA", "HOW THEY WORK"), dist: "—", metaD: f.metaD.replace(/ · [\d.—]+ MI · /, " · ") });
  }
  // FAQ de Educación, Niños y Deporte (neg-edu-kind faq, neg-ninos-kind faq L26–39, neg-deporte-kind faq L35–54): salen de los servicios
  // y de Tu herramienta; si el negocio escribió la misma pregunta en Tu página, gana la suya.
  if (insc && f.pro) {
    const es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), ni = insc.ninos, dp = insc.dep;
    const purga = insc.rubro === "ninos" ? await valor("ninos_purga_dias") : 0; // 9n-5 · el plazo de Configuración, no el número escrito
    const auto = insc.rubro === "edu" ? [
      { q: E2("¿El precio incluye todo?", "Does the price include everything?"), a: E2("El precio del curso es el total: libros y examen incluidos o dichos aparte, antes de inscribirte.", "The course price is the total: books and exam included or listed separately, before you enroll.") },
      ...(insc.cursos.some((x) => x.k === "curso" && x.mat) ? [{ q: E2("¿Para qué es la matrícula?", "What is the registration fee for?"), a: E2("Aparta tu cupo y se descuenta del total. Si el grupo no abre, se devuelve completa.", "It holds your seat and comes off the total. If the group does not open, it is refunded in full.") }] : []),
      ...(insc.how.linea ? [{ q: E2("¿Hay clases en línea?", "Are there online classes?"), a: E2("Sí. El enlace les llega solo a los inscritos.", "Yes. Only enrolled students get the link.") }] : []),
      { q: E2("¿Me piden papeles o estatus?", "Do they ask for papers or status?"), a: E2("To’Latino no pide estatus ni seguro social para inscribirte.", "To’Latino does not ask for status or a social security number to enroll.") },
    ] : insc.rubro === "ninos" && ni ? [
      ...(ni.cuidado ? [{ q: E2("¿Tienen licencia del estado?", "Are you state licensed?"), a: ni.lic.estado === "valid" ? E2("Sí, de Pennsylvania (DHS). To’Latino la verificó y está a la vista en la página.", "Yes, from Pennsylvania (DHS). To’Latino verified it and it is shown on the page.") : E2("No hay una licencia del estado verificada en To’Latino: pregúntala antes de inscribir a tu niño.", "There is no verified state license on To’Latino: ask about it before enrolling your child.") },
        { q: E2("¿Aceptan el subsidio CCIS?", "Do you accept CCIS?"), a: ni.ccis ? E2("Sí. El estado paga una parte y te dicen lo que te toca antes de empezar.", "Yes. The state pays part and they tell you your share before you start.") : E2("No; pagas el precio de la semana.", "No; you pay the weekly price.") }] : []),
      { q: E2("¿Qué edades atienden?", "What ages do you serve?"), a: edadTexto(ni.edad, es) },
      { q: E2("¿Quién puede recoger al niño?", "Who can pick up my child?"), a: E2("Solo las personas autorizadas, siempre con identificación. La lista se entrega en persona.", "Only authorized people, always with ID. The list is handed in person.") },
      { q: E2("¿Qué datos de mi niño guarda To’Latino?", "What data about my child does To’Latino keep?"), a: E2(`Solo su nombre de pila, la edad o el grado y una nota, cifrados; se borran a los ${purga} días. Nunca la fecha de nacimiento, fotos ni datos médicos.`, `Only first name, age or grade and a note, encrypted; deleted after ${purga} days. Never birth date, photos or medical data.`) },
    ] : dp ? [
      ...(dp.memb ? [{ q: E2("¿Hay contrato?", "Is there a contract?"), a: contratoTexto({ contrato: dp.contrato, salir: dp.salir }, es) + "." }, ...(dp.inscripcion == null ? [] : [{ q: E2("¿Hay cuota de inscripción?", "Is there a signup fee?"), a: dp.inscripcion ? E2(`Sí: ${usdC(dp.inscripcion)}, una sola vez.`, `Yes: ${usdC(dp.inscripcion)}, once.`) : E2("No.", "No.") }])] : []),
      ...(dp.liga ? [{ q: E2("¿La cuota es por partido?", "Is the fee per game?"), a: E2("No: es de toda la temporada. Si la liga no abre, el depósito se devuelve completo.", "No: it covers the whole season. If the league does not open, the deposit is refunded in full.") },
        { q: E2("¿Aceptan jugadores sin equipo?", "Do you take players without a team?"), a: dp.sueltos ? E2("Sí: te inscribes solo y te ponen en un equipo.", "Yes: sign up alone and they place you on a team.") : E2("Solo equipos completos.", "Full teams only.") }] : []),
      { q: E2("¿Me pueden cobrar algo después?", "Can they charge me later?"), a: E2("No. Solo se cobra lo que ves aquí; nada que aparezca después en la tarjeta.", "No. Only what you see here; nothing showing up later on your card.") },
    ] : [];
    const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
    f.faqs = [...auto.filter((x) => !f.faqs.some((y) => norm(y.q) === norm(x.q))), ...f.faqs];
  }
  // FAQ de Fiestas (neg-fiesta-kind.js faq): la de la fecha y la del depósito salen del calendario y del panel; si el negocio
  // escribió la misma pregunta en Tu página, gana la suya.
  if (fiesta && f.pro) {
    const es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
    const libres = fiesta.cal.libres.map((d) => diaFiesta(d, es)).join(", ");
    const auto = [
      { q: E2("¿Está libre mi fecha?", "Is my date free?"), a: `${E2("Agrega tu fecha arriba y te lo decimos.", "Add your date above and we tell you.")}${libres ? E2(` Próximas libres: ${libres}.`, ` Next free: ${libres}.`) : ""}` },
      { q: E2("¿Qué pasa con el depósito?", "What about the deposit?"), a: fiesta.dep ? E2(`Se retienen ${usd(fiesta.dep)} al enviar la solicitud y se cobran cuando confirman; se descuentan del total. Si no confirman o proponen otra hora que no aceptas, se libera completo.`, `${usd(fiesta.dep)} is held when you send the request and charged once they confirm; credited to the total. If they do not confirm or propose another time you decline, it is fully released.`) : E2("No pide depósito.", "No deposit.") },
      { q: E2("¿Qué incluye el paquete?", "What does the package include?"), a: E2("Cada paquete dice lo que incluye. Lo que no está escrito, no está incluido.", "Each package lists what it includes. If it is not written, it is not included.") },
      { q: E2("¿Y si cancelo?", "What if I cancel?"), a: !fiesta.dep ? E2("Es gratis: no pagas depósito en la app.", "It is free: you pay no deposit in the app.") : E2(`Gratis hasta ${fiesta.cancel} días antes de la fiesta. Después, el depósito se queda con el negocio.`, `Free up to ${fiesta.cancel} days before the party. After that, the business keeps the deposit.`) },
    ];
    const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
    f.faqs = [...auto.filter((x) => !f.faqs.some((y) => norm(y.q) === norm(x.q))), ...f.faqs];
  }
  // FAQ de Transporte (neg-trans-kind.js faq): el precio cerrado, la cancelación y lo que dice su herramienta; gana la de Tu página.
  if (trans && f.pro) {
    const es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), h = trans.h;
    const auto = [
      { q: E2("¿El precio puede cambiar?", "Can the price change?"), a: E2("No. El precio es cerrado antes de salir: lo que pagas al reservar es todo.", "No. The price is fixed before leaving: what you pay when booking is everything.") },
      { q: E2("¿Y si cancelo?", "What if I cancel?"), a: E2("Gratis hasta 24 horas antes. Después, se cobra la mitad. Si el negocio no sale, te devolvemos todo.", "Free up to 24 hours before. After that, half is charged. If the business does not run, you get everything back.") },
      ...(h?.bags && trans.servicios.some((x) => x.k === "asiento") ? [{ q: E2("¿Cuántas maletas puedo llevar?", "How many bags can I bring?"), a: `${E2(`${h.bags} maletas incluidas por persona.`, `${h.bags} bags included per person.`)}${h.extraBag != null ? E2(` La extra cuesta ${usdC(h.extraBag)} y se paga al reservar.`, ` An extra bag is ${usdC(h.extraBag)}, paid when booking.`) : E2(" No venden maleta extra.", " No extra bags sold.")}` }] : []),
      ...(h && (h.tieneCaja || h.kind === "caja") && h.shipDay ? [{ q: E2("¿Cuánto tarda en llegar?", "How long does it take?"), a: E2(`Sale ${({ sab: "el sábado", mie: "el miércoles", "15d": "cada 15 días" } as Record<string, string>)[h.shipDay]}${h.shipWeeks ? ` y llega en ${h.shipWeeks.replace("-", " a ")} semanas` : ""}.`, `Ships ${({ sab: "on Saturday", mie: "on Wednesday", "15d": "every 2 weeks" } as Record<string, string>)[h.shipDay]}${h.shipWeeks ? ` and arrives in ${h.shipWeeks.replace("-", " to ")} weeks` : ""}.`) }] : []),
      ...(h?.nino ? [{ q: E2("¿Tienen asiento de niño?", "Do you have a child seat?"), a: E2("Sí, sin costo si lo pides al reservar.", "Yes, free if you ask when booking.") }] : []),
    ];
    const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
    f.faqs = [...auto.filter((x) => !f.faqs.some((y) => norm(y.q) === norm(x.q))), ...f.faqs];
  }
  // FAQ de Noche (neg-noche-kind.js faq L22–47): el cover, la identificación, la lista, la fila, «¿y si me cobran más?» y el mínimo;
  // sale de «Esta noche» y de los servicios. Si el negocio escribió la misma pregunta en Tu página, gana la suya.
  if (noche && f.pro && !noche.porFecha) {
    const es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), e = noche.noche, lista = noche.servicios.find((s) => s.k === "lista");
    const auto = [
      { q: E2("¿Cuánto es el cover?", "How much is the cover?"), a: e ? `${coverTexto(e, es)}. ${LINEA_NOCHE[es ? "es" : "en"]}` : E2("Aún no lo publica en To’Latino: pregúntalo en la puerta.", "Not posted on To’Latino yet: ask at the door.") },
      { q: E2("¿Qué identificación piden?", "What ID do they ask for?"), a: E2(`Licencia, pasaporte o ID del estado vigente. Edad: ${e?.edad ?? 21}+. Sin identificación no entras, aunque estés en la lista.`, `A valid license, passport or state ID. Age: ${e?.edad ?? 21}+. No ID, no entry, even if you are on the list.`) },
      ...(lista && lista.until != null ? [{ q: E2("¿Hasta qué hora vale la lista?", "Until what time is the list valid?"), a: E2(`Hasta las ${hNoche(lista.until)}. Anotarte no cobra nada; después de esa hora pagas el cover normal.`, `Until ${hNoche(lista.until)}. Joining costs nothing; after that time you pay the regular cover.`) }] : []),
      ...(noche.fila ? [{ q: E2("¿Cómo está la fila?", "How is the line?"), a: `${filaCorta(noche.fila, es)}. ${filaCuando(noche.fila, es)}` }] : []),
      { q: E2("¿Y si en la puerta me cobran más?", "What if the door charges more?"), a: E2("Si te cobran más de lo publicado aquí, pide ayuda en To’Latino: miramos el cover que el local publicó esa noche y el local te devuelve la diferencia.", "If they charge more than posted here, ask for help on To’Latino: we check the cover the venue posted that night and the venue refunds the difference.") },
      ...(noche.mesas ? [{ q: E2("¿El mínimo de mesa es un cargo extra?", "Is the table minimum an extra fee?"), a: E2("No. El mínimo es lo que se consume en la noche; si dejaste depósito, se descuenta de tu cuenta.", "No. The minimum is what you spend during the night; any deposit comes off your bill.") }] : []),
    ];
    const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
    f.faqs = [...auto.filter((x) => !f.faqs.some((y) => norm(y.q) === norm(x.q))), ...f.faqs];
  }
  // FAQ de Tiendas (23 dic): lo que el dueño dijo al darse de alta o en Tu herramienta (cambios, envío, apartado). Lo que no dijo no sale; gana la de Tu página.
  if (f.cat === "NEG-TIENDA" && f.pro) {
    const es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), h = await (await import("@/lib/retail")).herramientaRetail(f.id);
    const auto = h?.rubro === "tienda" ? [
      ...(h.dev ? [{ q: E2("¿Aceptan cambios y devoluciones?", "Do you take exchanges and returns?"), a: E2(`Sí, dentro de ${h.dev} días de tu compra.`, `Yes, within ${h.dev} days of your purchase.`) }] : []),
      ...(h.ship ? [{ q: E2("¿Cuánto cuesta el envío?", "How much is shipping?"), a: h.shipFee ? E2(`${usdC(h.shipFee)} por pedido.`, `${usdC(h.shipFee)} per order.`) : E2("Es gratis.", "It is free.") }] : []),
    ] : [];
    const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
    f.faqs = [...auto.filter((x) => !f.faqs.some((y) => norm(y.q) === norm(x.q))), ...f.faqs];
  }
  // Al volver de «Entra» la pestaña conserva personas, día y hora; «Cambiar» trae la solicitud a editar.
  const num = (x?: string) => (x && /^\d{1,4}$/.test(x) ? Number(x) : undefined);
  // C-007 · el interruptor de Configuración › Negocios (0170): con 0, todos los Pro vuelven a la ficha de siempre al momento.
  const fichaNueva = f.pro && CFG_FICHA[f.cat] ? (await valor("ficha_nueva_pro")) === 1 : false;
  const limpio = await clienteLimpio();
  const secciones = limpio && f.cat === "NEG-TIENDA" ? await seccionesTienda(f.id) : [];
  // 30 dic (MG) · Las entradas de Comida con el diseño nuevo: mismas props y mismos enlaces (limpio/Entradas.tsx).
  const CamionPieza = limpio ? CamionEntrada : CamionPiezaDeSiempre, FogonPieza = limpio ? FogonEntrada : FogonPiezaDeSiempre, SemanaPieza = limpio ? SemanaEntrada : SemanaPiezaDeSiempre, PastelesPieza = limpio ? PastelesEntrada : PastelesPiezaDeSiempre;
  const rsvInicial = { p: num(sp.p), i: num(sp.d), h: num(sp.h), editar: sp.editar && /^R-\d{1,10}$/.test(sp.editar) ? sp.editar : undefined };
  const t = (await textosT(lang)).ficha;
  // F-3 · La venta con fecha abierta, encima del menú (solo comida).
  const fv = f.cat === "NEG-FOOD" && !vistaEquipo ? await fogonDeFicha(f.id) : null, pm = f.cat === "NEG-FOOD" && !vistaEquipo ? await pastelesDe(f.id) : []; // C-7c · y sus pasteles a la medida, una sección más
  const sem = f.cat === "NEG-FOOD" && !vistaEquipo ? await semanaEnFicha(f.id) : null; // C-10 · y su comida por semana
  const cam = f.cat === "NEG-FOOD" && !vistaEquipo ? await camionEnFicha(f.id, u?.id ?? null) : null; // C-9 · y, si es un camión, sus paradas
  if (cam?.solo) { // Su horario es dónde está: lo dice arriba en vez de «Cerrado».
    const c = cam.L[0], a = c?.estado === "aqui", va = !a && !!c?.tarde, e2 = (x: string, y: string) => dosIdiomas(lang === "es", x, y);
    f.abierto = a; f.estadoCorto = a ? e2("Aquí ahora", "Here now") : va ? e2("Va tarde", "Running late") : c ? e2(`Llega ${c.hoy ? "hoy" : `el ${diaTexto(c.dia).es}`}`, `Arrives ${c.hoy ? "today" : diaTexto(c.dia).en}`) : e2("Sin paradas", "No stops");
    const nota = a ? e2(`hasta las ${horaPared(c!.hasta)}`, `until ${horaPared(c!.hasta)}`) : va ? "" : c ? e2(`a las ${horaPared(c.desde)}`, `at ${horaPared(c.desde)}`) : "";
    f.estadoResto = nota ? `· ${nota}` : ""; f.estadoNota = nota.toUpperCase(); f.estado = `${f.estadoCorto}${nota ? ` ${nota}` : ""}`;
    f.hoy = { ...f.hoy, title: f.estado, dot: a ? "var(--tl-open)" : "var(--tl-danger)", cols: [], sub: menu?.estado.camion?.paradas.length ? e2("Pide y paga con tarjeta. Recoges en su parada.", "Order and pay by card. Pick up at its stop.") : e2("Vende en sus paradas.", "It sells at its stops.") };
  }
  const piezaCam = cam ? <CamionPieza negocio={f.id} L={cam.L} sigue={cam.sigue} sesion={!!u} pide={!!menu?.estado.camion?.paradas.length} es={lang === "es"} /> : null;
  const fogon = cam || fv || sem || pm.length ? <div className="flex flex-col gap-6">{piezaCam}{fv ? <FogonPieza f={fv} es={lang === "es"} /> : null}{sem ? <SemanaPieza negocio={f.id} s={sem} es={lang === "es"} /> : null}{pm.length ? <PastelesPieza L={pm} es={lang === "es"} /> : null}</div> : null;
  // 9t-2 · Buscar abre un plato directo en su hoja (?plato=<id>): la ficha lo abre al hidratar si su menú lo tiene y se puede pedir.
  const platoInicial = sp.plato && /^\d{1,19}$/.test(sp.plato) ? sp.plato : undefined;
  // 9t · ?producto=<id> (de vuelta de entrar con el corazón, o desde Mi cuenta › Guardados): la hoja del producto del mercado o de la tienda.
  const productoInicial = sp.producto && /^\d{1,19}$/.test(sp.producto) ? sp.producto : undefined;
  // 9h · schema.org/LocalBusiness: lo que dice la ficha (nombre, teléfono público, dirección si tiene local, el punto público y la portada), sin datos de nadie.
  const ld = { "@context": "https://schema.org", "@type": "LocalBusiness", name: f.nombre, url: `${BASE_URL()}/n/${encodeURIComponent(f.id)}`,
    ...(f.subsLinea ? { description: f.subsLinea } : {}), ...(f.telefono ? { telephone: f.telefono } : {}), ...(f.fotos[0] ? { image: f.fotos[0] } : {}),
    ...(f.direccion ? { address: { "@type": "PostalAddress", streetAddress: f.direccion, addressRegion: f.estadoUS, addressCountry: "US" } } : {}),
    ...(f.lat != null && f.lng != null ? { geo: { "@type": "GeoCoordinates", latitude: f.lat, longitude: f.lng } } : {}) };
  return (
    <>
    {vistaEquipo ? null : <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
    {vistaEquipo ? <AvisoEquipo es={lang === "es"} estado={f.situacion} /> : null}
    {/* C-005 · Ficha nueva (cambios.md · paquete C-005 → C-008): solo Pro y solo las categorías que ya tienen su versión nueva. Free sigue con la de siempre. */}
    {/* 30 dic (LV, MG) · La página nueva (Pro y Free), solo con cliente.limpio encendido; se baja aparte (limpio/Puerta.tsx). Apagado, las dos de siempre. */}
    {limpio ? <FichaLimpia secciones={secciones} fogon={fogon} camion={piezaCam} fila={fila} puestos={puestos} f={{ ...f, guardado: fav.has(f.id) }} svc={svc} menu={menu} rsv={rsv} ofi={ofi} salud={salud} prof={prof} merc={merc} fiesta={fiesta} trans={trans}
      noche={noche} insc={insc} fe={fe} inm={inm} dl={dl} tienda={tienda} resenas={res} novedades={nov && nov.posts.length ? nov : null} jobs={jobs} eventos={evts}
      dib={ofi ? { fotos: <DibujoCliente k="k-recibo" n={44} />, compara: <DibujoCliente k={ofi.rubro === "auto" ? "i-ac-taller" : "i-hc-handy"} n={44} />, pieza: <DibujoCliente k="i-ac-piezas" n={44} />, mover: <DibujoCliente k="i-truck" n={44} /> } : merc ? { compra: <IconoCliente k="mercado" n={92} /> } : menu ? { compra: <DibujoCliente k="k-pedidos" n={92} /> } : undefined}
      sesion={!!u} es={lang === "es"} tabInicial={sp.tab} platoInicial={platoInicial} productoInicial={productoInicial} rsvInicial={rsvInicial} t={{}} /> : null}
    {limpio ? null : <>{f.pro && CFG_FICHA[f.cat] && fichaNueva ? (
      <FichaNueva fogon={fogon} camion={piezaCam} fila={fila} puestos={puestos} f={{ ...f, guardado: fav.has(f.id) }} svc={svc} menu={menu} rsv={rsv} ofi={ofi} salud={salud} prof={prof} merc={merc} fiesta={fiesta} trans={trans}
        noche={noche} insc={insc} fe={fe} inm={inm} dl={dl} tienda={tienda} resenas={res} novedades={nov && nov.posts.length ? nov : null} jobs={jobs} eventos={evts}
        sesion={!!u} es={lang === "es"} tabInicial={sp.tab} platoInicial={platoInicial} productoInicial={productoInicial} rsvInicial={rsvInicial}
        t={{ ...t, photosAll: f.nFotos === 1 ? t.photosOne : t.photosN.replace("{n}", String(f.nFotos)) }} />
    ) : (
    <Ficha
      fogon={fogon} camion={piezaCam}
      fila={fila}
      puestos={puestos}
      f={{ ...f, guardado: fav.has(f.id) }}
      menu={menu}
      rsv={rsv}
      svc={svc}
      ofi={ofi}
      salud={salud}
      prof={prof}
      merc={merc}
      fiesta={fiesta}
      trans={trans}
      noche={noche}
      insc={insc}
      fe={fe}
      inm={inm}
      dl={dl}
      tienda={tienda}
      resenas={res}
      novedades={nov && nov.posts.length ? nov : null}
      jobs={jobs}
      eventos={evts}
      rsvInicial={rsvInicial}
      sesion={!!u}
      es={lang === "es"}
      tabInicial={sp.tab}
      platoInicial={platoInicial}
      productoInicial={productoInicial}
      t={{
        ...t,
        photosAll: f.nFotos === 1 ? t.photosOne : t.photosN.replace("{n}", String(f.nFotos)),
        photoCount: f.nFotos === 1 ? t.photoCountOne : t.photoCount.replace("{n}", String(f.nFotos)),
        relSub: t.relSub.replace("{n}", f.nombre),
      }}
    />
    )}</>}
    <PieWeb />
    </>
  );
}
