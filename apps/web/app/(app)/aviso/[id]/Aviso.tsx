"use client";
/* Ig-7 · La página de un aviso de velorio, con las piezas de la ficha (n/[id]/Kit4i): el nombre, cada fecha con su lugar y «Cómo llegar», compartir, guardar y «Quitar
   este aviso» (sin cuenta). En una casa sale solo la zona. Sin comentarios, sin dinero y sin causa. Teléfono: una columna; computadora: la columna de la derecha. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { compartir } from "@/lib/nativo/compartir";
import { MOTIVOS_QUITAR, TIPOS_VEL, cuandoVel, lugarVel, type MotivoQuitar, type VelPublico } from "@/lib/velorio-comun";
import { HojaEntrar } from "../../HojaEntrar";
import { Button, Caja, Nota, Renglon, fondo } from "../../n/[id]/Kit4i";
import { velorioGuardar, velorioQuitar } from "../acciones";

const MARCO = "mx-auto flex w-full max-w-[1040px] flex-col gap-4 px-5 pb-16 pt-6 lg:pt-10";
export function AvisoNoEsta({ es }: { es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  return (
    <main data-screen-label="Aviso · no está" className={MARCO}>
      <h1 className="font-display text-[26px] font-extrabold leading-[1.15] tracking-[-0.035em]">{E2("Este aviso ya no está disponible", "This notice is no longer available")}</h1>
      <p className="text-pretty text-[13.5px] font-medium leading-[1.6] text-ink/65">{E2("Pregunta directamente a la funeraria, a la iglesia o a la familia.", "Ask the funeral home, the church or the family directly.")}</p>
      <div className="flex"><Button variant="secondary" onClick={() => router.push("/")}>{E2("Ir a To'Latino", "Go to To'Latino")}</Button></div>
    </main>
  );
}
export function Aviso({ v, es, url, guardado }: { v: VelPublico; es: boolean; url: string; guardado: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter();
  const [on, setOn] = useState(guardado), [entrar, setEntrar] = useState(false), [quitar, setQuitar] = useState(false), [motivo, setMotivo] = useState<MotivoQuitar | null>(null);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [fuera, setFuera] = useState<"ok" | "cola" | null>(null);
  const guardar = async () => {
    if (busy) return; setBusy(true); setMsg("");
    const r = await velorioGuardar(v.id).catch(() => null); setBusy(false);
    if (r?.entrar) { setEntrar(true); return; }
    if (!r?.ok) { setMsg(E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.")); return; }
    setOn(!!r.on); setMsg(r.on ? E2("Guardado. Si cambia la fecha, la hora o el lugar, te avisamos.", "Saved. If the date, time or place changes, we will let you know.") : E2("Ya no está en tus guardados.", "Removed from your saved."));
  };
  const enviar = async () => {
    if (busy || !motivo) return; setBusy(true); setMsg("");
    const r = await velorioQuitar(v.id, motivo).catch(() => null); setBusy(false);
    if (!r?.ok) { setMsg(E2("No se pudo. Prueba de nuevo.", "Could not do it. Try again.")); return; }
    setQuitar(false); setFuera(r.cola ? "cola" : "ok");
  };
  if (fuera === "ok") return (
    <main data-screen-label="Aviso · quitado" className={MARCO}>
      <h1 className="font-display text-[26px] font-extrabold leading-[1.15] tracking-[-0.035em]">{E2("El aviso ya no se ve", "The notice is no longer visible")}</h1>
      <p role="status" className="text-pretty text-[13.5px] font-medium leading-[1.6] text-ink/65">{E2("Lo escondimos en este momento y una persona del equipo lo revisa. Si alguien ya lo compartió por WhatsApp, esa vista previa puede seguir en la conversación: To'Latino no la puede borrar.", "We hid it right away and a person on the team will review it. If someone already shared it on WhatsApp, that preview may stay in the chat: To'Latino cannot delete it.")}</p>
    </main>
  );
  return (
    <main data-screen-label="Aviso de velorio" className={MARCO}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-4">
            {v.foto && <span role="img" aria-label={v.nombre} className="h-24 w-24 flex-none rounded-[22px] bg-photo-bg lg:h-32 lg:w-32" style={fondo(`/api/aviso/foto/${v.id}`, 128)} />}
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-bold tracking-[0.14em] text-ink/60">{E2("AVISO DE VELORIO", "FUNERAL NOTICE")}</div>
              <h1 className="mt-1.5 text-balance font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.035em] lg:text-[38px]">{v.nombre}</h1>
              <button type="button" onClick={() => router.push(`/n/${v.negocio}`)} className="mt-1 inline-flex min-h-11 items-center text-left text-[13px] font-bold text-action">{v.negocioNombre}</button>
            </div>
          </div>
          {v.cancelado && <Nota ic="info" t={E2("Se canceló. Pregunta a la funeraria, a la iglesia o a la familia.", "This was canceled. Ask the funeral home, the church or the family.")} />}
          {fuera === "cola" && <Nota ic="clock" t={E2("Recibimos tu petición. Una persona del equipo la revisa con urgencia.", "We got your request. A person on the team is reviewing it urgently.")} />}
          {v.servicios.map((s) => (
            <Caja key={s.id} k={(es ? TIPOS_VEL[s.tipo].es : TIPOS_VEL[s.tipo].en).toUpperCase()} label="Aviso · fecha">
              <div className="mt-1.5 font-display text-[18px] font-extrabold leading-[1.2] tracking-[-0.03em]">{cuandoVel(s, es)}</div>
              <Renglon t={lugarVel(s, v.negocioNombre, es)} />
              {s.lugar !== "casa" && s.direccion && <div className="mt-2.5 flex"><Button variant="soft" size="md" icon="pin" onClick={() => abrirComoLlegar({ lat: s.lat, lng: s.lng, dir: s.direccion, nombre: s.lugar === "negocio" ? v.negocioNombre : null })}>{E2("Cómo llegar", "Directions")}</Button></div>}
            </Caja>))}
        </div>
        <div className="grid content-start gap-3">
          {!v.cancelado && <Button icon="share" block onClick={async () => { const r = await compartir({ titulo: `${E2("Aviso de velorio", "Funeral notice")} · ${v.nombre}`, url }); if (r === "copiado") setMsg(E2("Enlace copiado.", "Link copied.")); }}>{E2("Compartir", "Share")}</Button>}
          {(!v.cancelado || on) && <Button variant="secondary" icon="heart" block disabled={busy} aria-pressed={on} onClick={guardar}>{on ? E2("Guardado", "Saved") : E2("Guardar", "Save")}</Button>}
          <div role="status" aria-live="polite" className="text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/70">{msg}</div>
          {!quitar ? <button type="button" onClick={() => { setQuitar(true); setMsg(""); }} className="inline-flex min-h-11 justify-self-start items-center text-[12.5px] font-bold text-ink/65">{E2("Quitar este aviso", "Remove this notice")}</button> : (
            <div data-screen-label="Aviso · quitar" role="group" aria-label={E2("Quitar este aviso", "Remove this notice")} className="grid gap-2 rounded-2xl border border-ink/[.08] px-4 py-3">
              <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("QUITAR ESTE AVISO", "REMOVE THIS NOTICE")}</div>
              <div className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/65">{E2("No hace falta una cuenta. Se esconde al momento y después lo revisa una persona.", "No account needed. It is hidden right away and then a person reviews it.")}</div>
              {(Object.keys(MOTIVOS_QUITAR) as MotivoQuitar[]).map((k) => <Button key={k} variant={motivo === k ? "primary" : "soft"} size="md" block aria-pressed={motivo === k} onClick={() => setMotivo(k)}>{es ? MOTIVOS_QUITAR[k].es : MOTIVOS_QUITAR[k].en}</Button>)}
              <Button variant="danger" block disabled={!motivo || busy} onClick={enviar}>{E2("Quitar ahora", "Remove now")}</Button>
              <Button variant="secondary" block onClick={() => { setQuitar(false); setMotivo(null); }}>{E2("No, dejarlo", "No, keep it")}</Button>
            </div>)}
        </div>
      </div>
      {entrar && <HojaEntrar es={es} destino={`/aviso/${v.id}`} titulo={E2("Entra para guardarlo", "Sign in to save it")} sub={E2("Te avisamos si cambia la fecha, la hora o el lugar.", "We let you know if the date, time or place changes.")} onClose={() => setEntrar(false)} />}
    </main>
  );
}
