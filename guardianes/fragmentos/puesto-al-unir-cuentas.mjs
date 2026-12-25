// 24 dic (Productos; permisos y datos personales: CE, nace con su «al revés») · Guardián puestoAlUnirCuentas: al unir dos cuentas, el puesto de mercado que lleva HOY la que
// se va pasa a la que queda, y nada más. (1) El mapa lo mueve y fusionar lo mueve antes de cerrar la cuenta (al cerrarla, users_puestos_soltar suelta lo que quede). (2) La base
// (la ÚLTIMA puestos_antes) no deja que un puesto cambie de una persona a otra fuera de esa fusión, y conserva lo que el vendedor y el mercado no cambian. (3) CON_LA_OTRA
// dice qué pasa con el puesto en su propio mercado y con lo que ya había apartado. (4) La prueba comprueba la expulsión, la carrera y que no sube permisos.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesPuestoAlUnir.cjs. De punta a punta: pruebas/e2e/fusion-puestos.cjs.
export const NOMBRE = "puestoAlUnirCuentas";
const F = "apps/web/lib/datos/fusionar.ts", MD = "packages/db/mapa-de-datos.json", DM = "packages/db/migrations", E = "pruebas/e2e/fusion-puestos.cjs";

export function puestoAlUnirCuentas({ existsSync, readFileSync, readdirSync, falla, sinComent }) {
  const G = NOMBRE;
  for (const f of [F, MD, E]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de la fusión de los puestos");
  const pide = (f, t, x, msg) => { if (!(typeof x === "string" ? t.includes(x) : x.test(t))) falla(G, f, 0, msg); };
  // (1) El mapa y el orden.
  pide(MD, readFileSync(MD, "utf8"), /"mercado_puestos": \{[^\n]*"col": "vendedor_id", "accion": "vaciar", "exporta": "puestos_que_llevas", "fusion": "mover"/, "el puesto que lleva la cuenta que se va pasa a la que queda (mercado_puestos.vendedor_id: «mover»)");
  const fu = sinComent(F), une = fu.indexOf("export async function fusionar("), mueve = fu.indexOf('x.fusion === "mover" && x.rol === "persona"', une), cierra = fu.indexOf("update users set status = 'merged'", une);
  if (une < 0 || mueve < 0 || cierra < 0 || mueve > cierra) falla(G, F, 0, "fusionar mueve los puestos ANTES de cerrar la cuenta: al cerrarla, la base suelta los que queden");
  if (/mercado_puestos(?!\.vendedor_id)/.test(fu)) falla(G, F, 0, "fusionar no escribe los puestos por su cuenta: solo por el mapa (la fila que hoy nombra a la cuenta que se va)");
  // (2) La última definición de la base.
  let pa = "", ar = DM, so = "";
  for (const x of readdirSync(DM).filter((y) => /^\d{4}_.*\.sql$/.test(y)).sort()) {
    const t = readFileSync(`${DM}/${x}`, "utf8");
    for (const m of t.matchAll(/\bcreate or replace function (puestos_antes|users_puestos_soltar)\s*\([\s\S]*?\$\$([\s\S]*?)\$\$/gi)) {
      const c = m[2].replace(/--.*$/gm, "").replace(/\s+/g, " ");
      if (m[1] === "puestos_antes") { pa = c; ar = `${DM}/${x}`; } else so = c;
    }
  }
  const N = "not fusion_en_curso(old.vendedor_id, new.vendedor_id)";
  pide(ar, pa, `if old.vendedor_id is not null and new.vendedor_id is not null and new.vendedor_id is distinct from old.vendedor_id and ${N} then raise exception`, "la base: un puesto no cambia de una persona a otra fuera de la fusión de sus dos cuentas");
  if (pa.split(`(new.vendedor_id is distinct from old.vendedor_id and new.vendedor_id is not null and ${N})`).length !== 3) falla(G, ar, 0, "la base: ni el vendedor ni el mercado ponen a alguien a llevar el puesto");
  pide(ar, pa, "if (select acceso_usuario()) is not null and ((new.nombre, new.lugar, new.dias, new.status, new.hidden_reason, new.hidden_by, new.removed_at) is distinct from (old.nombre, old.lugar, old.dias, old.status, old.hidden_reason, old.hidden_by, old.removed_at)", "la base: lo que el vendedor no cambia sigue cerrado");
  pide(ar, pa, "if (select acceso_negocio()) is not null and ((new.status, new.hidden_reason, new.hidden_by) is distinct from (old.status, old.hidden_reason, old.hidden_by)", "la base: lo que oculta To'Latino no lo cambia el mercado");
  pide(ar, pa, "(old.removed_at is not null and new.removed_at is null)", "la base: un puesto quitado no vuelve");
  pide(DM, so, /new\.status in \([^)]*'merged'\)[^;]*then update mercado_puestos set vendedor_id = null, vendedor_at = null, pagina_id = null/, "lo que quedara en la cuenta fusionada vuelve al mercado");
  // (3) Lo que se decide con la cuenta que queda.
  pide(F, fu, /"mercado_puestos\.vendedor_id": \{\s*columnas: \{ business_id: \{ pasa: [\s\S]*?encima: \{ puesto_apartados: \{ pasa: /, "CON_LA_OTRA dice qué pasa con el puesto en su propio mercado y con lo que ya había apartado en él");
  // (4) La prueba.
  const e = readFileSync(E, "utf8");
  for (const k of ["lo que el mercado ya le había quitado no vuelve", "si el mercado lo quita mientras se unen, gana el mercado", "nada del equipo ni del panel", "sigue oculto", "cortada a la mitad, el puesto sigue donde estaba", "en cadena llega a la última", "fuera de la fusión un puesto no cambia de persona"])
    if (!e.includes(k)) falla(G, E, 0, `la prueba no comprueba «${k}»`);
}
