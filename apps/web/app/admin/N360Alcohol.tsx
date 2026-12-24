"use client";
/* 9al-7 (BQ; maqueta app/diseno-alcohol/AlcoholAdmin.tsx › N360, Pausar, PausarArticulo, Revocar) · Negocio 360 › Alcohol: la licencia de licor (estado
   real, permisos, historia), la pausa del equipo y los artículos con alcohol (pausar uno), con motivo y aviso al negocio. Revocar la licencia sale de
   aquí también (quien decide la cola Licencias). El servidor vuelve a exigir cada permiso (app/admin/acciones-alcohol.ts). */
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import type { ComponentType } from "react";
import { useRouter } from "next/navigation";
import type { AlcNegocio } from "@/lib/admin-alcohol";
import { CLASE_ALCOHOL_NOMBRE, ESTADO_LICENCIA_ALCOHOL, EVENTO_LICENCIA_ALCOHOL, mlAOz, type ClaseAlcohol } from "@/lib/alcohol-comun";
import { MOTIVO_PAUSA_ART, MOTIVO_PAUSA_NEG, MOTIVO_REANUDAR, MOTIVO_REVOCAR_LIC } from "@/lib/admin-alcohol-comun";
import { alcArticuloPausa, alcNegocioPausa, licAlcRevocar } from "./acciones-alcohol";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";
import { fechaCasa, fechaConSigla } from "@/lib/zona";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"AdminNote" | "AdminList", ComponentType<any>>;
export type PuedeAlc = { pausar: boolean; revocar: boolean };

export function N360Alcohol({ a, id, nombre, desk, setConf, puede }: { a: AlcNegocio; id: string; nombre: string; desk: boolean; setConf: (c: Confirmar) => void; puede: PuedeAlc }) {
  const { E2 } = useE2(), en = E2("", "x") === "x", router = useRouter();
  // Sin hora (vence) o un acto del equipo (pausas): la casa. La historia de la licencia: la hora del negocio.
  const DIA: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
  const fecha = (iso: string | null) => (iso ? fechaCasa(iso, !en, DIA) : "—");
  const l = a.lic, vende = !!l && (l.estado === "verificada" || l.estado === "por_vencer") && !a.pausa;
  const tono = !l ? "neutral" : l.estado === "verificada" ? "signal" : l.estado === "por_vencer" ? "pro" : l.estado === "revision" ? "action" : "danger";
  const motivos = (L: Record<string, { es: string; en: string }>) => Object.entries(L).map(([k, v]) => ({ k, l: E2(v.es, v.en) }));
  const pausarNeg = (pausar: boolean) => setConf(pausar
    ? { titulo: E2(`Pausar el alcohol de ${nombre}`, `Pause ${nombre}’s alcohol`), sub: E2("Los artículos con alcohol dejan de mostrarse y de venderse. Los pedidos que ya van en camino terminan su entrega. El negocio recibe un aviso con este motivo.", "Alcohol items stop showing and selling. Orders already on the way finish their delivery. The business gets a notice with this reason."),
        elegir: { label: E2("MOTIVO", "REASON"), items: motivos(MOTIVO_PAUSA_NEG) }, peligro: true, cta: E2("Pausar alcohol", "Pause alcohol"), nota: "persona", hacer: (m, e) => alcNegocioPausa(id, true, e ?? "", m) }
    : { titulo: E2(`Reanudar el alcohol de ${nombre}`, `Resume ${nombre}’s alcohol`), sub: E2("Vuelve a venderse si su licencia sigue vigente. El negocio recibe el aviso.", "It sells again if its license is still current. The business gets the notice."),
        elegir: { label: E2("MOTIVO", "REASON"), items: motivos(MOTIVO_REANUDAR) }, cta: E2("Reanudar", "Resume"), nota: "persona", hacer: (m, e) => alcNegocioPausa(id, false, e ?? "", m) });
  const pausarArt = (item: string, t: string, pausar: boolean) => setConf(pausar
    ? { titulo: E2(`Pausar ${t}`, `Pause ${t}`), sub: E2(`Solo este artículo deja de mostrarse y venderse. El resto del alcohol de ${nombre} sigue igual.`, `Only this item stops showing and selling. The rest of ${nombre}’s alcohol stays as is.`),
        elegir: { label: E2("MOTIVO", "REASON"), items: motivos(MOTIVO_PAUSA_ART) }, peligro: true, cta: E2("Pausar artículo", "Pause item"), nota: "persona", hacer: (m, e) => alcArticuloPausa(id, item, true, e ?? "", m) }
    : { titulo: E2(`Reanudar ${t}`, `Resume ${t}`), elegir: { label: E2("MOTIVO", "REASON"), items: motivos(MOTIVO_REANUDAR) }, cta: E2("Reanudar", "Resume"), nota: "persona", hacer: (m, e) => alcArticuloPausa(id, item, false, e ?? "", m) });
  const revocar = () => setConf({ titulo: E2(`Revocar la licencia de ${nombre}`, `Revoke ${nombre}’s license`), sub: E2("La licencia deja de valer y todo su alcohol se pausa. Para volver a vender tendrá que enviar y verificar otra. Queda en la auditoría con tu nombre.", "The license stops counting and all its alcohol is paused. To sell again it must send and verify another. It goes into the audit log with your name."),
    plantillas: MOTIVO_REVOCAR_LIC.map((y) => E2(y.es, y.en)), peligro: true, cta: E2("Revocar y avisar", "Revoke and notify"), nota: "persona", hacer: (m) => licAlcRevocar(id, m) });

  const B: Bloque[] = [
    { type: "kv", cols: 2, items: [
      { k: E2("LICENCIA DE LICOR", "LIQUOR LICENSE"), v: l ? E2(ESTADO_LICENCIA_ALCOHOL[l.estado].es, ESTADO_LICENCIA_ALCOHOL[l.estado].en) : E2("Sin licencia de licor", "No liquor license"), fg: tono === "danger" ? "var(--tl-danger)" : tono === "signal" ? "var(--tl-open-text)" : undefined },
      { k: E2("VENDE ALCOHOL HOY", "SELLS ALCOHOL TODAY"), v: vende ? E2("Sí", "Yes") : E2("No", "No"), fg: vende ? "var(--tl-open-text)" : "var(--tl-danger)" },
      { k: "LID", v: l?.lid ?? "—" }, { k: E2("VENCE", "EXPIRES"), v: l ? `${fecha(l.vence)}${l.dias >= 0 ? E2(` · en ${l.dias} días`, ` · in ${l.dias} days`) : ""}` : "—" },
      { k: E2("PERMISOS", "PERMITS"), v: l ? [E2("Cerveza", "Beer"), ...(l.vino ? [E2("Vino", "Wine")] : []), ...(l.rtd ? [E2("Cocteles listos", "Ready-to-drink")] : []), ...(l.domingo ? [E2("Domingo", "Sunday")] : []), ...(l.transportista ? [E2("Transportista", "Transporter")] : [])].join(" · ") : "—" },
      { k: E2("PEDIDOS CON ALCOHOL · 90 D", "ALCOHOL ORDERS · 90 D"), v: a.pedidos90 ? E2(`${a.pedidos90} · ${a.devueltos90} sin identificación en regla`, `${a.pedidos90} · ${a.devueltos90} without a passing ID check`) : "0" }] },
  ];
  if (a.pausa) B.unshift({ type: "note", tone: "danger", icon: "ban", t: E2(`El equipo pausó su alcohol el ${fecha(a.pausa.at)} (${a.pausa.quien}). Motivo: ${MOTIVO_PAUSA_NEG[a.pausa.motivo]?.es ?? a.pausa.motivo}. ${a.pausa.texto}`, `The team paused its alcohol on ${fecha(a.pausa.at)} (${a.pausa.quien}). Reason: ${MOTIVO_PAUSA_NEG[a.pausa.motivo]?.en ?? a.pausa.motivo}. ${a.pausa.texto}`) });
  if (l?.renovacion) B.push({ type: "note", tone: "info", icon: "clock", t: E2(`Envió una renovación hasta el ${fecha(l.renovacion.vence)}: espera la verificación en Colas › Licencias. Sigue vendiendo con la fecha vieja.`, `It sent a renewal until ${fecha(l.renovacion.vence)}: it awaits verification in Queues › Licenses. It keeps selling with the old date.`) });
  if (a.historial.length) B.push({ type: "timeline", k: E2("HISTORIA DE LA LICENCIA", "LICENSE HISTORY"), items: a.historial.slice(0, 8).map((h) => ({ t: E2(EVENTO_LICENCIA_ALCOHOL[h.kind].es, EVENTO_LICENCIA_ALCOHOL[h.kind].en), s: `${fechaConSigla(h.at, !en, a.tz, DIA)}${h.motivo ? ` · ${h.motivo}` : ""}` })) });
  B.push({ type: "rows", k: E2("ARTÍCULOS CON ALCOHOL", "ALCOHOL ITEMS"), cols: desk ? "repeat(2,minmax(0,1fr))" : undefined, items: a.articulos.length ? a.articulos.map((x) => ({
    key: x.id, icon: "drink", t: x.nombre || E2("Artículo", "Item"), s: `${E2(CLASE_ALCOHOL_NOMBRE[x.clase as ClaseAlcohol]?.es ?? x.clase, CLASE_ALCOHOL_NOMBRE[x.clase as ClaseAlcohol]?.en ?? x.clase)} · ${x.ml} ml (${mlAOz(x.ml)} oz)${x.abv != null ? ` · ${x.abv} %` : ""}`,
    tag: x.pausado ? E2("PAUSADO", "PAUSED") : "21+", tone: x.pausado ? "danger" : "ink", compact: true, chev: false,
    acts: puede.pausar ? [{ l: x.pausado ? E2("Reanudar", "Resume") : E2("Pausar", "Pause"), v: "secondary", onClick: () => pausarArt(x.id, x.nombre, !x.pausado) }] : undefined })) : [{ key: "0", icon: "drink", t: E2("Sin artículos con alcohol", "No alcohol items"), s: E2("El negocio los clasifica en su panel.", "The business classifies them in its dashboard."), compact: true, chev: false }] });
  // Página siguiente de artículos (cursor, regla 12).
  if (a.masArt) B.push({ type: "acts", items: [{ l: E2("Ver más artículos", "See more items"), v: "secondary", onClick: () => router.push(`/admin/negocios/${encodeURIComponent(id)}?tab=alc&art=${a.masArt}`) }] });
  const acts = [
    ...(puede.pausar ? [{ l: a.pausa ? E2("Reanudar el alcohol", "Resume alcohol") : E2("Pausar el alcohol", "Pause alcohol"), v: a.pausa ? "action" : "danger", icon: a.pausa ? "check" : "ban", onClick: () => pausarNeg(!a.pausa) }] : []),
    ...(puede.revocar && l && (l.estado === "verificada" || l.estado === "por_vencer") ? [{ l: E2("Revocar la licencia", "Revoke the license"), v: "danger", icon: "ban", onClick: revocar }] : []),
  ];
  if (acts.length) B.push({ type: "acts", items: acts });
  return (
    <>
      <PanelBloques bloques={B} />
      {a.pausas.length ? <A.AdminList label={E2("PAUSAS DEL EQUIPO", "TEAM PAUSES")} rows={a.pausas.map((p, i) => ({ key: String(i), icon: "drink", title: p.pausado ? E2("Pausó el alcohol", "Paused alcohol") : E2("Reanudó el alcohol", "Resumed alcohol"), sub: `${fecha(p.at)} · ${p.quien} · ${p.texto}`, tag: p.pausado ? E2("PAUSA", "PAUSE") : E2("REANUDA", "RESUME"), tone: p.pausado ? "danger" : "signal" }))} /> : null}
      <A.AdminNote tone="ink" icon="shield">{E2("La licencia se verifica en Colas › Licencias con dos personas. Las horas, los límites y qué se entrega vienen de la regla de su tipo de licencia (Catálogo › Alcohol).", "The license is verified in Queues › Licenses by two people. Hours, limits and what is delivered come from its license type’s rule (Catalog › Alcohol).")}</A.AdminNote>
    </>);
}
