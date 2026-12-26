// 23 dic (Hogar H-1b, P2; decisión DE) · Guardián avisoNegocioSeFue: cuando un negocio deja de dar servicio, el cliente con algo vivo lo sabe una vez y nunca por qué.
//   (1) el aviso sale solo de lib/negocio-se-fue.ts, una vez por persona y negocio (unaVez), y vuelve a mirar negocio_se_fue justo antes;
//   (2) ningún texto dice el motivo: ni la plantilla, ni la franja, ni la página, ni la solicitud; y la consulta no lee el motivo ni el estado para mostrarlos;
//       y tiene su versión neutra (sin el nombre y privada en la pantalla bloqueada) para Doctores y lo reservado, que elige el barrido;
//   (3) nada de esto cancela, cobra, devuelve ni cambia el estado de nada: solo la renta que nadie recogió, con la función de lib/rentas.ts;
//   (4) la franja y la página se las enseña el servidor solo a su dueño, con sesión;  (5) la franja es una pieza, y está en la página de cada tipo de operación;
//   (6) la corre el barrido;  (7) lo que venció no se le vuelve a mandar a un negocio que se fue;  (8) la licencia vencida o retirada desde el 360 avisa, sin la nota interna.
// Lo carga cargarFragmentos. Al revés: pruebas/alreves/alrevesAvisoNegocioSeFue.cjs. Lo que pasa de verdad: pruebas/e2e/negocio-se-fue.cjs.
const G = "avisoNegocioSeFue";
export const NOMBRE = G;
const F = "apps/web/lib/negocio-se-fue.ts", R = "apps/web/lib/rentas.ts", B = "apps/web/lib/barrido.ts", S = "apps/web/lib/solicitudes.ts", L = "apps/web/app/admin/acciones-negocios.ts";
const APP = "apps/web/app/(app)/", UIF = `${APP}NegocioSeFue.tsx`, FR = `${APP}FranjaSeFue.tsx`, PN = `${APP}n/[id]/page.tsx`, SO = [`${APP}pre/[num]/Solicitud.tsx`, `${APP}pre/[num]/SolicitudAuto.tsx`], M = "packages/db/migrations/0591_negocio_se_fue_aviso.sql";
const PAGINAS = ["cita/[num]", "pedido/[num]", "mercado/[num]", "reserva/[num]", "renta/[num]", "insc/[num]", "noche/[num]", "fiesta/[num]", "apartado/[num]", "viaje/[num]", "privado/[num]", "vis/[num]", "eventos/orden/[num]", "cuenta/boletos/[codigo]", "plan/[num]"].map((x) => `${APP}${x}/page.tsx`);
const DELATA = /suspend|sancion|fraud|motivo|raz[oó]n|\breason|cerr[óo] (?:para|su)|closed (?:for|its)|borr[óo]|delet|expuls|banned/i;

export function avisoNegocioSeFue({ existsSync, falla, sinComent, archivos, readFileSync }) {
  for (const f of [F, R, B, S, L, UIF, FR, PN, M, ...SO, ...PAGINAS]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del negocio que se fue");
  const t = Object.fromEntries([F, R, B, S, L, UIF, FR, PN, ...SO].map((f) => [f, sinComent(f)]));
  const fn = (f, n) => { const i = t[f].search(new RegExp(`(?:export )?(?:async )?function ${n}\\(`)); return i < 0 ? "" : t[f].slice(i, t[f].indexOf("\n}", i)); };
  const barre = fn(F, "barrerNegociosIdos");
  // (1)
  for (const f of archivos.filter((x) => /^(apps\/web|packages|services)\/.*\.(tsx?|mjs|js)$/.test(x) && x !== F && existsSync(x)))
    if (/avisar\w*\([^;]*["']negocio_se_fue["']/.test(sinComent(f))) falla(G, f, 0, "el aviso sale solo de lib/negocio-se-fue.ts");
  if (!/unaVez: `negocio_se_fue:\$\{x\.b\}:\$\{x\.marca\}`/.test(barre) || !/group by b, u\)/.test(barre) || !/a\.tpl in \('negocio_se_fue', 'sal_negocio_se_fue'\) and a\.ref_kind = 'business' and a\.ref_id = g\.b and a\.created_at >= g\.ultima/.test(barre)) falla(G, F, 0, "un aviso por persona y negocio, y no se repite por lo mismo");
  const mira = barre.indexOf("select negocio_se_fue($1::text) as v"), sale = barre.indexOf("await avisar(");
  if (mira < 0 || sale < mira || !/\?\.v !== true\) return;/.test(barre.slice(mira, sale))) falla(G, F, 0, "justo antes de avisar se vuelve a mirar si el negocio ya volvió");
  // (2)
  const plantilla = (readFileSync(M, "utf8").replace(/--[^\n]*/g, "").match(/'\{"es":[^']*\}'/g) ?? []).join(" ");
  if (!plantilla || DELATA.test(plantilla)) falla(G, M, 0, "el aviso no dice el motivo");
  for (const f of archivos.filter((x) => /^packages\/db\/migrations\/\d{4}_.*\.sql$/.test(x) && x > M && existsSync(x))) { const q = readFileSync(f, "utf8").replace(/--[^\n]*/g, ""); if (q.includes("'negocio_se_fue'") && DELATA.test(q)) falla(G, f, 0, "el aviso no dice el motivo"); }
  if (!/await avisar\(x\.u, x\.neutro \? "sal_negocio_se_fue" : "negocio_se_fue", x\.neutro \? \{\} : \{ negocio: x\.nombre \}, /.test(barre) || /status_reason|status_detail/.test(t[F])) falla(G, F, 0, "al aviso solo le llega el nombre del negocio, y al neutro nada");
  if (!/\('sal_negocio_se_fue', 'tx', null, false, 'nunca', true, true, [^{]*'\{[^{}]*\}',\s*'\{[^{}]*\}'\)/.test(readFileSync(M, "utf8"))) falla(G, M, 0, "la versión neutra del aviso no lleva ninguna variable y es privada en la pantalla bloqueada");
  if (!/negocio_delicado\(b\.id\) as neutro/.test(barre) || !/f\.neutro or coalesce\(o\.details->>'rubro' = 'salud', false\) or coalesce\(o\.details->>'neutro' = 'true', false\) as neutro/.test(barre) || !/bool_or\(neutro\) as neutro/.test(barre)) falla(G, F, 0, "en un negocio delicado (negocio_delicado, 0805) y en lo reservado sale la versión neutra, aunque sea una sola de sus cosas");
  if (DELATA.test(t[UIF])) falla(G, UIF, 0, "la franja no dice el motivo");
  for (const f of SO) if (t[f].split("\n").some((l) => /\bfue\b.*E2\(/.test(l) && DELATA.test(l))) falla(G, f, 0, "la solicitud no dice el motivo");
  // (3)
  if (/\b(update|insert into|delete from)\s+[a-z_]+/i.test(t[F]) || /pasarela|devolverOperacion|liberar|retener|cobrar\w*\(/.test(t[F])) falla(G, F, 0, "el aviso no cancela, no cobra, no devuelve y no cambia ningún estado");
  if (!/"rentasNoRecogidas", \(\) => rentas\.barrerNoRecogidas\(\)\],\s*\["negociosIdos"/.test(t[B]) || !/r\.status = 'held'[^`]*negocio_se_fue\(z\.id\)/.test(fn(R, "barrerNoRecogidas")) || !/, noRecogida\);/.test(fn(R, "barrerNoRecogidas"))) falla(G, R, 0, "la renta que nadie recogió se cierra con su función, solo si el negocio se fue");
  // (4)
  if (!/and \(o\.user_id = \$2::uuid or \(o\.kind = 'tickets' and exists \([^`]*k\.holder_user_id = \$2::uuid\)\)\)\s+and \$\{VIVA\} and negocio_se_fue\(o\.business_id\)/.test(fn(F, "franjaSeFue"))) falla(G, F, 0, "la franja sale solo a su dueño, en algo vivo y con el negocio ido");
  const ido = fn(F, "negocioIdo");
  if (!/negocio_se_fue\(x\.id\)/.test(ido) || !/o\.user_id = \$1::uuid and o\.business_id = b\.id and \$\{VIVA\}/.test(ido) || !/r\.user_id = \$1::uuid and \$\{ABIERTA\}/.test(ido) || !/if \(!L\.length\) return null;/.test(ido) || !/const ido = u \? await negocioIdo\(u\.id, id\) : null;/.test(t[PN])) falla(G, PN, 0, "la página de un negocio que se fue, solo a quien tiene algo vivo con él y con sesión");
  if (/if \(!f\) \{(?:(?!\n  \}).)*negocioIdo\(/s.test(t[PN])) falla(G, PN, 0, "lo suyo se le enseña también cuando la página del negocio sigue abierta para los demás");
  // (5)
  if (!/<InfoCard/.test(fn(UIF, "AvisoSeFue")) || !/franjaSeFue\(persona, numero\)/.test(t[FR])) falla(G, FR, 0, "la franja es una sola pieza");
  for (const f of PAGINAS) if (!/franja=\{(?:<>)?<FranjaSeFue persona=\{u\.id\} numero=/.test(sinComent(f))) falla(G, f, 0, "la página de lo pedido enseña la franja");
  // (6)
  if (!/"negociosIdos", async \(\) => \(await import\("\.\/negocio-se-fue"\)\)\.barrerNegociosIdos\(\)/.test(t[B])) falla(G, B, 0, "el barrido manda el aviso");
  // (7)
  if (!/status = 'expired' and not negocio_se_fue\(business_id\)/.test(t[S]) || !/if \(!solo\.length\) return no\(/.test(t[S])) falla(G, S, 0, "lo que venció no vuelve a un negocio que se fue");
  // (8)
  const lic = fn(L, "licencia"), av = lic.slice(lic.indexOf("await avisarNegocio("));
  if (!/accion === "expired" \|\| accion === "revoked"\) avisa =/.test(lic) || !/^await avisarNegocio\(id, "biz_licencia_no", /.test(av) || /motivo\)|: motivo\b|nota/.test(av)) falla(G, L, 0, "la licencia vencida o retirada desde el 360 avisa al negocio, sin la nota interna");
}
