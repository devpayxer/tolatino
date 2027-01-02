import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { yo } from "@/lib/cuenta";
import { db } from "@/lib/db";
import { misDirecciones } from "@/lib/direcciones";
import { idioma } from "@/lib/idioma";
import { misTarjetas } from "@/lib/cobros";
import { llamadaDisponible } from "@/lib/llamada";
import { llave } from "@/lib/llaves-proveedores";
import { mandaosAnteriores, seguimientoMandao, tuGente, tusMandaos } from "@/lib/mandao-cliente";
import { vueltaRetenida } from "@/lib/mandao-vuelta";
import { vistaFila, vistaGente, vistaSeg, vistaSemana } from "@/lib/mandao-vista";
import { pasarela } from "@/lib/pagos/pasarela";
import { envioDeQuienPide } from "@/lib/reparto-envios";
import { segundaEtapaAbierta } from "@/lib/reparto-etapa";
import { ubicacion } from "@/lib/ubicacion";
import { Mandao } from "./Mandao";
import type { Inicio, Lista } from "./tipos";
import { zonaDePersona } from "@/lib/zona-servidor";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mandao · To'Latino" };

/* 9w-11 · /mandao (diseño R-002, Mandao-App.dc.html): el inicio, el asistente y el seguimiento (?n=MD-…). Solo con cuenta. TODO lo decide el servidor
   (lib/mandao-cliente.ts): tu gente, tus Mandaos, el seguimiento, el precio. La pantalla lo enseña. */
export default async function Page({ searchParams }: { searchParams: Promise<{ n?: string; antes?: string }> }) {
  const [u, lang, sp] = await Promise.all([yo(), idioma(), searchParams]);
  if (!u?.first_name) redirect(`/entrar?volver=${encodeURIComponent("/mandao")}`);
  const loc = await ubicacion(u);
  // 9dd-5 · Mandao es de la segunda etapa del reparto (decisión BN): con la etapa 1 la ruta responde «llega pronto» y no lee nada de Mandao (ni tu gente ni tus Mandaos).
  if (!(await segundaEtapaAbierta())) {
    const sin: Inicio = { gente: [], enCurso: [], anteriores: [], siguiente: null, semanas: [], lista: null, miDireccion: null, ciudad: loc.c.name, ciudadId: loc.c.id, tz: loc.c.tz, encendido: false, pronto: true, pago: null, cancelGratisMin: 0 };
    return <Mandao es={lang === "es"} nombre={u.first_name} inicio={sin} seguir={null} noExiste={false} />;
  }
  const n = typeof sp.n === "string" && /^MD-\d{1,12}$/.test(sp.n) ? sp.n : null;
  if (n) {
    const e = await envioDeQuienPide(u.id, n), s = await seguimientoMandao(u.id, n, e);
    const tramoId = s && e ? e.tramos[s.tramo.seq - 1]?.id ?? null : null;
    const llamar = tramoId && s?.repartidor ? (await llamadaDisponible({ userId: u.id }, tramoId)).includes("driver") : false;
    // 9w-12k2 · Nadie lo tomó con ida y vuelta: la vuelta (tramo 2) sigue retenida hasta que el barrido la suelta (~2 min). El servidor lo mira; la pantalla solo lo dice.
    // Si el barrido ya no la suelta («trabada»), dice lo de lo retenido: el equipo lo revisa (hay alerta), no «en unos minutos».
    const vu = s?.estado === "sin_repartidor" && s.vuelta && !s.retenido ? await vueltaRetenida(u.id, n) : null, soltando = vu === "soltando";
    const vacio = await inicio(u.id, loc.c.id, loc.c.name, loc.c.tz);
    return <Mandao es={lang === "es"} nombre={u.first_name} inicio={vacio} seguir={s ? vistaSeg(vu === "trabada" ? { ...s, retenido: true } : s, e, { mandao: [], zonas: { tz: e?.tz ?? loc.c.tz, yo: await zonaDePersona(u.id) }, llamar, soltando }) : null} noExiste={!s} />;
  }
  const antes = typeof sp.antes === "string" ? sp.antes.slice(0, 200) : null;
  return <Mandao es={lang === "es"} nombre={u.first_name} inicio={await inicio(u.id, loc.c.id, loc.c.name, loc.c.tz, antes)} seguir={null} noExiste={false} />;
}

async function inicio(userId: string, ciudadId: string, ciudad: string, tz: string, antes: string | null = null): Promise<Inicio> {
  const [g, t, ant, dirs, flag, lista, modo] = await Promise.all([
    tuGente(userId), tusMandaos(userId), antes ? mandaosAnteriores(userId, antes) : Promise.resolve(null), misDirecciones(userId),
    db().query<{ on: boolean; gratis: number }>(`select flag_en_ciudad('reparto.mandao', $1) as on, cfg_int('mandao_cancelar_gratis_min') as gratis`, [ciudadId]),
    db().query<{ id: string; items: Lista["items"]; max: number }>(`select id::text, items, declared_max_cents as max from shipment_prohibited_lists order by shipment_prohibited_lists.id desc limit 1`),
    Promise.resolve(pasarela.modo()),
  ]);
  const d = dirs.find((x) => x.lat != null && x.lng != null);
  const pago = modo === "apagado" ? null : { modo: modo as "stripe" | "simulador", pk: modo === "stripe" ? await llave("STRIPE_PUBLISHABLE_KEY") : null, tarjetas: await misTarjetas(userId) };
  const L = lista.rows[0];
  return {
    gente: g.map(vistaGente), enCurso: t.enCurso.map(vistaFila), anteriores: (ant ? ant.filas : t.anteriores).map(vistaFila), siguiente: ant ? ant.siguiente : t.siguiente, semanas: t.cadaSemana.map(vistaSemana),
    lista: L ? { id: L.id, items: L.items, maxCents: L.max } : null, miDireccion: d ? { id: d.id, calle: d.street } : null, ciudad, ciudadId, tz, encendido: !!flag.rows[0]?.on, pago, cancelGratisMin: Number(flag.rows[0]?.gratis ?? 0),
  };
}
