"use client";
/* C-6, pieza 8 · Panel › Lo que vendes › Menú › «Leer mi carta de una foto»: fotos → leyendo → revisar plato por plato → agregar al menú. Comparado (regla 4): Toast, Uber Eats y
   DoorDash reciben la carta y se revisa antes de publicar; aquí la revisa el dueño y entra OCULTA. El servidor decide (lib/carta-foto.ts); aquí solo se muestra y se escribe.
   Lo que no se leyó se señala y no entra sin que el dueño lo escriba. Un plato que ya está en el menú con ese nombre viene sin marcar. */
import * as UI from "@tolatino/ui";
import { useCallback, useEffect, useRef, useState, useTransition, type ComponentProps } from "react";
import type { PlatoCarta, VistaCarta } from "@/lib/carta-foto";
import { CLASE_IMPUESTO_NOMBRE, CLASES_IMPUESTO } from "@/lib/clases-impuesto";
import { cajaDinero, leerDinero, LIM_NUM, usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { subirFotoCarta } from "@/lib/subir-foto";
import { cartaAplicar, cartaDescartar, cartaEmpezar, cartaVer } from "./acciones-carta";
import { avisoPanel } from "../_aviso/avisoPanel";

const { PanelBloques } = UI;
type Bloque = ComponentProps<typeof PanelBloques>["bloques"][number];
type Foto = { k: string; url: string; id: string | null };
type Op = { n: string; precio: string };
type Plato = { k: string; nombre: string; desc: string; precio: string; tamanos: Op[]; opciones: Op[]; nl: PlatoCarta["nl"]; va: boolean; ya: boolean };
type Seccion = { nombre: string; platos: Plato[] };
const MAX = 6;
const escrito = (c: number | null) => (c === null ? "" : (c / 100).toFixed(2));
// El mismo lector y el mismo tope que el servidor (lib/carta-foto.ts › precio).
const leido = (t: string, cero = false) => leerDinero(t, cero ? LIM_NUM.cartaOpcion : LIM_NUM.carta), vale = (t: string, cero = false) => leido(t, cero).ok;
const enUsd = (t: string) => { const r = leido(t); return r.ok ? usd(r.v) : undefined; };
const falta = (p: Plato) => p.nombre.trim().length < 2 || (p.tamanos.length ? p.tamanos.some((o) => !vale(o.precio)) : !vale(p.precio)) || p.opciones.some((o) => !vale(o.precio, true));

export function CartaFoto({ negocio, es, onVolver, onAMano, onListo }: { negocio: string; es: boolean; onVolver: () => void; onAMano: () => void; onListo: (platos: number) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const [v, setV] = useState<VistaCarta | null>(null), [cayo, setCayo] = useState(false), [fotos, setFotos] = useState<Foto[]>([]), [sel, setSel] = useState<string | null>(null), [subiendo, setSubiendo] = useState(false);
  const [S, setS] = useState<Seccion[]>([]), [de, setDe] = useState<string | null>(null), [ab, setAb] = useState<string | null>(null), [clase, setClase] = useState<string | null>(null);
  const [mal, setMal] = useState<string | null>(null), [listo, setListo] = useState<number | null>(null), [quitar, setQuitar] = useState(false), [pend, start] = useTransition();
  const entrada = useRef<HTMLInputElement>(null), urls = useRef<string[]>([]);
  const decir = (r: { mensaje?: { es: string; en: string } } | null | undefined) => setMal(r?.mensaje ? (es ? r.mensaje.es : r.mensaje.en) : dosIdiomas(es, "No se pudo. Revisa tu conexión y prueba otra vez.", "That didn’t work. Check your connection and try again."));
  const ver = useCallback(async (id?: string) => {
    const x = await cartaVer(negocio, id).catch(() => null);
    setCayo(!x); if (x) setV(x);
  }, [negocio]);
  useEffect(() => { void ver(); }, [ver]);
  useEffect(() => { const L = urls.current; return () => { for (const u of L) URL.revokeObjectURL(u); }; }, []);
  const L = v?.lectura ?? null, leyendo = L?.estado === "leyendo" ? L.id : null;
  useEffect(() => { if (!leyendo) return; const t = setInterval(() => void ver(leyendo), 3000); return () => clearInterval(t); }, [leyendo, ver]);
  // El borrador que llegó pasa a la lista editable UNA vez: volver a mirar el estado no pisa lo que el dueño ya escribió.
  if (L?.borrador && L.id !== de) {
    const ya = new Set(L.ya);
    setDe(L.id); setAb(null);
    setS(L.borrador.secciones.map((s) => ({ nombre: s.nombre, platos: s.platos.map((p) => ({ k: p.k, nombre: p.nombre, desc: p.desc, precio: escrito(p.cents), nl: p.nl, va: !ya.has(p.k), ya: ya.has(p.k),
      tamanos: p.tamanos.map((o) => ({ n: o.n, precio: escrito(o.cents) })), opciones: p.opciones.map((o) => ({ n: o.n, precio: escrito(o.cents) })) })) })));
  }

  const elegir = async (lista: File[]) => {
    setMal(null); setSubiendo(true);
    // De una en una y en orden: así se leen las páginas como las mandó.
    for (const f of lista.slice(0, MAX - fotos.length)) {
      const r = await subirFotoCarta(negocio, f).catch(() => null);
      if (!r?.ok || !r.id) { decir(r); break; }
      const url = URL.createObjectURL(f), id = r.id; urls.current.push(url);
      setFotos((x) => [...x, { k: id, url, id }]);
    }
    setSubiendo(false);
  };
  const empezar = () => start(async () => {
    setMal(null);
    const r = await cartaEmpezar(negocio, fotos.flatMap((f) => (f.id ? [f.id] : []))).catch(() => null);
    if (!r?.ok) { decir(r); return; }
    setFotos([]); await ver(r.id);
  });
  const plato = (k: string, x: Partial<Plato>) => setS((s) => s.map((y) => ({ ...y, platos: y.platos.map((p) => (p.k === k ? { ...p, ...x } : p)) })));
  const van = S.flatMap((s) => s.platos).filter((p) => p.va), faltan = van.filter(falta).length;
  const agregar = () => start(async () => {
    if (!L) return;
    setMal(null);
    const r = await cartaAplicar(negocio, L.id, { clase, secciones: S.map((s) => ({ nombre: s.nombre, platos: s.platos.filter((p) => p.va).map((p) => ({ nombre: p.nombre, desc: p.desc, precio: p.precio, tamanos: p.tamanos, opciones: p.opciones })) })) }).catch(() => null);
    if (!r?.ok) { decir(r); return; }
    setListo(r.platos);
  });
  const descartar = () => start(async () => {
    if (!L) return;
    setMal(null);
    const r = await cartaDescartar(negocio, L.id).catch(() => null);
    if (!r?.ok) { decir(r); return; }
    setQuitar(false); setS([]); setDe(null); await ver();
  });

  const B: Bloque[] = [{ type: "head", eye: E2("MENÚ", "MENU"), t: E2("Leer tu carta de una foto", "Read your menu from a photo"), onBack: onVolver,
    s: E2("Sacamos los platos y precios de tu carta. Tú los revisas antes de que entren a tu menú.", "We take the items and prices from your menu. You review them before they go on your menu.") }];
  const aMano = { l: E2("Escribirlos a mano", "Type them by hand"), v: "secondary", onClick: onAMano };
  if (mal) B.push(avisoPanel(mal));
  if (listo !== null) {
    B.push({ type: "empty", icon: "check", t: listo === 1 ? E2("1 plato en tu menú", "1 item on your menu") : E2(`${listo} platos en tu menú`, `${listo} items on your menu`),
      s: E2("Están ocultos. Revisa sus fotos y lo que llevan, enciende la venta de cada plato y muestra su categoría cuando quieras.", "They’re hidden. Check their photos and what’s in them, turn on sales for each item, and show its category when you’re ready."),
      cta: E2("Ver mi menú", "See my menu"), onCta: () => onListo(listo) });
  } else if (!v) {
    if (cayo) B.push({ type: "note", tone: "warn", t: E2("No pudimos abrir esta pantalla.", "We couldn’t open this screen."), cta: E2("Probar otra vez", "Try again"), onCta: () => void ver() });
  } else if (leyendo) {
    B.push({ type: "note", tone: "info", icon: "clock", t: E2("Estamos leyendo tu carta. Tarda uno o dos minutos. Puedes salir y volver.", "We’re reading your menu. It takes a minute or two. You can leave and come back.") });
  } else if (L?.estado === "lista" && L.borrador) {
    const b = L.borrador;
    if (L.prueba) B.push({ type: "note", tone: "warn", t: E2("Lectura de prueba: estos platos no salen de tu foto.", "Test reading: these items don’t come from your photo.") });
    B.push({ type: "note", tone: faltan ? "warn" : "info", t: faltan ? (faltan === 1 ? E2("A 1 plato le falta el nombre o un precio. Ábrelo y escríbelo, o quítale la marca.", "1 item is missing its name or a price. Open it and type it, or unmark it.")
      : E2(`A ${faltan} platos les falta el nombre o un precio. Ábrelos y escríbelo, o quítales la marca.`, `${faltan} items are missing a name or a price. Open them and type it, or unmark them.`))
      : E2("Compara cada precio con tu carta: una foto se puede leer mal.", "Check each price against your menu: a photo can be misread.") });
    if (b.sinLeer.length) B.push({ type: "note", tone: "warn", t: E2(`No pudimos leer estas fotos: ${b.sinLeer.join(", ")}. Lo demás está abajo.`, `We couldn’t read these photos: ${b.sinLeer.join(", ")}. The rest is below.`) });
    if (b.cortado) B.push({ type: "note", tone: "warn", t: E2("Tu carta es muy larga y no entró entera. Agrega estos platos y lee el resto después.", "Your menu is very long and didn’t all fit. Add these items and read the rest later.") });
    S.forEach((s, i) => {
      B.push({ type: "field", k: E2("CATEGORÍA", "CATEGORY"), val: s.nombre, max: 40, ph: E2("De tu carta", "From your menu"), onChange: (x) => setS((y) => y.map((z, j) => (j === i ? { ...z, nombre: x } : z))) });
      for (const p of s.platos) {
        const f = p.va && falta(p), abierto = ab === p.k, no = [p.nl.includes("nombre") && p.nombre.trim().length < 2 ? E2("el nombre", "the name") : "", p.nl.includes("precio") && !vale(p.precio) ? E2("el precio", "the price") : "",
          p.nl.includes("desc") && !p.desc ? E2("la descripción", "the description") : ""].filter(Boolean).join(", ");
        B.push({ type: "rows", items: [{ key: p.k, t: p.nombre || E2("Plato sin nombre", "Item with no name"), s: p.desc || undefined, dim: !p.va,
          m: [no ? E2(`NO SE LEYÓ: ${no}`, `NOT READ: ${no}`) : "", p.ya ? E2("YA ESTÁ EN TU MENÚ", "ALREADY ON YOUR MENU") : ""].filter(Boolean).join(" · ") || undefined, mFg: no ? "var(--tl-pro-ink)" : undefined,
          sel: { on: p.va, onClick: () => plato(p.k, { va: !p.va }) }, tag: f ? E2("FALTA", "MISSING") : null, tone: "danger",
          r: p.tamanos.length ? E2(`${p.tamanos.length} tamaños`, `${p.tamanos.length} sizes`) : enUsd(p.precio), onClick: () => setAb(abierto ? null : p.k) }] });
        if (!abierto) continue;
        B.push({ type: "field", k: E2("NOMBRE", "NAME"), val: p.nombre, max: 60, onChange: (x) => plato(p.k, { nombre: x }) },
          { type: "field", k: E2("DESCRIPCIÓN", "DESCRIPTION"), val: p.desc, max: 140, area: true, rows: 2, onChange: (x) => plato(p.k, { desc: x }) });
        if (!p.tamanos.length) B.push(cajaDinero(E2, { k: E2("PRECIO", "PRICE"), val: p.precio, ...LIM_NUM.carta, cero: false, ph: "0.00", onChange: (x) => plato(p.k, { precio: x }) }));
        const lista = (campo: "tamanos" | "opciones", rot: string) => p[campo].forEach((o, j) => B.push(
          cajaDinero(E2, { k: `${rot} · ${o.n}`, val: o.precio, ...(campo === "opciones" ? LIM_NUM.cartaOpcion : LIM_NUM.carta), cero: campo === "opciones", ph: "0.00", onChange: (x) => plato(p.k, { [campo]: p[campo].map((q, h) => (h === j ? { ...q, precio: x } : q)) }) }),
          { type: "acts", items: [{ l: E2(`Quitar «${o.n}»`, `Remove “${o.n}”`), v: "ghost", onClick: () => plato(p.k, { [campo]: p[campo].filter((_, h) => h !== j) }) }] }));
        lista("tamanos", E2("TAMAÑO", "SIZE")); lista("opciones", E2("OPCIÓN, LO QUE SUMA", "OPTION, WHAT IT ADDS"));
        B.push({ type: "acts", items: [{ l: E2("Listo", "Done"), v: "secondary", onClick: () => setAb(null) }] });
      }
    });
    if (v.clase) B.push({ type: "chips", k: E2("QUÉ SON, PARA EL IMPUESTO", "WHAT THEY ARE, FOR TAX"), help: E2("Vale para todos estos platos. Después puedes cambiarlo en cada uno.", "It applies to all these items. You can change it on each one later."),
      items: CLASES_IMPUESTO.filter((k) => k !== "ropa").map((k) => ({ l: E2(CLASE_IMPUESTO_NOMBRE[k].es, CLASE_IMPUESTO_NOMBRE[k].en), v: clase === k ? "selected" : "default", onClick: () => setClase(k) })) });
    B.push({ type: "note", tone: "info", t: E2("Entran ocultos y sin alérgenos marcados: eso lo dices tú en cada plato. Lo que cambies aquí se guarda al agregarlos.", "They go in hidden, with no allergens marked: you say that on each item. What you change here is saved when you add them.") });
    if (quitar) B.push({ type: "note", tone: "danger", t: E2("Se borran esta lista y sus fotos. Tu menú no cambia.", "This list and its photos are deleted. Your menu doesn’t change.") },
      { type: "acts", items: [{ l: E2("Sí, descartar", "Yes, discard"), v: "danger", off: pend, onClick: descartar }, { l: E2("Seguir revisando", "Keep reviewing"), v: "secondary", onClick: () => setQuitar(false) }] });
    else {
      // Con «Agregar» apagado, el porqué va justo encima: lo de arriba queda lejos en una carta larga.
      const porque = [!van.length ? E2("marca al menos un plato", "mark at least one item") : "", faltan ? (faltan === 1 ? E2("el nombre o el precio de 1 plato", "the name or price of 1 item") : E2(`el nombre o el precio de ${faltan} platos`, `the name or price of ${faltan} items`)) : "",
        v.clase && !clase ? E2("elegir qué son, para el impuesto", "choose what they are, for tax") : ""].filter(Boolean).join(" · ");
      if (porque) B.push({ type: "note", tone: "warn", t: E2(`Para agregar falta: ${porque}.`, `To add, you still need: ${porque}.`) });
      B.push({ type: "acts", items: [{ l: pend ? E2("Agregando…", "Adding…") : van.length === 1 ? E2("Agregar 1 plato al menú", "Add 1 item to the menu") : E2(`Agregar ${van.length} platos al menú`, `Add ${van.length} items to the menu`), v: "primary", icon: "check",
      off: pend || !van.length || !!faltan || (v.clase && !clase), onClick: agregar }, { l: E2("Descartar", "Discard"), v: "ghost", off: pend, onClick: () => setQuitar(true) }] });
    }
  } else {
    if (L?.estado === "fallo") B.push({ type: "note", tone: "warn", t: L.motivo === "nada" ? E2("No encontramos platos en esas fotos. Prueba con una más cerca, derecha y con buena luz.", "We found no items in those photos. Try one that’s closer, straight and well lit.")
      : L.motivo === "tope" ? E2("Hoy ya no podemos leer más cartas. Prueba mañana o escribe tus platos a mano.", "We can’t read any more menus today. Try tomorrow or type your items by hand.")
      : L.motivo === "sin_servicio" ? E2("Ahora no podemos leer fotos. Escribe tus platos a mano.", "We can’t read photos right now. Type your items by hand.")
      : E2("No pudimos leer tu carta. Prueba otra vez o escribe tus platos a mano.", "We couldn’t read your menu. Try again or type your items by hand.") });
    if (!v.on) B.push({ type: "note", tone: "info", t: E2("Leer tu carta de una foto no está disponible ahora. Puedes escribir tus platos a mano.", "Reading your menu from a photo isn’t available right now. You can type your items by hand.") }, { type: "acts", items: [aMano] });
    else if (!v.quedan) B.push({ type: "note", tone: "info", t: E2("Ya leíste tu carta varias veces hoy. Prueba mañana o escribe tus platos a mano.", "You’ve had your menu read several times today. Try tomorrow or type your items by hand.") }, { type: "acts", items: [aMano] });
    else B.push({ type: "photos", k: E2("FOTOS DE TU CARTA", "PHOTOS OF YOUR MENU"), count: `${fotos.length} / ${MAX}`, cols: 3, addL: subiendo ? E2("Subiendo…", "Uploading…") : E2("Agregar fotos", "Add photos"),
        items: fotos.map((f, i) => ({ key: f.k, bg: f.url, tag: String(i + 1), on: sel === f.k, onClick: () => setSel(sel === f.k ? null : f.k) })), onAdd: fotos.length < MAX && !subiendo && !pend ? () => entrada.current?.click() : undefined,
        selActs: sel ? [{ l: E2("Quitar foto", "Remove photo"), v: "ghost", onClick: () => { setFotos((x) => x.filter((f) => f.k !== sel)); setSel(null); } }] : undefined },
      { type: "note", tone: "info", t: E2("Una foto por página, derecha y con buena luz. Las lee una inteligencia artificial. No salen en tu página y las borramos cuando terminas.", "One photo per page, straight and well lit. An artificial intelligence reads them. They don’t show on your page and we delete them when you finish.") },
      { type: "acts", items: [{ l: pend ? E2("Enviando…", "Sending…") : E2("Leer mi carta", "Read my menu"), v: "primary", off: !fotos.length || subiendo || pend, onClick: empezar }, aMano] });
  }
  return (
    <div data-pantalla="PANEL-CARTA-FOTO" aria-busy={!v && !cayo} style={{ display: "flex", flexDirection: "column", gap: 14, minHeight: 180 }}>
      <PanelBloques bloques={B} h1={24} />
      <input ref={entrada} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; if (f.length) void elegir(f); }} />
    </div>
  );
}
