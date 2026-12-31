// 23 dic (IV · POR-7 y POR-6) · Guardián cobrosParaTodos. La clase: un negocio que no era de Comida ni organizaba eventos no tenía por dónde conectar su cuenta de cobro, y el
// panel decía que el cliente veía un depósito que nadie iba a cobrar. Al revés: pruebas/alreves/alrevesCobrosParaTodos.cjs.
// Afirma, evaluando la lista de verdad (lib/cobros-modulos.ts):
// (1) Todo archivo del servidor que retiene o cobra una tarjeta está en MOTORES (aquí): con el módulo y la categoría de la lista que lo cubren, o como cobro de la plataforma.
// (2) La puerta de Cobros (page.tsx, los menús y «Lo que falta») sale de esa lista, nunca de una categoría suelta.
// (3) Todo lector del cliente que lee un depósito puesto por el dueño lo pasa por la cuenta (depositoVisible) y el motor mira la cuenta antes de pedirlo.
// (4) Todo editor de un depósito del panel pinta «esperando tu cuenta de cobro» (esperaCobro).
// (5) Si la cuenta se activa a mitad de una reserva, el motor lo dice y refresca (AHORA_PIDE); el filtro «pide depósito» mira la cuenta.
// (6) La función del filtro corre con los permisos de su dueño (sin eso la app no ve la cuenta), y Niños recibe por la app solo con quien puede (licencia vigente).
export const NOMBRE = "cobrosParaTodos";
const W = "apps/web/", LISTA = W + "lib/cobros-modulos.ts", PAG = W + "app/panel/[id]/[[...r]]/page.tsx", PAN = W + "app/panel/Panel.tsx", ESP = W + "app/panel/cobro-espera.ts", CP = W + "lib/cobro-panel.ts";
const P = "plataforma";
const MOTORES = {
  "cobros.ts": [["pedidos", "NEG-FOOD"]], "fogon.ts": [["pedidos", "NEG-FOOD"]], "mercado.ts": [["pedidos", "NEG-MERC"]], "apartados.ts": [["shop", "NEG-TIENDA"]], "layaway.ts": [["shop", "NEG-TIENDA"]],
  "citas.ts": [["citas", "NEG-BELL"]], "visitas.ts": [["citas", "NEG-AUTO"], ["citas", "NEG-HOGAR"]], "estimados.ts": [["citas", "NEG-AUTO"], ["citas", "NEG-HOGAR"]],
  "cobro-fuera.ts": [["svc", "NEG-HOGAR"]], // los planes (planes.ts) cobran por aquí
  "rentas.ts": [["renta", "NEG-FIESTA"], ["renta", "NEG-TRANS"]], "fiestas-reservas.ts": [["citas", "NEG-FIESTA"]], "noche-reservas.ts": [["rsv", "NEG-NOCHE"]],
  "inscripciones.ts": [["svc", "NEG-EDU"], ["svc", "NEG-NINOS"], ["svc", "NEG-DEPORTE"]], "viajes.ts": [["citas", "NEG-TRANS"]], "envios.ts": [["citas", "NEG-TRANS"]],
  "evento-privado.ts": [["rsv", "NEG-FOOD"]], "catering.ts": [["pedidos", "NEG-FOOD"]], "boletos.ts": [["eventos", "NEG-FOOD"], ["eventos", "NEG-FE"]],
  "propina-despues.ts": [["pedidos", "NEG-FOOD"]], // C-7a · la propina de un pedido ya hecho
  "otra-tarjeta.ts": [["pedidos", "NEG-MERC"], ["shop", "NEG-TIENDA"]], // el mismo cobro, en otra tarjeta
  "renovar-retencion.ts": P, "suscripcion.ts": P, "patrocinio.ts": P, "repartidor-dinero.ts": P, // renueva lo que otro motor retuvo · Pro · patrocinio · repartidores
};
const LECTORES = ["fiestas-publico.ts", "noche-publico.ts", "inscripciones-publico.ts", "oficios-publico.ts", "rentas.ts"];
const EDITORES = ["Servicios.tsx", "Oficios.tsx", "Fiestas.tsx", "Deporte.tsx", "RentaArticulo.tsx", "Edu.tsx"];
// Leen un depósito y no son un lector del cliente ni un motor (cada uno con su motivo). Uno nuevo se decide aquí.
const OTROS = { "inmuebles.ts": "renta de vivienda: informa, no se cobra en la app", "inmuebles-publico.ts": "lo mismo", "visitas-inm.ts": "lo mismo", "servicios.ts": "panel", "admin-tx.ts": "Super Admin", "admin-buscar.ts": "Super Admin", "formas-lugar-admin.ts": "Super Admin: cuántas dejaría abiertas cerrar una forma", "admin-negocio-oper.ts": "Super Admin", "fiestas-dia.ts": "lo ya pedido: el depósito de esa fiesta", "deporte.ts": "panel",
  "catering-lee.ts": "lo ya pedido", "catering-equipo.ts": "Super Admin", "catering-panel.ts": "panel: su porcentaje y lo que propone; no se enciende sin la cuenta activa",
  "citas-salud.ts": "0 siempre", "citas-pro.ts": "0 siempre", "edu.ts": "panel", "solicitudes.ts": "lo ya pedido", "citas-flujo.ts": "lo ya pedido", "cita-deposito.ts": "lo ya pedido: el aviso de lo que pasó con su depósito", "visita-garantia.ts": "0 siempre: la visita sin cargo", "admin-negocios.ts": "Super Admin", "noche-vigilar.ts": "lo ya pedido", "fiestas.ts": "panel",
  "citas-panel.ts": "lo ya pedido", "cita-cuenta-db.ts": "lo ya pedido: la cuenta de esa cita", "urgencia-otra.ts": "lo ya pedido", "sillas.ts": "la cuenta de la persona", "admin-colas.ts": "Super Admin", "oficios.ts": "panel", "planes.ts": "mira la cuenta" };

export function cobrosParaTodos({ readFileSync, readdirSync, existsSync, falla, sinComent }) {
  const no = (f, t) => falla(NOMBRE, f, 0, t);
  for (const f of [LISTA, PAG, PAN, ESP, CP]) if (!existsSync(f)) return no(f, "falta el archivo");
  const src = readFileSync(LISTA, "utf8"), i = src.indexOf("= [", src.indexOf("MODULOS_QUE_COBRAN")), L = new Function(`return ${src.slice(i + 2, src.indexOf("\n];", i) + 2)}`)();
  if (!Array.isArray(L) || L.length < 10) no(LISTA, "la lista no se está leyendo entera");
  const cubre = (mod, cat) => L.some((m) => m.mod === mod && (m.cats === null || m.cats.includes(cat)));
  for (const m of L) if (m.que?.length !== 2 || !m.que[0] || !m.que[1] || m.regla === undefined) no(LISTA, `${m.mod}: falta qué cobra (ES/EN) o su comisión (regla)`);

  // (1)
  const lib = readdirSync(W + "lib").filter((f) => /\.ts$/.test(f)), cobra = (t) => /pasarela\s*\.(retener|cobrar|cobrarFuera|retenerPlataforma)\(/.test(t);
  let motores = 0;
  for (const f of lib) {
    const t = sinComent(W + "lib/" + f);
    if (cobra(t)) {
      motores++;
      const M = MOTORES[f];
      if (!M) no(W + "lib/" + f, `cobra o retiene una tarjeta y no está en la lista: agrégalo a lib/cobros-modulos.ts y a este guardián, o su negocio no podrá conectar su cuenta`);
      else if (M !== P) for (const [mod, cat] of M) if (!cubre(mod, cat)) no(LISTA, `${f} cobra con «${mod}» en ${cat} y la lista no lo tiene: ese negocio no vería Cobros con tarjeta`);
    }
    if (/\bdeposit_cents\b/.test(t) && !MOTORES[f] && !LECTORES.includes(f) && !OTROS[f]) no(W + "lib/" + f, "lee un depósito y no está clasificado: si lo ve el cliente, pásalo por depositoVisible");
  }
  if (motores < 15) no(LISTA, `solo se vieron ${motores} motores que cobran: la búsqueda no está mirando bien`);

  // (2)
  const pag = sinComent(PAG), pan = sinComent(PAN), esp = sinComent(ESP), cp = sinComent(CP);
  if (!/if \(ruta\.sec === "pay" && !ruta\.sub && !d\.cobro\.aplica && !d\.cobro\.tiene\) ruta\.sub = "plan";/.test(pag)) no(PAG, "Cobros abre según la lista (d.cobro.aplica) o la cuenta que ya tiene, no según la categoría");
  if (/NEG-[A-Z]+[^\n]*ruta\.sub = "plan"/.test(pag)) no(PAG, "una categoría suelta decide quién ve Cobros");
  if (!/loQueCobra\(cat, mods\)/.test(cp)) no(CP, "lo que el panel sabe del cobro sale de loQueCobra");
  if (!/faltaCuenta\(c\)/.test(pan)) no(PAN, "«Lo que falta» ya no pide conectar la cuenta de cobro");
  if (!/loQueCobra\(b\.cat, b\.mods \?\? \[\]\)/.test(sinComent(W + "lib/onb/alta-sigue.ts"))) no(W + "lib/onb/alta-sigue.ts", "el alta ya no lleva a conectar la cuenta de cobro");
  for (const f of ["acciones.ts", "page.tsx"]) if (!/sigueDe\(/.test(sinComent(W + "app/(app)/publica/" + f))) no(W + "app/(app)/publica/" + f, "«Lo que sigue» sale de sigueDe, la misma lista al publicar y al volver");

  // (3)
  for (const f of LECTORES) if (!/depositoVisible\(/.test(sinComent(W + "lib/" + f))) no(W + "lib/" + f, "anuncia un depósito sin mirar la cuenta de cobro (depositoVisible)");
  if (!/cobra/.test(sinComent(W + "lib/cuenta-activa.ts")) || !/pasarela\.cuentaUsable\(/.test(sinComent(W + "lib/cuenta-activa.ts"))) no(W + "lib/cuenta-activa.ts", "la cuenta activa es la que el motor puede cobrar: habilitada y usable aquí");
  // (4)
  for (const f of EDITORES) if (!/esperaCobro\(/.test(sinComent(W + "app/panel/" + f).replace(/^import[^\n]*$/gm, ""))) no(W + "app/panel/" + f, "deja poner un depósito sin decir que espera la cuenta de cobro (esperaCobro)");
  for (const f of readdirSync(W + "app/panel").filter((x) => /\.tsx$/.test(x) && !EDITORES.includes(x) && !["EventosPanel.tsx", "Inmuebles.tsx", "EventoPrivado.tsx"].includes(x))) // boletos y evento privado no se encienden sin cuenta y lo dicen con su botón; vivienda no se cobra
    if (/type: "(?:step|chips)"[^\n]*(?:DEPÓSITO|Depósito|Matrícula)/.test(sinComent(W + "app/panel/" + f))) no(W + "app/panel/" + f, "un editor de depósito nuevo: ponle esperaCobro y agrégalo aquí");
  if (!/if \(!c\.d\.cobro\.activa\) out\.push\(/.test(sinComent(W + "app/panel/EventoPrivado.tsx"))) no(W + "app/panel/EventoPrivado.tsx", "evento privado ya no dice que falta la cuenta de cobro");
  // (6)
  const def = readdirSync("packages/db/migrations").sort().filter((f) => /create or replace function filtros_derivados\(b businesses\)/.test(readFileSync("packages/db/migrations/" + f, "utf8"))).pop(), sqlF = def ? readFileSync("packages/db/migrations/" + def, "utf8") : "";
  const cab = sqlF.match(/create or replace function filtros_derivados\(b businesses\)[^$]*\$\$/)?.[0] ?? "";
  if (!/security definer set search_path = public, pg_temp/.test(cab) && !/alter function filtros_derivados\(businesses\) security definer set search_path/.test(sqlF)) no("packages/db/migrations/" + (def ?? ""), "la última filtros_derivados perdió «security definer»: la app no ve la cuenta y quita «pide depósito»");
  const ins = sinComent(W + "lib/inscripciones.ts");
  // La inscripción pregunta si ese lugar de Niños recibe (noRecibeNinos, de lib/ninos.ts, y x.llama) antes de apartar nada.
  const cuerpo = ins.slice(ins.indexOf("export async function inscribirme("), ins.indexOf("pasarela.retener("));
  if (!/if \(x\.llama\) \{ await c\.query\("rollback"\)/.test(cuerpo) || !/noRecibeNinos\(/.test(cuerpo)) no(W + "lib/inscripciones.ts", "el servidor inscribe sin mirar si ese lugar de Niños puede recibir por la app");
  // (5)
  for (const f of ["citas.ts", "fiestas-reservas.ts", "noche-reservas.ts", "inscripciones.ts", "viajes.ts"]) if (!/no\(\.\.\.AHORA_PIDE, \{ tarjeta: true, precio: true \}\)/.test(sinComent(W + "lib/" + f))) no(W + "lib/" + f, "si la cuenta se activa a mitad de la reserva, la pantalla se queda sin dónde poner la tarjeta (AHORA_PIDE)");
  const D = "packages/db/migrations/", ult = readdirSync(D).filter((f) => f.endsWith(".sql")).sort().reverse().find((f) => /create or replace function filtros_derivados\(/.test(readFileSync(D + f, "utf8")));
  const pone = ((ult && readFileSync(D + ult, "utf8")) || "").split("\n").filter((l) => /pone := pone \|\| 'deposit'/.test(l));
  if (pone.length < 3 || pone.some((l) => !/if cobra and /.test(l))) no(D + ult, "el filtro «pide depósito» sale de un negocio que no puede cobrarlo");
}
