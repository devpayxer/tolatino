"use client";
/* 24 dic (carril Confianza, pieza 2) · El aviso de derechos de autor, debajo del texto legal: los datos que pide la ley, hasta 10 enlaces, las tres frases (cada una
   su casilla) y la firma escrita. Se compone con los bloques del sistema. El Super Admin usa el mismo para lo que llega por carta o correo. */
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRef, useState } from "react";
import { FRASES, MAX_ENLACES, type Bi, type CampoAviso, type EntradaAviso } from "@/lib/derechos-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { enviarAviso } from "./acciones";

type R = { ok: true; numero?: string; sinAcuse?: true } | { ok: false; msg: Bi; campo?: CampoAviso };
export function FormularioAviso({ es, mandar, sinCorreo = false }: { es: boolean; mandar?: (p: EntradaAviso) => Promise<R>; sinCorreo?: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [f, setF] = useState({ nombre: "", direccion: "", telefono: "", correo: "", obra: "", firma: "" }), [L, setL] = useState([{ url: "", detalle: "" }]);
  const [c, setC] = useState({ buenaFe: false, exacto: false, perjurio: false }), [err, setErr] = useState<{ m: string; campo?: CampoAviso } | null>(null), [busy, setBusy] = useState(false), [listo, setListo] = useState<string | null>(null), [acuse, setAcuse] = useState(true);
  const web = useRef<HTMLInputElement>(null);
  const campo = (k: keyof typeof f, t: string, o: Partial<Extract<Bloque, { type: "field" }>> = {}): Bloque => ({ type: "field", k: t, val: f[k], onChange: (v) => { setF({ ...f, [k]: v }); if (err) setErr(null); }, max: 240, ...o });
  const enlace = (i: number, x: Partial<{ url: string; detalle: string }>) => { setL(L.map((y, j) => (j === i ? { ...y, ...x } : y))); if (err) setErr(null); };
  const enviar = async () => {
    if (busy) return;
    setBusy(true); setErr(null);
    const p: EntradaAviso = { ...f, enlaces: L.filter((x) => x.url.trim()), ...c, web: web.current?.value ?? "" };
    const r: R | null = await (mandar ? mandar(p) : enviarAviso(p, !es)).catch(() => null);
    setBusy(false);
    if (!r) return setErr({ m: E2("No se pudo. Revisa tu conexión.", "Could not do it. Check your connection.") });
    if (!r.ok) return setErr({ m: E2(r.msg.es, r.msg.en), campo: r.campo });
    setListo(r.numero ?? ""); setAcuse(!r.sinAcuse);
  };
  if (listo !== null) return <div role="status"><PanelBloques bloques={[{ type: "empty", icon: "check", t: listo ? E2(`Recibimos tu aviso ${listo}`, `We received your notice ${listo}`) : E2("Aviso guardado", "Notice saved"),
    s: !acuse ? E2("Una persona del equipo revisa el aviso y te escribe. Guarda este número.", "A person on the team reviews the notice and writes to you. Keep this number.") : E2("Te mandamos un correo: ábrelo y confirma que es tuyo. Una persona del equipo revisa el aviso y te escribe.", "We sent you an email: open it and confirm it is yours. A person on the team reviews the notice and writes to you.") }]} /></div>;
  const B: Bloque[] = [
    { type: "group", k: E2("QUIÉN ERES", "WHO YOU ARE"), first: true },
    campo("nombre", E2("Nombre completo", "Full name"), { max: 120 }), campo("direccion", E2("Dirección", "Address")), campo("telefono", E2("Teléfono", "Phone"), { im: "tel", max: 30 }),
    campo("correo", sinCorreo ? E2("Correo (si lo dejó)", "Email (if they left one)") : E2("Correo", "Email"), { im: "email", max: 254 }),
    { type: "group", k: E2("QUÉ ES TUYO", "WHAT IS YOURS") },
    campo("obra", E2("La obra", "The work"), { area: true, rows: 3, max: 1000, ph: E2("Por ejemplo: la foto del mural que tomé en 2024; la original está en mi página.", "For example: the photo of the mural I took in 2024; the original is on my website.") }),
    { type: "group", k: E2("DÓNDE ESTÁ EN TO’LATINO", "WHERE IT IS ON TO’LATINO") },
    ...L.flatMap((x, i): Bloque[] => [{ type: "field", k: E2(`Enlace ${i + 1}`, `Link ${i + 1}`), val: x.url, onChange: (v) => enlace(i, { url: v }), im: "url", max: 400, ph: "https://tolatino.com/…" },
      ...(x.url.trim() ? [{ type: "field", k: E2(`Qué foto o qué texto es (enlace ${i + 1})`, `Which photo or text it is (link ${i + 1})`), val: x.detalle, onChange: (v: string) => enlace(i, { detalle: v }), max: 300, help: E2("Obligatorio si el enlace es la página de un negocio.", "Required if the link is a business page.") } as Bloque] : [])]),
    ...(L.length < MAX_ENLACES ? [{ type: "acts", items: [{ l: E2("Agregar otro enlace", "Add another link"), v: "secondary", icon: "plus", onClick: () => setL([...L, { url: "", detalle: "" }]) }] } as Bloque] : []),
    { type: "group", k: E2("LO QUE AFIRMAS", "WHAT YOU STATE") },
    ...(["buenaFe", "exacto", "perjurio"] as const).map((k): Bloque => ({ type: "rows", items: [{ key: k, t: E2(FRASES[k].es, FRASES[k].en), tgOn: c[k], onTg: () => { setC({ ...c, [k]: !c[k] }); if (err) setErr(null); } }] })),
    campo("firma", E2("Firma: escribe tu nombre completo", "Signature: type your full name"), { max: 120, help: E2("Igual que arriba. Vale como tu firma.", "The same as above. It counts as your signature.") }),
    { type: "note", tone: "info", icon: "shield", t: E2("Ocultamos solo lo que señales. A quien lo publicó le damos tu nombre y tu obra; tu dirección, tu teléfono y tu correo, no.", "We hide only what you point to. We give whoever posted it your name and your work; not your address, phone or email.") },
    ...(err ? [{ type: "note", tone: "danger", icon: "warning", t: err.m } as Bloque] : []),
    { type: "acts", items: [{ l: busy ? E2("Enviando…", "Sending…") : E2("Mandar el aviso", "Send the notice"), v: "action", icon: "check", off: busy, onClick: () => void enviar() }] },
  ];
  return (
    <section data-screen-label="Derechos de autor · aviso" aria-label={E2("Mandar un aviso de derechos de autor", "Send a copyright notice")} className="flex flex-col gap-3" lang={es ? "es" : "en"}>
      <PanelBloques bloques={[{ type: "head", t: E2("Manda tu aviso", "Send your notice"), s: E2("No necesitas una cuenta. Todo es obligatorio.", "You don’t need an account. Everything is required.") }, ...B]} />
      <input ref={web} type="text" name="sitio_web" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute h-px w-px overflow-hidden opacity-0" style={{ left: "-9999px" }} />
    </section>);
}
