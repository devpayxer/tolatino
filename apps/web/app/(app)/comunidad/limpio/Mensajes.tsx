"use client";
/* 30 dic (MF) · Mensajes con vecinos en la app nueva. La lista, lo en vivo y «Ver más» son los de ../mensajes/Mensajes.tsx. */
import "@tolatino/ui/limpio-vecino.css";
import { Pildora, Renglon, Vacio } from "@tolatino/ui/limpio-mas";
import { useRouter } from "next/navigation";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { CtxMensajes } from "../mensajes/Mensajes";
import { Cara, haceL, Marco } from "./Marco";

export function MensajesVista({ es, yo, ciudad, ui, ahora, items, mas, busy, verMas }: CtxMensajes) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), nuevos = items.filter((x) => x.unread > 0).length;
  return (
    <Marco es={es} yo={yo} ui={ui} code="APP-COM-MENSAJES" titulo={E2("Mensajes con vecinos", "Messages with neighbors")} aside={false}>
      <div data-screen-label="APP-COM-MENSAJES · mensajes">
        {nuevos ? <p className="lc-mb"><b>{E2(`${nuevos} sin leer`, `${nuevos} unread`)}</b></p> : null}
        <p className="lc-gris lc-mb" role="note">{E2("Puedes escribirle a quien te sigue. Texto y fotos, sin teléfonos ni datos. Los negocios te escriben desde tus pedidos y citas.", "You can message people who follow you. Text and photos, no phone numbers or personal details. Businesses reach you from your orders and bookings.")}</p>
        {items.map((x) => (
          <button key={x.id} type="button" role="link" className="lc-fcon" data-screen-label="Mensajes · conversación" onClick={() => router.push(`/comunidad/mensajes/${x.otro.id}`)}>
            <Cara foto={x.otro.foto} ini={x.otro.ini} s={46} />
            <span><b>{x.otro.nombre}</b><small className={`lc-una${x.unread ? " lc-nle" : ""}`}>{(x.mio ? E2("Tú: ", "You: ") : "") + (x.oculto ? E2("Mensaje oculto por To'Latino", "Message hidden by To'Latino") : x.last === "Foto · Photo" ? E2("Foto", "Photo") : x.last)}</small></span>
            <span className="lc-cun">{x.unread > 0 ? <span aria-label={E2("Sin leer", "Unread")} role="img"><Pildora c="vi">{E2("Nuevo", "New")}</Pildora></span> : null}<small>{haceL(x.at, es, ahora)}</small></span>
          </button>))}
        {items.length ? null : <Vacio t={E2("Todavía no tienes mensajes", "No messages yet")} d={E2("Cuando un vecino te siga, le podrás escribir desde su perfil.", "When a neighbor follows you, you can write from their profile.")} />}
        {mas ? <button type="button" className="lc-b2 lc-anc" disabled={busy} onClick={() => void verMas()}>{busy ? E2("Cargando…", "Loading…") : E2("Ver más", "See more")}</button> : null}
        <Renglon ic="tienda" t={E2("Mensajes con negocios", "Messages with businesses")} d={E2(`Están en Mi cuenta, ${ciudad}`, `In My account, ${ciudad}`)} al={() => router.push("/cuenta/mensajes")} />
      </div>
    </Marco>);
}
