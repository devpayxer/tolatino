// 25 dic (Seguridad · S-147) · Guardián puertaAparatoFuera. Lo que un aparato que está fuera de la puerta no cambia ni recibe en el resto del panel:
//   (1) un evento publicado: la edad que pide ID, la entrada y el cupo se quedan como están; lo decide el servidor y la pantalla dice por qué;
//   (2) Noche: el teléfono dado de baja, y quien tiene uno de baja y entra desde otro sin aprobar (salvo el dueño), no marca llegadas ni recibe quién va; quien nunca tuvo uno
//       de baja sigue igual. Quien queda fuera puede pedir permiso, y a quien lo aprueba se le dice que esa persona tiene otro aparato de baja;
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
  const iF = g.search(/const espera = e && e\.pending_status === "review" && !org\.verificado \? e\.pending : null; if \(e && vivo && o\.puertaFija\) \{ const antes = conPendiente\(aBorrador\(e, \{ lu: \[\], fotos: \[\] \}\), espera\); if \(d\.edad !== \(espera\?\.edad \?\? e\.min_age\) \|\| d\.entrada !== \(espera\?\.entrada \?\? e\.entry\) \|\| \(d\.entrada !== "tickets" && d\.cupo !== e\.rsvp_capacity\) \|\| d\.dcap !== \(espera\?\.dcap \?\? e\.day_cap\) \|\| cuantos\(d\.boletos, d\.mesas\) !== cuantos\(espera\?\.boletos \?\? e\.tickets_cfg, espera\?\.mesas \?\? e\.tables_cfg\) \|\| cuantasFechas\(d, x\.b\.hoy\) !== cuantasFechas\(antes, x\.b\.hoy\)\) return no\(/),
    iP = g.search(/d\.pideId = e\.id_required; d\.cupo = e\.rsvp_capacity; \}/), iE = g.search(/await escribir\(/);
  if (iF < 0 || iP < iF || iE < iP) falla(G, EV, 0, "desde fuera de la puerta se cambia quién entra a un evento publicado");
  pide(EV, g, /if \(e\.pending && \(!o\.puertaFija \|\| espera\)\) \{/, "desde fuera de la puerta se borra el cambio devuelto");
  pide(EV, ev, /const cuantos = [^;]*\[x\.id, x\.cap, x\.dy \?\? null, !!x\.off\][^;]*\[x\.id, x\.cap, x\.seats\]/, "desde fuera de la puerta se cambia quién entra a un evento publicado");
  pide(EV, ev, /const cuantasFechas = [^;]*\["dias", d\.span, d\.dia\][^;]*\["serie", d\.rep\.k, \[\.\.\.d\.rep\.days\]\.map\(Number\)\.sort\(\), d\.rep\.n, d\.dia, d\.rep\.skip\./, "desde fuera de la puerta se cambia quién entra a un evento publicado");
  // Cada campo del evento está decidido: el que sube cuánta gente entra se compara arriba; el que no, está en esta lista con su porqué. Uno nuevo obliga a mirarlo.
  const NO_SUBE = ["fmt" /* fijo si está publicado */, "ti", "desc", "fotos", "h0", "h1", "puertas", "dh" /* a qué hora, no cuántos */, "donde", "lugar", "dir", "cp", "personas", "maxP" /* se reparte el mismo cupo */, "contar", "extras" /* no dan entrada */,
    "hasta" /* hasta cuándo se vende la misma cantidad */, "lu", "gen", "vest", "ninos", "comidaLocal", "antes", "esp"], SUBE = ["dia", "entrada", "cupo", "boletos", "mesas", "edad", "pideId", "rep", "span", "dcap"];
  const campos = [...(lee(W + "lib/evt-comun.ts").match(/export interface BorradorEvt \{(.*?)\n? \}|export type BorradorEvt = \{(.*?) \};/)?.slice(1).filter(Boolean)[0] ?? "").replace(/\{[^{}]*\}/g, "").matchAll(/(\w+)\??:/g)].map((m) => m[1]);
  const sueltos = campos.filter((k) => !NO_SUBE.includes(k) && !SUBE.includes(k));
  if (campos.length < 30 || sueltos.length) falla(G, W + "lib/evt-comun.ts", 0, `campos del evento sin decidir si suben cuánta gente entra: ${sueltos.join(", ") || "no se pudieron leer"}`);
  pide(AE, cuerpo(ae, "evtSaltar"), /const fuera = saltar \? null : await desdeFuera\(a\.negocio\.id, a\.yo\.id\); if \(fuera\) return \{ ok: false, mensaje: fuera\.msg \}; const r = /, "desde fuera de la puerta se vuelve a abrir una fecha saltada");
  const ES = W + "app/panel/EventosSeries.tsx"; pide(ES, lee(ES), /\|\| \(sk && !!c\.evt\?\.puertaFuera\) \? \[\]/, "el editor ofrece cambiar lo que no se va a guardar, o no dice por qué");
  const ep = lee(EP), quietas = (ep.match(/fija \? cuanto\(/g) ?? []).length; // los boletos, las personas de la mesa y las mesas
  if (!/const fija = vivo && !!X\.puertaFuera,/.test(ep) || !/\.filter\(\(v\) => !fija \|\| v === d\.entrada\)/.test(ep) || !/F\.ages\.filter\(\(a\) => !fija \|\| a === d\.edad\)/.test(ep) || !/if \(fija\) out\.push\(porFija\);/.test(ep) || !/if \(fija\) out\.push\(cuanto\(E2\("CUPO", "SPOTS"\)/.test(ep) || !/if \(d\.span > 1 && fija\) out\.push\(cuanto\(E2\("AFORO POR DÍA"/.test(ep) || quietas !== 3 || !/const noSale = vivo && !!X\.puertaFuera && !!e0\?\.pending && \(e0\.pending !== "review" \|\| X\.org\.verificado\) && /.test(ep) || !/\(noSale \? e0\.vivo : e0\.d\)/.test(ep) || !/if \(noSale\) out\.push\(/.test(ep) || !/fija && modoDe\(d\) !== "one" \? null : calendario\(/.test(ep) || !/\.\.\.\(fija \? \[cuanto\(E2\("DURACIÓN"/.test(ep) || !/if \(!fija\) out\.push\(crearPorDia\(/.test(ep) || !/link: !fija && d\.boletos\.length < /.test(ep) || !/link: !fija && d\.boletos\.length > 1/.test(ep) || !/link: !fija && d\.mesas\.length < /.test(ep) || !/link: fija \? undefined : E2\("Quitar", "Remove"\), onLink: \(\) => delA\("mesas"/.test(ep) || !/fija \? \(d\.span > 1 \? cuanto\(E2\("VALE PARA"[^:]*:[^:]*: null\) : valePara\(/.test(ep))
    falla(G, EP, 0, "el editor ofrece cambiar lo que no se va a guardar, o no dice por qué");
  // (2)
  const ap = lee(AP), db = cuerpo(ap, "dadoDeBaja");
  if (!/const e = await estadoAparato\(negocio, userId, await aparatoDeAhora\(\), c\); if \(e === "ok"\) return null; if \(e === "revocado"\) return \{ \.\.\.no\([^;]*pide: false \}; if \(\(await c\.query\(`select 1 from businesses where id = \$1 and owner_user_id = \$2::uuid`, \[negocio, userId\]\)\)\.rowCount\) return null; return \{ \.\.\.no\([^;]*pide: true \}; \}/.test(db))
    falla(G, AP, 0, "Noche: con un teléfono de baja se entra desde otro sin aprobar, o se cierra a quien no toca");
  if (!/const TIENE_PUERTA = `[^`]*or \(equipo_hoy_puede\(\$1, \$2::uuid, '\{ord\}'\) and exists \(select 1 from businesses b where b\.id = \$1 and b\.category_id = 'NEG-NOCHE'\)\)\)`/.test(ap) || !/b\.category_id = 'NEG-NOCHE' and 'ord' = any\(m\.partes\)/.test(cuerpo(ap, "misAparatos")))
    falla(G, AP, 0, "quien atiende la noche queda fuera sin poder pedir permiso");
  const otro = /t\.que = 'espera' then \(select o\.aparato from puerta_telefonos o where o\.negocio = t\.negocio and o\.user_id = t\.user_id and o\.que = 'revocado'/.test(ap) && (ap.match(/\$\{OTRO_DE_BAJA\} from puerta_telefonos t/g) ?? []).length === 2;
  const PA = W + "app/admin/PuertaAdmin.tsx", PP = W + "app/panel/EventosPuerta.tsx";
  if (!otro) falla(G, AP, 0, "quien aprueba un teléfono no sabe que esa persona tiene otro de baja");
  pide(PP, lee(PP), /conOtro\(E2, es, x\.otroDeBaja\), x\.motivo\]/, "quien aprueba un teléfono no sabe que esa persona tiene otro de baja");
  pide(PA, lee(PA), /x\.otroDeBaja && E2\(/, "quien aprueba un teléfono no sabe que esa persona tiene otro de baja");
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
