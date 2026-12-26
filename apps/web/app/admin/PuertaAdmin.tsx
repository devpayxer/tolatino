"use client";
/* 6g · ADM-EVT › Modo puerta (Super Admin.dc.html secEvt: «modo puerta en solo lectura para disputas de "me cobraron y no entré"»):
   las puertas abiertas ahora y las fechas recientes con escaneos; de una fecha, ADENTRO · FALTAN · RECHAZADOS · REPETIDOS, por puerta, los
   últimos en la puerta, las sesiones de portero y las incidencias. Solo lectura; se pone al día cada 10 s. Sin teléfonos ni montos.
   S-67 · Lo único que se decide aquí: los teléfonos de la puerta (revocados y los que esperan permiso), con motivo. */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { diaCorto } from "@/lib/evt-comun";
import { APARATO, lineaUltimo, RESULTADO, textoIncidencia } from "@/lib/puerta-comun";
import type { puertaAdmin, PuertaAdm } from "@/lib/puerta-admin";
import type { TelefonoPuerta } from "@/lib/puerta-aparatos";
import { puertaTelefono } from "./acciones-puerta-adm";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";
import { pestanasPuerta } from "./puerta-pestanas";

export function PuertaAdmin({ lista, d, telefonos, aprueba }: { telefonos: TelefonoPuerta[]; aprueba: boolean; lista: { ahora: PuertaAdm[]; recientes: PuertaAdm[] }; d: Awaited<ReturnType<typeof puertaAdmin>> }) {
  const router = useRouter(), path = usePathname(), w = useAncho(), desk = w >= 1024, { E2 } = useE2();
  const [conf, setConf] = useState<{ c: Confirmar; objeto: string } | null>(null), [toast, setToast] = useToast();
  useEffect(() => { const x = setInterval(() => refrescar(router), 10000); return () => clearInterval(x); }, [router]);
  const B: Bloque[] = [
    { type: "head", eye: "CONTENIDO Y OFERTA · EVENTOS Y BOLETOS", t: "Modo puerta", s: "Lo que pasa en cada puerta, para revisar un «me cobraron y no entré». Nadie vende en la puerta.", h1: desk ? 26 : 22 },
    pestanasPuerta(E2, "puerta", (h) => router.push(h)),
  ];
  const fila = (x: PuertaAdm): Fila => ({ key: x.fecha, icon: "key", t: x.titulo.es, s: `${x.negocio} · ${x.ciudad} · ${diaCorto(x.dia, true)} · ${x.h0} · adentro ${x.r.adentro} · faltan ${x.r.faltan} · rechazados ${x.r.rechazados} · repetidos ${x.r.repetidos}`,
    tag: x.abiertas ? `${x.abiertas} ${x.abiertas === 1 ? "PUERTA ABIERTA" : "PUERTAS ABIERTAS"}` : x.ahora ? "SIN PUERTA ABIERTA" : "CERRADA", tone: x.abiertas ? "signal" : "neutral", chev: true, onClick: () => router.push(`${path}?fecha=${x.fecha}`) });
  if (d) {
    B.push({ type: "head", eye: `${d.negocio.toUpperCase()} · ${d.ciudad.toUpperCase()} · ${diaCorto(d.dia, true).toUpperCase()} · ${d.h0}`, t: d.titulo.es, onBack: () => router.push(path), act: { l: E2("Auditoría y exportar", "Audit and export"), icon: "clock", onClick: () => router.push(`/admin/eventos/puerta/auditoria?fecha=${d.fecha}`) } });
    B.push({ type: "kpis", cols: desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: "ADENTRO", v: String(d.r.adentro), s: d.r.aforo ? `de ${d.r.aforo} · ${d.r.pct} %` : "sin aforo", bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: "FALTAN", v: String(d.r.faltan), s: `de ${d.r.esperados}` },
      { k: "RECHAZADOS", v: String(d.r.rechazados) }, { k: "REPETIDOS", v: String(d.r.repetidos), s: "ya habían entrado" }] });
    if (d.puertas.length) B.push({ type: "rows", k: "POR PUERTA", items: d.puertas.map((p, i): Fila => ({ key: `p${i}`, icon: "key", t: p.puerta, s: `adentro ${p.adentro} · rechazados ${p.rechazados} · repetidos ${p.repetidos}`, r: String(p.entraron), compact: true, chev: false })) });
    B.push(d.equipo.length ? { type: "rows", k: "SESIONES DE PORTERO · CADA UNA ES UN TELÉFONO", items: d.equipo.map((x): Fila => ({ key: x.sesion, icon: "users", t: `${x.nombre}${x.miembro ? " · equipo del negocio" : ""}`,
      s: `Puerta ${x.puerta} · desde ${x.desde}${x.ultimo ? ` · último ${x.ultimo}` : ""} · ${x.rechazos} rechazos${x.sinConexion ? ` · ${x.sinConexion} sin conexión (subió ${x.subio})` : ""}${x.repetidos ? ` · ${x.repetidos} repetidos` : ""}${x.desfase != null ? ` · reloj ${x.desfase > 0 ? "atrasado" : "adelantado"} ${Math.abs(Math.round(x.desfase / 1000))} s` : ""}`, r: String(x.entradas),
      tag: x.sinCuenta ? "CUENTA SIN ACCESO" : x.activa ? "ABIERTA" : x.cerradaPor === "revoked" ? "REVOCADO" : "CERRADA", tone: x.sinCuenta ? "danger" : x.activa ? "signal" : x.cerradaPor === "revoked" ? "danger" : "neutral", compact: true, chev: false })) } : { type: "note", tone: "info", icon: "key", t: "Ninguna puerta abierta ahora." });
    B.push(d.ultimos.length ? { type: "rows", k: "ÚLTIMOS EN LA PUERTA", items: d.ultimos.map((x): Fila => ({ key: x.id, icon: RESULTADO[x.res].tono === "bad" ? "warning" : "check", t: x.nombre, s: lineaUltimo(x, true), m: x.hora, compact: true, chev: false,
      ibg: RESULTADO[x.res].tono === "bad" ? "rgba(192,57,43,.1)" : "rgba(0,229,196,.18)", ifg: RESULTADO[x.res].tono === "bad" ? "var(--tl-danger)" : "var(--tl-open-text)" })) } : { type: "empty", icon: "ticket", t: "Todavía nadie pasó por la puerta", s: "Aquí sale cada escaneo con su resultado, la puerta y la hora." });
    if (d.incidencias.length) B.push({ type: "rows", k: "INCIDENCIAS", items: d.incidencias.map((x): Fila => ({ key: x.id, icon: textoIncidencia(x, true).icon, t: textoIncidencia(x, true).t, s: textoIncidencia(x, true).s, m: x.hora,
      tag: x.st === "open" ? "ABIERTA" : "CERRADA", tone: x.st === "open" ? "pro" : "neutral", compact: true, chev: false })) });
    B.push({ type: "note", tone: "info", icon: "ticket", t: "Para un boleto en particular: Buscar boleto → su ficha → ESCANEOS (quién lo escaneó, en qué puerta y a qué hora)." });
  } else {
    // S-67 · Lo decide el negocio; aquí se decide cuando nadie allí puede: el dueño que perdió su único teléfono y no tiene llave de acceso.
    const abrir = (x: TelefonoPuerta, que: "permitir" | "negar" | "reabrir") => setConf({ objeto: `${x.nombre} · ${x.negocioNombre}`, c: {
      titulo: que === "negar" ? E2("¿Por qué no se permite este teléfono?", "Why is this phone not allowed?") : E2("¿Cómo comprobaste quién es?", "How did you check who they are?"), peligro: que === "negar",
      sub: E2("Llama al teléfono del negocio, no al que te dé la persona, y pide un dato que solo sepa el dueño. Lo que escribas queda en la auditoría.", "Call the business’s phone, not one the person gives you, and ask for something only the owner knows. What you write stays in the audit log."),
      cta: que === "negar" ? E2("No permitir", "Do not allow") : E2("Permitir", "Allow"), nota: "interna", hacer: (m) => puertaTelefono(que, x.id, m) } });
    if (telefonos.length) B.push({ type: "rows", k: E2(`TELÉFONOS DE LA PUERTA · ${telefonos.length}`, `DOOR PHONES · ${telefonos.length}`), items: telefonos.map((x): Fila => ({ key: `${x.que}${x.id}`, icon: "phone",
      t: `${x.nombre}${x.dueno ? E2(" · dueño", " · owner") : x.miembro ? E2(" · equipo del negocio", " · business team") : E2(" · portero", " · door staff")}`,
      s: [x.negocioNombre, x.ciudad, E2((APARATO[x.aparato] ?? APARATO.otro!).es, (APARATO[x.aparato] ?? APARATO.otro!).en), diaCorto(x.cuando.slice(0, 10), true), x.otroDeBaja && E2(`tiene otro aparato dado de baja: ${(APARATO[x.otroDeBaja] ?? APARATO.otro!).es}`, `has another device removed: ${(APARATO[x.otroDeBaja] ?? APARATO.otro!).en}`), x.motivo].filter(Boolean).join(" · "),
      tag: x.que === "espera" ? E2("ESPERA PERMISO", "WAITING") : E2("REVOCADO", "REVOKED"), tone: x.que === "espera" ? "pro" : "danger", compact: true, chev: false,
      acts: !aprueba ? undefined : x.que === "espera" ? [{ l: E2("Permitir", "Allow"), v: "primary", onClick: () => abrir(x, "permitir") }, { l: E2("No permitir", "Do not allow"), v: "secondary", onClick: () => abrir(x, "negar") }]
        : [{ l: E2("Permitir otra vez", "Allow again"), v: "secondary", onClick: () => abrir(x, "reabrir") }] })) });
    B.push(lista.ahora.length ? { type: "rows", k: `AHORA · ${lista.ahora.length}`, items: lista.ahora.map(fila) } : { type: "empty", icon: "key", t: "Ninguna puerta abierta ahora", s: "Las puertas se abren el día del evento, 2 horas antes de las puertas." });
    if (lista.recientes.length) B.push({ type: "rows", k: "ÚLTIMOS 7 DÍAS", items: lista.recientes.map(fila) });
  }
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 560 }}>
      <ConfirmarMotivo desk={desk} c={conf.c} objeto={conf.objeto} onBack={() => setConf(null)} onDone={(r) => { setConf(null); setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It stays in the audit log.")); refrescar(router); }} />
    </div>);
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></div>;
}
