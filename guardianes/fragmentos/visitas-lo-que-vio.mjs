// 24 dic (Va-1e; revisión de Autos: AUT-45, 48 y 49) · Guardián visitasLoQueVio.
//   · El teléfono de la persona sale al negocio solo en una llamada (precalificación u oferta), solo confirmada, nunca en espera ni en la vista del equipo, y cada vista queda auditada.
//   · Lo que se guarda como «lo que viste al pedir» se comparó antes con lo que la pantalla tenía: si cambió, no se guarda.
//   · Un carro que no va por la calle no tiene prueba de manejo: ni al pedir, ni al confirmar, ni al aceptar otra hora.
//   · AUT-53 · La hora la cambia solo quien pidió la visita, sobre lo que tenía a la vista, con los candados en su orden; el cupo nuevo se toma y el de antes se suelta juntos (pasarCupo), y el
//     negocio no contesta sobre una hora que ya cambió. Prueba: pruebas/e2e/visita-cambiar-hora.cjs.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesVisitasLoQueVio.cjs. Prueba: pruebas/e2e/visitas-lo-que-vio.cjs.
const G = "visitasLoQueVio";
export const NOMBRE = G;
const V = "apps/web/lib/visitas-inm.ts", C = "apps/web/lib/visitas-inm-comun.ts", Z = "apps/web/app/(app)/n/[id]/ver/Visita.tsx", P = "apps/web/app/panel/Visitas.tsx", D = "apps/web/app/(app)/n/[id]/Dealer.tsx";
export function visitasLoQueVio({ falla, sinComent }) {
  const v = sinComent(V), c = sinComent(C), z = sinComent(Z), p = sinComent(P), d = sinComent(D);
  const pide = (ok, f, t) => { if (!ok) falla(G, f, 0, t); };
  // El teléfono.
  const det = v.slice(v.indexOf("export async function visDetalle("));
  pide(/if \(soloLlamada\(queDe\(o\)\) && confirmada && !o\.pausa && !soloLectura\(\)\) \{/.test(det) && /const confirmada = o\.status === "confirmed";/.test(det), V, "el teléfono, solo en una llamada confirmada, sin pausa y fuera de la vista del equipo");
  pide(/select case when \$\{VE_TELEFONO\("o"\)\} then u\.phone end as tel [^`]*o\.business_id = \$2 and o\.kind = 'visit' and o\.status = 'confirmed' and u\.phone_verified_at is not null`/.test(det) && /if \(tel\) await db\(\)\.query\(`insert into audit_entries [^`]*'vis\.ver_telefono'/.test(det), V, "la consulta del teléfono exige su negocio y confirmada, y cada vista queda auditada");
  pide((v.match(/u\.phone\b/g) ?? []).length === 1, V, "el teléfono de la persona se lee en un solo sitio (el detalle)");
  // Lo que vio.
  const ped = v.slice(v.indexOf("export async function pedirVisita("), v.indexOf("export const EN_PAUSA")), a = ped.search(/if \(f\.visto !== vistoDe\(it\.copia\)\) \{ await c\.query\("rollback"\); return no\(/), b = ped.indexOf("insert into operations (");
  pide(a > 0 && b > a, V, "antes de guardar se compara lo que la persona vio con lo de ahora; si cambió, no se guarda");
  pide(/visto: vistoDe\(cp\)/.test(z) && /if \("precio" in r && r\.precio\) refrescar\(router\);/.test(z), Z, "la pantalla manda lo que enseñó y, si cambió, enseña lo nuevo");
  const campos = /export const vistoDe = [\s\S]*?JSON\.stringify\(\[([^\]]*)\]\);/.exec(c)?.[1] ?? "";
  pide(["rent", "dep", "appFee", "fees", "moveIn", "price", "cuota", "downPct", "puerta", "est", "bhph", "titulo", "svcCents"].every((k) => new RegExp(`\\bc\\.${k}\\b`).test(campos)), C, "vistoDe lleva todo el dinero y el título de la copia");
  // Un carro que no circula.
  pide(/que: noCircula\(v\) \? "lote" : "prueba"/.test(v) && /export const noCircula = [^\n]*=> x\.title === "salvage" \|\| !x\.street;/.test(c), V, "un carro que no va por la calle se ve en el lote, no se maneja");
  pide(/if \(it\.que === "lote" && \(f\.que === "prueba" \|\| f\.casa\)\) \{/.test(ped) && (v.match(/if \(await noSeManeja\(c, o\)\) return NO_SE_MANEJA;/g) ?? []).length === 2, V, "el servidor rechaza la prueba de un carro que no circula al pedir, al confirmar y al aceptar otra hora");
  pide(/\(it\.que === "prueba" \|\| it\.que === "lote"\) && f\.que !== it\.que\) \{[^\n]*\{ precio: true \}/.test(ped), V, "si el carro cambió entre «prueba» y «verlo en el lote», la pantalla se refresca");
  pide((d.match(/QUE\[noCircula\(x\) \? "lote" : "prueba"\]\.pedir/g) ?? []).length === 2 && !/E2\("Prueba de manejo", "Test drive"\), icon: x/.test(d), D, "la lista y la hoja del carro dicen «Verlo en el lote»");
  // Cambiar la hora (AUT-53).
  const cam = v.slice(v.indexOf("export async function cambiarHoraVisita("), v.indexOf("async function yaSeRento(")), orden = ["await candadosHora(c, o0, [quiere]);", "await candadoAnuncio(c, o0.biz, o0.det.item_id);",
    'await leer(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);', "if (!mismaHora || visto.estado !== o.status) return", "await frenoCambio(c, o)", 'if (!(await itemDe(c, e.x, String(o.det.item_id)))) return', "await cierraVis(c, o, e.h.dia, e.h.min)", "if (!(await pasarCupo(c, g, grupoVivo(o)))) return tomada;", "update operations set status = 'pending'"].map((x) => cam.indexOf(x));
  pide(orden.every((x, i) => x > 0 && (!i || x > orden[i - 1])) && !/insert into operations|seats_booked/.test(cam), V, "cambiar la hora: candados, su visita, lo que veía, por qué no, y el cupo nuevo antes de escribir; nunca nace otra operación");
  pide(/if \(visto != null && visto !== slotDe\(String\(o\.det\.dia\), Number\(o\.det\.min\)\)\) return no\(/.test(v) && [...p.matchAll(/visResponder\(([^)]*\)?)/g)].every((m) => /visto\(x\)/.test(m[1])), P, "el negocio contesta sobre la hora que ve: si la persona la cambió, se le enseña la nueva");
  // Los textos.
  pide(!/llamada \? E2\("Gratis", "Free"\) : cp\.svcCents/.test(z) && /it\.gratis \? E2\("Gratis", "Free"\)/.test(z) && /s\.gratis \? "Gratis" : "Pregunta el precio"/.test(v), Z, "«Gratis» solo si el negocio lo marcó gratis: un servicio con precio dice su precio");
  pide(/type: "acts", items: \[\s*\.\.\.\(x\.tel \? /.test(p), P, "confirmada, el panel trae «Llamar»");
}
