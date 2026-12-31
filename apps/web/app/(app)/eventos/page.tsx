import { after } from "next/server";
import { yo } from "@/lib/cuenta";
import { idioma } from "@/lib/idioma";
import { anchoInicial } from "@/lib/ancho";
import { contexto } from "@/lib/eventos";
import { carteleraFilas, carteleraTarjetas, misRsvpN, patrocinadosEventos, type TarjetaEvt } from "@/lib/evt-publico";
import { armarCartelera, filtrosPuestos, leerEstado } from "@/lib/evt-cartelera";
import { diaCorto, hora } from "@/lib/evt-comun";
import { misBoletosN } from "@/lib/boletos";
import { contarVistas } from "@/lib/patrocinio";
import { ubicacion } from "@/lib/ubicacion";
import { PantallaPronto } from "../PantallaPronto";
import { Eventos, type FlyerDato } from "./Eventos";
import { PieWeb } from "../_legal/PieWeb";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { titulo } from "@/lib/titulo";
import { clienteLimpio } from "@/lib/cliente-limpio";
import { IconoCliente } from "@tolatino/ui/limpio-iconos";
import { CarteleraVista } from "./limpio/PuertaEventos";

export const dynamic = "force-dynamic";
export const generateMetadata = titulo("Eventos · To'Latino", "Events · To'Latino", { description: "Fiestas, shows, clases, cultos y eventos de la comunidad cerca de ti, con filtros por día, género, precio y edad." });

/* APP-EVT-BUSQ · C-022 (canvas, «To'Latino Eventos búsqueda»; reemplaza la de C-003): la cartelera con filtros. El estado vive en la dirección
   (?dia ?cuando ?i ?precio ?edad ?lugar ?dist ?orden ?p) y el servidor lo valida contra listas cerradas (lib/evt-cartelera.ts · leerEstado). UNA consulta
   ligera trae una fila por fecha viva de la ciudad (carteleraFilas); de ahí salen los eventos, el número de cada opción y de cada día, sin una consulta por
   opción; solo las tarjetas de la página se piden completas (carteleraTarjetas). 12 por página en la computadora y 8 en el teléfono (lib/ancho). Patrocinados:
   los de la base (pagados y activos), solo cuando no se filtra, con su conteo de vistas. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, lang, u, ancho] = await Promise.all([searchParams, idioma(), yo(), anchoInicial()]);
  const loc = await ubicacion(u);
  if (loc.c.status !== "on") return <PantallaPronto loc={loc} lang={lang} userId={u?.id ?? null} />;
  const es = lang === "es", E2 = (a: string, b: string) => dosIdiomas(es, a, b), movil = ancho < 1024;
  const { D, filas, fijados } = await carteleraFilas(loc);
  const s = leerEstado(sp, D.hoy), c = armarCartelera(filas, s, D, movil, fijados), filtrando = filtrosPuestos(s) > 0;
  const [tarjetas, spon0, misRsvp, misBol, ctx] = await Promise.all([
    carteleraTarjetas(loc, c.pagina_ids, u?.id ?? null, es),
    // Patrocinados: solo sin filtros (se esconde al filtrar); la vitrina la decide el servidor, como siempre. Salen 3.
    filtrando ? Promise.resolve([]) : patrocinadosEventos(loc, u?.id ?? null, es),
    misRsvpN(u?.id ?? null), misBoletosN(u?.id ?? null), contexto(),
  ]);
  const spon = spon0.slice(0, 3);
  // Vistas de Patrocinados: una por persona (o dispositivo) y día por patrocinio, después de responder; los robots no cuentan.
  if (spon.length && !ctx.robot) after(() => contarVistas("evento", spon.map((x) => x.sid), u?.id ?? null, u ? null : ctx.dev));

  // El día del flyer: «HOY» o «VIE 25» (en el idioma de quien mira).
  const diaDe = (k: TarjetaEvt) => { if (k.ldate === D.hoy) return E2("HOY", "TODAY"); const t = diaCorto(k.ldate, es).split(" "); return `${t[0]} ${es ? t[1] : t[2]}`.toUpperCase(); };
  const plano = (k: TarjetaEvt): FlyerDato => ({ id: k.id, href: k.href, titulo: k.title, foto: k.img, dia: diaDe(k), edad: k.edad ? `${k.edad}+` : null, precio: k.price, gratis: k.free, hora: hora(k.h0), lugar: k.venue,
    van: k.van > 0 ? E2(`${k.van} van`, `${k.van} going`) : "" });
  const nueva = (await clienteLimpio()) ? { Vista: CarteleraVista, tarjetas, patros: spon, dib: <IconoCliente k="k-boleto" n={76} /> } : {};
  return (<>
    <Eventos {...nueva} es={es} movil={movil} ciudad={loc.c.name} estado={loc.c.state} s={s} c={c} hoy={D.hoy} items={tarjetas.map(plano)} bol={misBol} rsvp={misRsvp}
      spon={spon.map((k) => ({ ...plano(k), sid: k.sid }))} />
    <PieWeb />
  </>);
}
