// 25 dic (Seguridad · S-147) · Guardián puertaAparatoFuera. Lo que un aparato que está fuera de la puerta no cambia ni recibe en el resto del panel:
//   (1) un evento publicado: la edad que pide ID, la entrada y el cupo se quedan como están; lo decide el servidor y la pantalla dice por qué;
//   (2) Noche: el teléfono dado de baja (y solo él, no el que espera ni el que nunca se registró) no marca llegadas ni recibe quién va;
//   (3) la lista de teléfonos de la puerta no le llega.
// Al revés: pruebas/alreves/alrevesPuertaAparatoFuera.cjs. Lo que pasa de verdad: pruebas/e2e/puerta-aparato-fuera.cjs.
const G = "puertaAparatoFuera";
export const NOMBRE = G;
export function puertaAparatoFuera({ falla, sinComent, archivos }) {
  const W = "apps/web/", AP = W + "lib/puerta-aparatos.ts", EV = W + "lib/evt.ts", AE = W + "app/panel/acciones-eventos.ts", AN = W + "app/panel/acciones-noche.ts", PG = W + "app/panel/[id]/[[...r]]/page.tsx",
    EP = W + "app/panel/EventosPanel.tsx", NR = W + "app/panel/NocheReservas.tsx";
  const lee = (f) => sinComent(f).replace(/\s+/g, " "), pide = (f, t, re, m) => { if (!re.test(t)) falla(G, f, 0, m); };
  const cuerpo = (t, n) => { const i = t.search(new RegExp(`export async function ${n}\\(`)); if (i < 0) return ""; const z = t.slice(i + 22).search(/ (export )?(async )?function \w+\(/); return z < 0 ? t.slice(i) : t.slice(i, i + 22 + z); };
  // (1)
  const ev = lee(EV), g = cuerpo(ev, "guardarEvento"), ae = lee(AE);
  pide(AE, cuerpo(ae, "evtGuardar"), /puertaFija: !!\(await desdeFuera\(a\.negocio\.id, a\.yo\.id\)\) \}/, "guardar un evento no mira desde qué aparato");
  const iF = g.search(/if \(e && vivo && o\.puertaFija\) \{ if \(d\.edad !== \(e\.pending\?\.edad \?\? e\.min_age\) \|\| d\.entrada !== \(e\.pending\?\.entrada \?\? e\.entry\) \|\| \(d\.entrada !== "tickets" && \(d\.cupo !== e\.rsvp_capacity \|\| d\.dcap !== \(e\.pending\?\.dcap \?\? e\.day_cap\)\)\)\) return no\(/),
    iP = g.search(/d\.pideId = e\.id_required; d\.cupo = e\.rsvp_capacity; \}/), iE = g.search(/await escribir\(/);
  if (iF < 0 || iP < iF || iE < iP) falla(G, EV, 0, "desde fuera de la puerta se cambia quién entra a un evento publicado");
  const ep = lee(EP);
  if (!/const fija = vivo && !!X\.puertaFuera,/.test(ep) || !/\.filter\(\(v\) => !fija \|\| v === d\.entrada\)/.test(ep) || !/F\.ages\.filter\(\(a\) => !fija \|\| a === d\.edad\)/.test(ep) || !/if \(fija\) out\.push\(porFija\);/.test(ep) || !/if \(fija\) out\.push\(\{ type: "kv", items: \[\{ k: E2\("CUPO", "SPOTS"\)/.test(ep))
    falla(G, EP, 0, "el editor ofrece cambiar lo que no se va a guardar, o no dice por qué");
  // (2)
  pide(AP, cuerpo(lee(AP), "dadoDeBaja"), /return \(await estadoAparato\(negocio, userId, await aparatoDeAhora\(\), c\)\) !== "revocado" \? null : no\(/, "Noche: se cierra a quien solo espera, o no se cierra al dado de baja");
  const an = lee(AN);
  // Toda acción de Noche que llama a marcar, deshacer, adelantar o aclarar una llegada.
  for (const m of an.matchAll(/export async function (\w+)\(/g)) {
    const t = cuerpo(an, m[1]), i = t.search(/\b(marcarNoche|deshacerEntrada|proponerEntrada|aclararNoche)\(/);
    if (i >= 0 && !/const baja = await dadoDeBaja\(a\.negocio\.id, a\.yo\.id\); if \(baja\) return r2\(baja\);/.test(t.slice(0, i))) falla(G, AN, 0, `${m[1]}: el teléfono dado de baja marca llegadas de Noche`);
  }
  for (const n of ["nocheMarcar", "nocheAdelantar", "nocheDeshacer", "nocheAclarar"]) if (!cuerpo(an, n)) falla(G, AN, 0, `${n} ya no está: revisar qué acción marca la llegada`);
  const pg = lee(PG);
  if (!/const baja = equipo \? null : await \(await import\("@\/lib\/puerta-aparatos"\)\)\.dadoDeBaja\(d\.id, acc\.yo\.id\);/.test(pg) || !/hoy: baja && hoyN \? \{ \.\.\.hoyN, dudas: \[\], mesas: \[\], lista: \[\] \} : hoyN, det: baja && detN && detN\.st !== "pending" && detN\.st !== "change_proposed" \? null : detN \}/.test(pg))
    falla(G, PG, 0, "al teléfono dado de baja le llega quién va esta noche");
  const nr = lee(NR);
  if (!/if \(c\.noc\?\.baja\) out\.push\(notaBaja\(c, c\.noc\.baja\)\);/.test(nr) || !/if \(!x && c\.noc\?\.baja\) return \{/.test(nr)) falla(G, NR, 0, "el teléfono dado de baja no sabe por qué no ve la noche");
  pide(NR, nr, /notaBaja\(c, c\.noc\.baja\), \.\.\.ayudaCita\(c,/, "la ayuda que espera respuesta no se contesta desde el teléfono dado de baja");
  // Nadie más los llama: otra pantalla que marque llegadas o guarde un evento ya creado pasa por aquí.
  for (const f of archivos.filter((x) => /^apps\/web\/(app|lib)\/.*\.tsx?$/.test(x) && x !== AN && x !== AE && x !== EV && x !== W + "lib/noche-reservas.ts")) {
    const t = lee(f);
    if (/\b(marcarNoche|deshacerEntrada|proponerEntrada)\(/.test(t) || /\baclararNoche\((?! ?\{ usuario:)/.test(t)) falla(G, f, 0, "marca llegadas de Noche fuera de acciones-noche.ts, sin mirar el teléfono");
    if (/\bguardarEvento\((?!\{ userId: a\.yo\.id, negocio: a\.negocio\.id \}, null,)/.test(t)) falla(G, f, 0, "guarda un evento ya creado sin mirar desde qué aparato");
  }
  // (3)
  if (!/telefonos: fuera \? \[\] : await \(await import\("@\/lib\/puerta-aparatos"\)\)\.telefonosDe\(d\.id\)/.test(pg)) falla(G, PG, 0, "al aparato que está fuera le llegan los teléfonos de la puerta");
}
