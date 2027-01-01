"use client";
/* 9d · DASH-EXPORTAR · Panel › Más › Exportar los datos del negocio (hueco #4 de la Fase 9: sin pantalla en el diseño; se compone con los bloques
   del panel —encabezado, nota, filas, campo y acciones—). El archivo trae lo que el panel ya muestra (tu página, catálogo, equipo, operaciones,
   cobros, clientes con su nombre e inicial y reseñas), nunca más. Solo el dueño lo pide (con el código otra vez o, 9t, con su llave de acceso si
   tiene una y este dispositivo puede usarla) y lo baja, una vez, en 24 horas. */
import { volverA } from "@/lib/volver-atras";
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Exportacion } from "@/lib/datos/exportar";
import { firmarConLlave, llaveDisponible } from "@/lib/nativo/llave";
import { metodoLlave } from "@/app/entrar/HojaLlave";
import { archivoCodigo, archivoPedir, archivoPedirLlave, archivoRetoLlave } from "@/app/(app)/cuenta/acciones-perfil";
import { bajarArchivo, filasArchivo, puedePedir } from "@/app/(app)/cuenta/ajustes/privacidad/datos/comun";
import { alBajarSinSenal } from "@/lib/bajar-post";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function Exportar({ es, tz, negocio, dueno, tel, archivos, dias, pruebas, llave = false }: { es: boolean; tz: string; negocio: { id: string; name: string }; dueno: boolean; tel: string; archivos: Exportacion[]; dias: number; pruebas: boolean; llave?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const [paso, setPaso] = useState<"ver" | "codigo">("ver"), [code, setCode] = useState(""), [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false), [prueba, setPrueba] = useState<string | null>(null);
  const atras = () => volverA(router, `/panel/${negocio.id}/mas`);
  const telL = tel.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "+1 ($1) $2-$3");
  const p = puedePedir(archivos, es, tz);
  // 9t · La llave: el servidor dice si la cuenta tiene una y aquí se ofrecen (`llave`); el dispositivo, si puede usarla (`cap`).
  useEffect(() => alBajarSinSenal(() => setMsg(E2("Sin señal. Si el archivo no se guardó, revisa tu internet y vuelve a tocar Bajar.", "No signal. If the file did not save, check your internet and tap Download again."))));
  const [cap, setCap] = useState(false);
  useEffect(() => { if (llave) void llaveDisponible().then((x) => setCap(x.entrar)); }, [llave]);
  const conLlave = llave && cap, m = metodoLlave(es);
  const pedirConLlave = async () => {
    if (busy) return;
    setBusy(true); setMsg(null);
    const a = await archivoRetoLlave().catch(() => null);
    if (!a?.ok) { setBusy(false); setMsg(a && !a.ok ? (es ? a.msg.es : a.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); return; }
    const f = await firmarConLlave(a.opciones as Record<string, unknown>);
    if (!f.ok) { setBusy(false); if (!f.cancelado) setMsg(E2("No pudimos usar tu llave. Usa el código por texto.", "We couldn't use your passkey. Use the text code.")); return; }
    const r = await archivoPedirLlave(f.respuesta, negocio.id).catch(() => null);
    setBusy(false);
    if (r?.ok) { setMsg(E2("Listo. Te avisamos cuando el archivo esté listo.", "Done. We will let you know when the file is ready.")); refrescar(router); return; }
    setMsg(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection."));
  };
  const pedirCodigo = async () => {
    setBusy(true); const r = await archivoCodigo().catch(() => null); setBusy(false);
    if (r?.ok) { setPaso("codigo"); setCode(""); setMsg(null); setPrueba(r.codigoPrueba ?? null); return; }
    setMsg(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection."));
  };
  const pedir = async () => {
    if (!/^\d{6}$/.test(code) || busy) return;
    setBusy(true); const r = await archivoPedir(code, negocio.id).catch(() => null); setBusy(false);
    if (r?.ok) { setPaso("ver"); setMsg(E2("Listo. Te avisamos cuando el archivo esté listo.", "Done. We will let you know when the file is ready.")); refrescar(router); return; }
    setMsg(r && !r.ok ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.")); setCode("");
  };
  const B: Bloque[] = [
    { type: "head", eye: E2("MÁS", "MORE"), t: E2("Exportar los datos del negocio", "Export business data"), s: negocio.name, onBack: atras },
    { type: "note", tone: "info", icon: "folder", t: E2("Te armamos un archivo con lo que tu panel ya muestra: tu página, tu catálogo, tu equipo, tus operaciones, tus cobros, tus clientes (nombre e inicial) y tus reseñas. Tarda unos minutos y lo bajas aquí durante 24 horas.",
      "We put together a file with what your dashboard already shows: your page, catalog, team, operations, payouts, clients (first name and initial) and reviews. It takes a few minutes and you can download it here for 24 hours.") },
  ];
  if (!dueno) {
    B.push({ type: "lock", t: E2("Solo el dueño exporta los datos del negocio", "Only the owner exports the business data"), s: E2("Pídeselo al dueño desde Equipo.", "Ask the owner from Team.") });
    return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720, padding: "18px 16px 60px", margin: "0 auto" }}><PanelBloques bloques={B} /></div>;
  }
  B.push(archivos.length ? { type: "rows", k: E2("TU ARCHIVO", "YOUR FILE"), items: filasArchivo(archivos, es, tz).map((f) => ({ key: f.id, icon: f.icon, t: f.t, s: f.s, tag: f.tag[0], tone: f.tag[1],
    acts: f.bajar ? [{ l: E2("Bajar", "Download"), v: "primary", icon: "folder", onClick: () => bajarArchivo(f.id, () => refrescar(router)) }] : undefined })) }
    : { type: "empty", icon: "folder", t: E2("Todavía no pediste el archivo", "You have not requested the file yet"), s: E2("Es un ZIP con JSON y CSV, y un LEEME.", "It is a ZIP with JSON and CSV, plus a README.") });
  if (msg) B.push({ type: "note", tone: "ink", icon: "info", t: msg });
  if (paso === "codigo") {
    if (pruebas && prueba) B.push({ type: "note", tone: "warn", icon: "info", t: E2(`Sandbox: el código es ${prueba} (en producción llega por SMS).`, `Sandbox: the code is ${prueba} (in production it arrives by text).`) });
    B.push({ type: "field", k: E2("CÓDIGO QUE TE MANDAMOS POR SMS", "CODE WE TEXTED YOU"), val: code, onChange: (v) => { setCode(v.replace(/\D/g, "").slice(0, 6)); setMsg(null); }, ph: "482913", im: "numeric", max: 6, help: `${E2("Lo mandamos al ", "Sent to ")}${telL}` });
    B.push({ type: "acts", items: [{ l: E2("Pedir el archivo", "Request the file"), v: "primary", icon: "folder", off: !/^\d{6}$/.test(code) || busy, onClick: () => void pedir() }, { l: E2("Mejor no", "Never mind"), v: "secondary", icon: "close", onClick: () => setPaso("ver") }] });
  } else if (p.puede && conLlave) {
    B.push({ type: "acts", items: [{ l: E2(`Pedir con ${m.corto}`, `Request with ${m.corto}`), v: "primary", icon: "key", off: busy, onClick: () => void pedirConLlave() },
      { l: E2("Mejor con un código", "Use a code instead"), v: "secondary", icon: "chat", off: busy, onClick: () => void pedirCodigo() }] });
    B.push({ type: "note", tone: "info", icon: "lock", t: E2(`Para pedirlo confirmas que eres tú: con ${m.con} o con un código que te mandamos por texto. Uno cada ${dias} ${dias === 1 ? "día" : "días"}.`, `To request it you confirm it's you: with ${m.con} or with a code we text you. One every ${dias} ${dias === 1 ? "day" : "days"}.`) });
  } else if (p.puede) {
    B.push({ type: "acts", items: [{ l: E2("Pedir el archivo", "Request the file"), v: "primary", icon: "folder", off: busy, onClick: () => void pedirCodigo() }] });
    B.push({ type: "note", tone: "info", icon: "lock", t: E2(`Para pedirlo te mandamos un código a tu teléfono, como al entrar. Uno cada ${dias} ${dias === 1 ? "día" : "días"}.`, `To request it we text a code to your phone, like when you sign in. One every ${dias} ${dias === 1 ? "day" : "days"}.`) });
  } else if (p.nota) B.push({ type: "note", tone: "info", icon: "clock", t: p.nota });
  return <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720, padding: "18px 16px 60px", margin: "0 auto" }}><PanelBloques bloques={B} /></div>;
}
