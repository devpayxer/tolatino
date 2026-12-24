"use client";
/* P-3 · El estado de un apartado y cancelar hasta el corte. La app no cobra: se paga en el puesto. Compuesto con los bloques de Mi cuenta. */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { refrescar } from "@/lib/nativo/senal";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";
import { horaPared } from "@/lib/encargos-comun";
import { ESTADOS, POR } from "@/lib/puestos-comun";
import type { ApartadoCliente } from "@/lib/puestos";
import { Marco, useCuentaUi, type Bloque, type Yo } from "../../../cuenta/Marco";
import { puestoCancelar } from "../../acciones";

export function Apartado({ es, a, yo }: { es: boolean; a: ApartadoCliente; yo: Yo }) {
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y), router = useRouter(), ui = useCuentaUi(), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [busy, setBusy] = useState(false);
  const vivo = a.estado === "pendiente" || a.estado === "aceptado";
  useEffect(() => { if (!vivo) return; const t = setInterval(() => refrescar(router), 20000); return () => clearInterval(t); }, [vivo, router]);
  const cancelar = () => ui.setHoja({ title: E2("¿Cancelar el apartado?", "Cancel the reservation?"), sub: E2("El puesto deja de guardártelo. No se te cobró nada.", "The stall will stop holding it. You were not charged."), yes: E2("Sí, cancelar", "Yes, cancel"), peligro: true,
    onYes: async () => { if (busy) return; setBusy(true); const r = await puestoCancelar(a.numero).catch(() => null); setBusy(false); ui.setHoja(null); ui.toast(r?.ok ? E2("Cancelado.", "Canceled.") : r ? nm(r.msg) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); refrescar(router); } });
  const B: Bloque[] = [];
  const que = a.estado === "pendiente" ? E2(`El puesto contesta antes del ${a.responde.es}.`, `The stall answers by ${a.responde.en}.`)
    : a.estado === "aceptado" ? E2(`Pásalo a buscar el ${a.dia.es}, de ${horaPared(a.abre)} a ${horaPared(a.cierra)}. Pagas en el puesto.`, `Pick it up on ${a.dia.en}, ${horaPared(a.abre)} to ${horaPared(a.cierra)}. You pay at the stall.`)
    : a.estado === "recogido" ? E2("Ya lo recogiste.", "You picked it up.") : a.estado === "no_recogido" ? E2("El mercado cerró sin que lo recogieras. No se te cobró nada.", "The market closed without you picking it up. You were not charged.")
    : a.estado === "vencido" ? E2("El puesto no contestó a tiempo. No se te cobró nada; puedes comprarlo allá.", "The stall did not answer in time. You were not charged; you can buy it there.")
    : `${a.por === "cliente" ? E2("Lo cancelaste.", "You canceled it.") : `${E2("Se canceló", "It was canceled")}${a.motivo ? `: ${nm(a.motivo)}` : ""}.`} ${E2("No se te cobró nada.", "You were not charged.")}`;
  B.push({ type: "note", tone: a.estado === "aceptado" || a.estado === "recogido" ? "ok" : a.estado === "pendiente" ? "info" : "warn", ic: a.estado === "aceptado" ? "check" : "clock", t: nm(ESTADOS[a.estado]), s: que });
  B.push({ type: "kv", rows: [
    { k: E2("NÚMERO", "NUMBER"), v: a.numero }, { k: E2("PUESTO", "STALL"), v: a.puesto.lugar ? `${a.puesto.nombre} · ${a.puesto.lugar}` : a.puesto.nombre },
    { k: E2("MERCADO", "MARKET"), v: a.negocio.nombre, l: E2("Ver", "View"), on: () => router.push(`/n/${a.negocio.id}`) },
    { k: E2("DÍA DE MERCADO", "MARKET DAY"), v: `${nm(a.dia)}, ${horaPared(a.abre)}–${horaPared(a.cierra)}` },
    ...(vivo ? [{ k: E2("CANCELAR HASTA", "CANCEL UNTIL"), v: nm(a.corte) }] : []), ...(a.nota ? [{ k: E2("TU NOTA", "YOUR NOTE"), v: a.nota }] : []),
  ] });
  B.push({ type: "sec", t: E2("Lo que apartaste", "What you reserved"), fs: "15px", mt: "6px" });
  B.push({ type: "rows", rows: a.lineas.map((l, i) => ({ key: String(i), ic: "bag", t: `${l.q} × ${nm(l.nombre)}`, s: [nm(l.detalle), `${usd(l.cents)} ${nm(POR[l.por] ?? POR.unidad!)}`, l.falta ? E2("ya no hay", "not available") : ""].filter(Boolean).join(" · ").toUpperCase(), ...(l.falta ? {} : { v: usd(l.cents * l.q) }) })) });
  const aprox = a.lineas.some((l) => l.por === "lb" || /\b(unas|unos|about|aprox|approx)/i.test(`${l.detalle.es} ${l.detalle.en}`));
  B.push({ type: "kv", rows: [{ k: aprox ? E2("TOTAL APROXIMADO", "APPROXIMATE TOTAL") : "TOTAL", v: `${usd(a.total)} · ${E2("pagas en el puesto", "you pay at the stall")}` }] });
  if (a.cancelable) B.push({ type: "acts", btns: [[E2("Cancelar apartado", "Cancel reservation"), "secondary", "close", cancelar, busy]] });
  return <Marco es={es} code="USR-PEDIDOS" t={E2("Tu apartado", "Your reservation")} s={`${a.puesto.nombre} · ${a.numero}`.toUpperCase()} back="/cuenta/pedidos" blocks={B} yo={yo} ui={ui} />;
}
