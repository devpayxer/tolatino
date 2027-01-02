"use client";
/* 1 ene (docs/diseno/plan/comida-conectar-1.md; casos otra-*) · «Es para otra persona» al pagar: la fila y su hoja. Lo escrito vive solo en la memoria de esta pantalla; quién puede y con qué no, lo
   decide el servidor (lib/recibe-otra.ts) y aquí se dice antes de pagar. Comparado (BU): DoorDash pide el teléfono de quien recibe; aquí igual, y no se le escribe. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import { CampoLf, FilaLf } from "@tolatino/ui/limpio-formas";
import { useState } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { notaLinea } from "@/lib/nota-linea";
import type { DatosPagar } from "./tipos";

export type OtraEscrita = { nombre: string; telefono: string /* solo cifras */; nota: string };
const diez = (t: string) => { const d = t.replace(/\D/g, ""); return (d.length > 10 && d.startsWith("1") ? d.slice(1) : d).slice(0, 10); };
export const fmtTel = (x: string) => (x.length > 6 ? `(${x.slice(0, 3)}) ${x.slice(3, 6)}-${x.slice(6)}` : x.length > 3 ? `(${x.slice(0, 3)}) ${x.slice(3)}` : x);

export function FilaOtra({ p, abre }: { p: DatosPagar; abre: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(p.es, a, b), x = p.otra, [dice, setDice] = useState(false);
  if (!x) return null;
  const o = x.v, err = (o && x.no) || x.err;
  return <div data-otra={o ? "si" : "no"}><FilaLf i="yo" t={o ? E2(`Lo recibe ${o.nombre}`, `${o.nombre} receives it`) : E2("Es para otra persona", "It's for someone else")}
    d={o ? [o.telefono && fmtTel(o.telefono), o.nota && E2(`«${o.nota}»`, `“${o.nota}”`)].filter(Boolean).join(". ") || E2("Sin teléfono", "No phone number") : E2("La comida es para alguien más", "The food is for another person")} onClick={() => (x.no && !o ? setDice(true) : abre())} />
    {err ? <p role="alert" className="lf-err">{err}{o && x.no ? <> <button type="button" className="lc-lnk" onClick={() => x.poner(null)}>{E2("Lo recibo yo", "I'll receive it")}</button></> : null}</p> : null}
    {dice ? <Hoja t={E2("Es para otra persona", "It's for someone else")} cerrarL={E2("Cerrar", "Close")} onCerrar={() => setDice(false)} pie={<button type="button" className="lc-gde" onClick={() => setDice(false)}>{E2("Entendido", "Got it")}</button>}><p className="pg-dice">{x.no}</p></Hoja> : null}</div>;
}
export function OtraHoja({ p, cierra }: { p: DatosPagar; cierra: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(p.es, a, b), x = p.otra!, [f, setF] = useState<OtraEscrita>(x.v ?? { nombre: "", telefono: "", nota: "" }), [ve, setVe] = useState(false), casa = p.dl;
  const nom = notaLinea(f.nombre, 60), nota = notaLinea(f.nota, 120);
  const mn = !nom.ok || !nom.nota || [...nom.nota].length < 2 ? E2("Escribe el nombre de quien lo recibe, sin teléfonos ni enlaces.", "Enter the name of the person receiving it, with no phone numbers or links.") : null;
  const mt = f.telefono && !/^[2-9]\d{9}$/.test(f.telefono) ? E2("Revisa el teléfono de quien lo recibe.", "Check the recipient's phone number.") : casa && !f.telefono ? E2("Escribe el teléfono de quien lo recibe, para poder encontrarlo en la puerta.", "Enter the recipient's phone number, so they can be reached at the door.") : null;
  const mx = !nota.ok ? E2("En la nota no van teléfonos, correos ni enlaces.", "No phone numbers, emails or links in the note.") : null;
  const listo = () => { if (mn || mt || mx) { setVe(true); return; } x.poner({ nombre: f.nombre.trim(), telefono: f.telefono, nota: f.nota.trim() }); cierra(); };
  return <Hoja t={E2("Es para otra persona", "It's for someone else")} cerrarL={E2("Cerrar", "Close")} onCerrar={cierra} pie={<>{x.v ? <button type="button" className="lc-b2" onClick={() => { x.poner(null); cierra(); }}>{E2("Lo recibo yo", "I'll receive it")}</button> : null}<button type="button" className="lc-gde" onClick={listo}>{E2("Listo", "Done")}</button></>}>
    <p className="pg-dice">{casa ? E2("Sus datos los ven el negocio y quien lo lleva. No le escribimos: avísale tú.", "The business and the driver see their details. We don't message them: let them know yourself.") : E2("Sus datos los ve el negocio. No le escribimos: avísale tú.", "The business sees their details. We don't message them: let them know yourself.")}</p>
    <CampoLf l={E2("Nombre", "Name")} value={f.nombre} maxLength={60} autoComplete="off" placeholder={E2("Nombre y apellido", "Full name")} onChange={(e) => setF({ ...f, nombre: e.target.value })} error={ve ? mn : null} />
    <CampoLf l={casa ? E2("Teléfono", "Phone number") : `${E2("Teléfono", "Phone number")} ${E2("si quieres", "optional")}`} value={fmtTel(f.telefono)} inputMode="tel" autoComplete="off" placeholder="(570) 555-0147" onChange={(e) => setF({ ...f, telefono: diez(e.target.value) })} error={ve ? mt : null} />
    <CampoLf l={`${E2("Nota", "Note")} ${E2("si quieres", "optional")}`} value={f.nota} maxLength={120} autoComplete="off" placeholder={E2("Feliz cumpleaños, mami", "Happy birthday, Mom")} onChange={(e) => setF({ ...f, nota: e.target.value })} error={ve ? mx : null} />
    <p className="lf-leg">{E2(`El recibo y los avisos te llegan a ti. Los datos de esa persona se borran ${x.borra} días después del pedido.`, `The receipt and updates go to you. That person's details are deleted ${x.borra} days after the order.`)}</p></Hoja>;
}
