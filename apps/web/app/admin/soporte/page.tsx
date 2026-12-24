import { conBusqueda } from "@/lib/busqueda";
import { requerir } from "@/lib/admin";
import { idioma } from "@/lib/idioma";
import { casoEquipo, horario, kpisSoporte, listaMacros, listaSoporte, plazoDicho, type TabSop } from "@/lib/soporte-equipo";
import { TEMAS, horarioEquipo, type Tema } from "@/lib/soporte-comun";
import { guardiaDe } from "@/lib/guardia";
import { SoporteAdmin } from "../SoporteAdmin";

/* 7b · Super Admin › Soporte (ADM-SOP; Super Admin.dc.html secSop + la ficha `ticket`; hueco #5: la sección del menú lleva a esta cola).
   ?tab=open|mine|esc|res|macros · ?q= buscar (TK-…, nombre o negocio) · ?f=alta|venc · ?tema= · ?antes= cursor de Resueltos · ?caso=TK-… la ficha.
   Ver = sop:ver; todo lo demás lo revisa el servidor en cada acción (lib/soporte-equipo.ts). 7g · copiloto = si sale «Sugerir respuesta con El Compa». */
const TABS = new Set(["open", "mine", "esc", "res", "macros", "correo"]); // 9l · «correo»: los correos que entraron a Soporte
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requerir("sop", "ver");
  const sp = conBusqueda("/admin/soporte", await searchParams, s.id);
  const tab = (TABS.has(sp.tab ?? "") ? sp.tab : "open") as TabSop | "macros" | "correo";
  const tema = sp.tema && TEMAS[sp.tema as Tema] ? (sp.tema as Tema) : null;
  const [lista, k, caso, macros, h, guardia] = await Promise.all([
    tab === "macros" || tab === "correo" ? Promise.resolve({ filas: [], sig: null }) : listaSoporte(s, { tab, q: sp.q ?? "", alta: sp.f === "alta", venc: sp.f === "venc", tema, antes: sp.antes ?? null }),
    kpisSoporte(s),
    sp.caso ? casoEquipo(s, String(sp.caso)) : Promise.resolve(null),
    tab === "macros" ? listaMacros(s) : Promise.resolve([]),
    horario(),
    guardiaDe(s),
  ]);
  const correos = tab === "correo" ? await (await import("@/lib/correo/entrante")).correosEntrantes(s.cities, s.id) : [];
  const es = (await idioma()) !== "en";
  const plazo = caso && caso.equipo ? await plazoDicho(caso.due, null, es) : null;
  // 7g · «Sugerir respuesta con El Compa» solo si quien mira puede responder, el caso sigue abierto y el copiloto está (nivel, canal, ciudad,
  // negocio, tope). Lectura barata y siempre con .catch: apagado, al tope o con un error, la ficha es la de siempre.
  const copiloto = caso && caso.status !== "resolved" && caso.status !== "merged" && !caso.suyoP && !caso.suyoN && s.puede("sop", "ver") && s.puede("sop", "editar")
    ? await import("@/lib/compa/copiloto").then((m) => m.copilotoDisponible({ ciudad: caso.ciudad, negocio: caso.negocio?.id ?? null })).catch(() => false) : false;
  return <SoporteAdmin tab={tab} filas={lista.filas} sig={lista.sig} kpis={k} caso={caso} plazo={plazo} macros={macros} q={sp.q ?? ""} f={sp.f ?? null} tema={tema}
    horario={horarioEquipo(h, es)} casoPedido={sp.caso ?? null} copiloto={copiloto} correos={correos} guardia={guardia}
    puede={{ editar: s.puede("sop", "editar"), aprobar: s.puede("sop", "aprobar"), devolver: s.puede("sop", "editar") || s.puede("tx", "aprobar"), usr: s.puede("usr", "ver"), neg: s.puede("neg", "ver"), tx: s.puede("tx", "ver") }} />;
}
