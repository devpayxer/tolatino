"use client";
import { direccionDe } from "@/app/_buscar/ir";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormularioAviso } from "@/app/(app)/dmca/FormularioAviso";
import type { AvisoAceptado } from "@/lib/derechos";
import { conRedAdm } from "@/lib/con-red";
import { refrescar } from "@/lib/nativo/senal";
import type { ResAdm } from "./acciones-colas";
import { altaDerechos, levantarDerechos } from "./acciones-derechos";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";

export function DerechosAdmin({ filas, mas, puede, n }: { filas: AvisoAceptado[]; mas: string | null; puede: boolean; n: string }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), es = E2("x", "") === "x";
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast(), [alta, setAlta] = useState<"carta" | "correo" | null>(null), [busca, setBusca] = useState(n), [idi, setIdi] = useState(es);
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo.", "Done.")); setConf(null); refrescar(router); };
  const caja = { display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 } as const;
  if (conf) return <div style={caja}><ConfirmarMotivo objeto={E2("Aviso de derechos de autor", "Copyright notice")} c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} /><Toast t={toast} desk={desk} /></div>;
  if (alta) return (
    <div style={caja}>
      <PanelBloques h1={desk ? 26 : 22} bloques={[{ type: "head", eye: E2("COLAS · DERECHOS DE AUTOR", "QUEUES · COPYRIGHT"), t: E2("Alta a mano", "Manual entry"), s: E2("Copia lo que dice el papel o el correo, tal cual. Si le falta algo, contéstale y no lo des de alta.", "Copy exactly what the letter or email says. If something is missing, answer them and don’t add it."), onBack: () => setAlta(null) },
        { type: "chips", k: E2("CÓMO LLEGÓ", "HOW IT ARRIVED"), items: [{ l: E2("Carta", "Letter"), v: alta === "carta" ? "selected" : "filter", onClick: () => setAlta("carta") }, { l: E2("Correo", "Email"), v: alta === "correo" ? "selected" : "filter", onClick: () => setAlta("correo") }] },
        { type: "chips", k: E2("EN QUÉ IDIOMA LE ESCRIBIMOS", "LANGUAGE WE WRITE TO THEM IN"), items: [{ l: "Español", v: idi ? "selected" : "filter", onClick: () => setIdi(true) }, { l: "English", v: idi ? "filter" : "selected", onClick: () => setIdi(false) }] }]} />
      <FormularioAviso es={es} sinCorreo={alta === "carta"} mandar={async (p) => { const r = await conRedAdm(() => altaDerechos(p, alta, !idi), !es); if (!r.ok) return { ok: false, msg: { es: r.mensaje, en: r.mensaje }, campo: "campo" in r ? r.campo : undefined }; setAlta(null); setToast(r.mensaje); refrescar(router); return { ok: true }; }} />
      <Toast t={toast} desk={desk} />
    </div>);
  const pedir = (a: AvisoAceptado, que: "mostrar" | "cerrar") => setConf(que === "mostrar"
    ? { titulo: E2(`Levantar el aviso ${a.numero}`, `Lift notice ${a.numero}`), sub: E2("Vuelve a mostrarse lo que ocultó y deja de contar para la reincidencia.", "What it hid shows again and it stops counting for repeat notices."), elegir: { label: E2("POR QUÉ", "WHY"), items: [{ k: "retirado", l: E2("Quien avisó lo retiró", "The person who sent it withdrew it") }, { k: "error", l: E2("Fue un error", "It was a mistake") }] }, nota: "interna", hacer: (m, e) => levantarDerechos(a.numero, "mostrar", e === "error" ? "error" : "retirado", m) }
    : { titulo: E2(`Cerrar el aviso ${a.numero}`, `Close notice ${a.numero}`), sub: E2("Lo oculto sigue oculto.", "What was hidden stays hidden."), plantillas: [E2("La demanda terminó a favor de quien avisó.", "The lawsuit ended in favor of the person who sent the notice.")], nota: "interna", hacer: (m) => levantarDerechos(a.numero, "cerrar", "retirado", m) });
  const EST: Record<string, string> = { received: E2("RESPUESTA POR REVISAR", "ANSWER TO REVIEW"), sent: E2("CORRE EL PLAZO", "DEADLINE RUNNING"), lawsuit: E2("DEMANDA", "LAWSUIT") };
  const B: Bloque[] = [
    { type: "head", eye: E2("COLAS · DERECHOS DE AUTOR", "QUEUES · COPYRIGHT"), t: E2("Avisos aceptados", "Accepted notices"), s: E2("Lo que ocultamos por derechos de autor. Para volver a mostrarlo, levanta el aviso.", "What we hid over copyright. To show it again, lift the notice."), act: puede ? { l: E2("Alta a mano", "Manual entry"), v: "action", icon: "plus", onClick: () => setAlta("carta") } : undefined },
    { type: "search", val: busca, ph: "DA-1001", onChange: setBusca, link: E2("Buscar", "Search"), onLink: () => void direccionDe("/admin/colas/derechos", new URLSearchParams(busca.trim() ? { n: busca } : {}), "n", (m) => setToast(E2(m.es, m.en))).then((h) => { if (h) router.push(h); }), linkOn: !!busca.trim() },
    filas.length ? { type: "rows", items: filas.map((a) => ({ key: a.numero, icon: "shield", t: a.numero, s: E2(`${a.ocultas} ocultas · ${a.cosas} señaladas`, `${a.ocultas} hidden · ${a.cosas} reported`), tag: a.contra ? EST[a.contra] : a.cerrado ? E2("CERRADO", "CLOSED") : E2("ABIERTO", "OPEN"), tone: a.contra === "lawsuit" ? "danger" : a.cerrado ? "neutral" : "action", chev: false,
      acts: puede ? [...(a.ocultas ? [{ l: E2("Levantar", "Lift"), v: "secondary", icon: "check", onClick: () => pedir(a, "mostrar") }] : []), ...(!a.cerrado && (!a.contra || a.contra === "lawsuit") ? [{ l: E2("Cerrar", "Close"), v: "secondary", icon: "close", onClick: () => pedir(a, "cerrar") }] : [])] : undefined })) }
      : { type: "empty", icon: "check", t: E2("Ninguno", "None"), s: E2("Los avisos aceptados salen aquí.", "Accepted notices show here.") },
  ];
  if (mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => router.push(`/admin/colas/derechos?despues=${mas}`) }] });
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></div>;
}
