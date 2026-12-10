import { requerir } from "@/lib/admin";
import { listaEspera, resumen, semilla } from "@/lib/crecimiento/admin";
import { campanasAdmin } from "@/lib/crecimiento/campanas";
import { destacadosAdmin } from "@/lib/crecimiento/destacados";
import { enlacesAdmin } from "@/lib/crecimiento/enlaces";
import { promotoresAdmin } from "@/lib/crecimiento/promotores";
import { valores } from "@/lib/config";
import { db } from "@/lib/db";
import { susNegocios } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import type { PatAdm } from "@/lib/patrocinio";
import { Crecimiento, type DatosCrec, type Pest } from "../Crecimiento";

/* 9h · Super Admin › Crecimiento (ADM-MKT; prototipo secMkt: Semilla · Promotores · Campañas · Destacados · Patrocinios (C-002) · Enlaces y QR, más la Lista de espera de la landing).
   ver = mkt:ver; cambiar = mkt:editar; aprobar campañas y la fecha de la landing = mkt:aprobar (lo revisa cada acción en el servidor). ?t=<pestaña>&c=<ciudad>
   (vacío = todas las de quien mira) &desde=<cursor>. Solo se carga la pestaña abierta. */
const PESTANAS: Pest[] = ["seed", "promo", "camp", "feat", "pat", "links", "lista"];
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("mkt", "ver");
  const [sp, l] = await Promise.all([searchParams, idioma()]);
  const t: Pest = PESTANAS.includes(sp.t as Pest) ? (sp.t as Pest) : "seed";
  const cs = (await db().query<{ id: string; name: string; status: string }>(`select id, name, status from cities where status <> 'off' and (cardinality($1::text[]) = 0 or id = any($1::text[])) order by sort`, [s.cities])).rows;
  const c = cs.find((x) => x.id === sp.c)?.id ?? null;
  const cf = c ?? cs[0]?.id ?? "hzl";   // lo que necesita una ciudad (destacados, crear): la elegida o la primera
  const desde = sp.desde ?? null;
  // 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (1)) · Patrocinios: sus negocios, una vez por página; «suyo» por fila con el negocio que mira «Terminar» (el
  // del patrocinio; en un evento, el del evento). Sin «Terminar» y lo dice. Guardián equipoNoActuaSobreSuNegocio.
  const mios = t === "pat" ? await susNegocios(db(), s.id) : null;
  // (P3) En un evento, el negocio del evento Y el que lo pagó (x.negocio: a quien vuelve lo no usado), como terminarPorAdminEvento.
  const conSuyo = <T extends { filas: PatAdm[] }>(r: T): T => ({ ...r, filas: r.filas.map((x) => ({ ...x, suyo: !!mios && (mios.has(x.negocio) || (x.kind === "evento" && mios.has(x.negEvento ?? ""))) })) });
  const d: DatosCrec = {
    t, ciudad: c, ciudadForm: cf, ciudades: cs, kpi: await resumen(s, c),
    puede: { editar: s.puede("mkt", "editar"), aprobar: s.puede("mkt", "aprobar"), todas: !s.cities.length },
    seed: t === "seed" ? await semilla(s, c) : null,
    promo: t === "promo" ? await promotoresAdmin(s, c) : null,
    // 10 dic · y si los SMS de promoción salen (Configuración › Avisos y canales: sms_promociones), para decirlo al elegir el canal SMS.
    camp: t === "camp" ? { ...(await campanasAdmin(s, c, desde)), smsPromo: (await valores("sms_promociones")).sms_promociones === 1 } : null,
    feat: t === "feat" ? await destacadosAdmin(s, cf, l === "es") : null,
    links: t === "links" ? await enlacesAdmin(s, c, desde) : null,
    // C-002 · Patrocinios: lo vivo primero (o lo terminado, o todo), por ciudad, con cursor; puestos y precios de Configuración › Crecimiento.
    pat: t === "pat" ? { ...conSuyo(await (await import("@/lib/patrocinio")).patrociniosAdmin(s.cities, c, l, desde, sp.e === "terminados" || sp.e === "todos" ? sp.e : "vivos")), e: sp.e === "terminados" || sp.e === "todos" ? sp.e : "vivos",
      precios: await (await import("@/lib/patrocinio")).preciosNegocio(),
      // C-003 · El grupo Eventos: los patrocinios de eventos (Eventos › el evento › Patrocinar), con su propio cursor (?desdeE=).
      ev: conSuyo(await (await import("@/lib/patrocinio-evento")).patrociniosEventosAdmin(s.cities, c, l, sp.desdeE ?? null, sp.e === "terminados" || sp.e === "todos" ? sp.e : "vivos")),
      preciosEvt: await (await import("@/lib/patrocinio-evento")).preciosEvento() } : null,
    lista: t === "lista" ? await listaEspera(s, c, desde) : null,
    ver: sp.ver ?? null,
  };
  return <Crecimiento key={`${t}${c}${desde}${sp.desdeE ?? ""}`} d={d} l={l} />;
}
