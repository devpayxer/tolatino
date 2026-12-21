/* Parte común (cliente y servidor) del catálogo por subcategoría: cómo se llama cada dato propio que pide una subcategoría al negocio (biz_fields),
   de qué tipo es y dónde vive, y cómo se llama cada cosa que se le pide al cliente. Sin «server-only»: el Super Admin y el Panel muestran estas
   mismas etiquetas, y el servidor valida con las mismas listas. */
export type Bi2 = { es: string; en: string };

/* Categorías con experiencia por subcategoría habilitada (perfil y servicios sugeridos). Una sola lista: el servidor la usa para aceptar o no un perfil
   o una plantilla nueva. Hoy solo Servicios de Auto. */
export const CATEGORIAS_CON_EXPERIENCIA: readonly string[] = ["NEG-AUTO"];

/* Formas de cobrar (svc_kind) en claro: el Super Admin las muestra y la auditoría las guarda así («Precio fijo», no «fijo»). */
export const KIND_ETIQ: Record<string, Bi2> = {
  fijo: { es: "Precio fijo", en: "Fixed price" }, desde: { es: "Desde", en: "Starting at" }, cotiza: { es: "Cotización", en: "Quote" }, diag: { es: "Diagnóstico", en: "Diagnosis" },
  lav: { es: "Lavado", en: "Wash" }, goma: { es: "Por llanta", en: "Per tire" }, insp: { es: "Inspección", en: "Inspection" }, grua: { es: "Grúa", en: "Tow" }, visita: { es: "Visita", en: "Visit" },
  hora: { es: "Por hora", en: "Hourly" }, area: { es: "Por área", en: "By area" }, pres: { es: "Presupuesto", en: "Estimate" }, emer: { es: "Emergencia", en: "Emergency" }, plan: { es: "Plan", en: "Plan" },
};
export const kindEtiqueta = (k: string, en = false) => { const x = KIND_ETIQ[k]; return x ? (en ? x.en : x.es) : k; };

/* Dónde se hace un servicio sugerido (attrs.w), en claro. */
export const DONDE_ETIQ: Record<string, Bi2> = {
  "": { es: "Sin indicar", en: "Not set" }, espera: { es: "Se espera ahí", en: "Wait on site" }, deja: { es: "Se deja el vehículo", en: "Drop off" }, ambos: { es: "Las dos", en: "Either" },
  dom: { es: "A domicilio", en: "On location" }, call: { es: "Por teléfono", en: "By phone" },
};

/* Las marcas son las del vehículo del cliente (Mi vehículo): una sola lista. «Otra marca» no es una marca que un taller atienda. */
export const MARCAS: [string, string][] = [["acura", "Acura"], ["alfa", "Alfa Romeo"], ["audi", "Audi"], ["bmw", "BMW"], ["buick", "Buick"], ["cadillac", "Cadillac"], ["chevy", "Chevrolet"], ["chrysler", "Chrysler"], ["dodge", "Dodge"], ["fiat", "Fiat"],
  ["ford", "Ford"], ["freightliner", "Freightliner"], ["genesis", "Genesis"], ["gmc", "GMC"], ["hino", "Hino"], ["honda", "Honda"], ["hyundai", "Hyundai"], ["infiniti", "Infiniti"], ["international", "International"], ["isuzu", "Isuzu"], ["jaguar", "Jaguar"], ["jeep", "Jeep"],
  ["kenworth", "Kenworth"], ["kia", "Kia"], ["landrover", "Land Rover"], ["lexus", "Lexus"], ["lincoln", "Lincoln"], ["mack", "Mack"], ["mazda", "Mazda"], ["mercedes", "Mercedes-Benz"], ["mini", "Mini"], ["mitsubishi", "Mitsubishi"], ["nissan", "Nissan"],
  ["peterbilt", "Peterbilt"], ["porsche", "Porsche"], ["ram", "Ram"], ["subaru", "Subaru"], ["tesla", "Tesla"], ["toyota", "Toyota"], ["vw", "Volkswagen"], ["volvo", "Volvo"], ["otra", "Otra marca"]];
export const MARCAS_TALLER = MARCAS.filter((m) => m[0] !== "otra");
/* El texto de un vehículo en una solicitud, una cita o una urgencia («2016 Honda Civic»): la marca se guarda por su clave (MARCAS) y se escribe con su
   nombre; «otra» no se escribe (el modelo ya lo dice). */
export const vehiculoTexto = (anio: number | string, marca: string, modelo: string): string =>
  [String(anio ?? ""), marca === "otra" ? "" : MARCAS.find((m) => m[0] === marca)?.[1] ?? String(marca ?? ""), String(modelo ?? "")].map((x) => x.trim()).filter(Boolean).join(" ");

/* Tipos de vehículo que atiende un negocio: lista cerrada. */
export const TIPOS_VEH: Record<string, Bi2> = { carro: { es: "Carro", en: "Car" }, suv: { es: "SUV o camioneta", en: "SUV or pickup" }, van: { es: "Van", en: "Van" }, moto: { es: "Moto", en: "Motorcycle" }, diesel: { es: "Diésel", en: "Diesel" },
  rodante: { es: "Casa rodante o tráiler", en: "RV or trailer" }, pesado: { es: "Camión pesado", en: "Heavy truck" } };
export const TIPOS_VEH_IDS = Object.keys(TIPOS_VEH);

/* Cada clave de biz_fields: «interruptor» (sí o no, se guarda en category_attrs.esp), «lista» (opciones cerradas, en esp) u «otro» (ya vive en otro lado y aquí solo se muestra o se enlaza). */
export type EspTipo = "interruptor" | "lista" | "otro";
export type EspClave = { es: string; en: string; tipo: EspTipo; donde?: Bi2; ayuda?: Bi2 };
export const ESP: Record<string, EspClave> = {
  marcas: { es: "Marcas que atiendes", en: "Makes you work on", tipo: "lista", ayuda: { es: "Las mismas marcas que el cliente elige en Mi vehículo. Sin marcas marcadas, atiendes todas.", en: "The same makes customers pick in My vehicle. With none marked, you work on all." } },
  tipos_veh: { es: "Tipos de vehículo", en: "Vehicle types", tipo: "lista", ayuda: { es: "Qué tipos de vehículo recibes.", en: "Which vehicle types you take." } },
  espera_sala: { es: "Sala de espera", en: "Waiting room", tipo: "interruptor", ayuda: { es: "El cliente puede esperar en tu local.", en: "Customers can wait at your shop." } },
  transporte_cortesia: { es: "Transporte de cortesía", en: "Courtesy ride", tipo: "interruptor", ayuda: { es: "Llevas o prestas un vehículo mientras trabajas el suyo.", en: "You give a ride or a loaner while you work on theirs." } },
  vende_piezas: { es: "Vendes piezas", en: "You sell parts", tipo: "interruptor", ayuda: { es: "Tienes piezas a la venta, aparte del servicio.", en: "You have parts for sale, apart from the service." } },
  instala: { es: "Instalas lo que vendes", en: "You install what you sell", tipo: "interruptor", ayuda: { es: "Lo que vendes lo puedes instalar tú.", en: "You can install what you sell." } },
  pago_plazos: { es: "Pago a plazos", en: "Pay in installments", tipo: "interruptor", ayuda: { es: "Ofreces pagar el trabajo en partes.", en: "You offer paying for the job in parts." } },
  zona: { es: "Zona que cubres", en: "Area you cover", tipo: "otro", donde: { es: "Se cambia aquí mismo, en Tu herramienta (hasta dónde vas).", en: "Changed right here, in Your tool (how far you go)." } },
  h24: { es: "Atiendes las 24 horas", en: "Open 24 hours", tipo: "otro", donde: { es: "Se cambia aquí mismo, en Tu herramienta (emergencias 24 h).", en: "Changed right here, in Your tool (24 h emergencies)." } },
  garantia: { es: "Garantía del trabajo", en: "Work warranty", tipo: "otro", donde: { es: "Se pone arriba, en Tu herramienta (garantía del trabajo).", en: "Set above, in Your tool (work warranty)." } },
  grua_propia: { es: "Grúa propia", en: "Own tow truck", tipo: "otro", donde: { es: "Sale de tus servicios: agrega uno que se cobre como grúa.", en: "Comes from your services: add one charged as a tow." } },
  ase: { es: "Certificación ASE", en: "ASE certification", tipo: "otro", donde: { es: "Es una etiqueta de tu negocio que revisa To’Latino; su texto lo escribe el Super Admin (Catálogo › Etiquetas de Auto).", en: "A tag on your business that To’Latino checks; its text is written by the Super Admin (Catalog › Auto tags)." } },
  inspector_pa: { es: "Inspector autorizado de PA", en: "PA authorized inspector", tipo: "otro", donde: { es: "Es una etiqueta de tu negocio que revisa To’Latino; su texto lo escribe el Super Admin (Catálogo › Etiquetas de Auto).", en: "A tag on your business that To’Latino checks; its text is written by the Super Admin (Catalog › Auto tags)." } },
  seguro_choques: { es: "Trabaja con seguros", en: "Works with insurance", tipo: "otro", donde: { es: "Es una etiqueta de tu negocio que revisa To’Latino; su texto lo escribe el Super Admin (Catálogo › Etiquetas de Auto).", en: "A tag on your business that To’Latino checks; its text is written by the Super Admin (Catalog › Auto tags)." } },
};
/* Rótulos PÚBLICOS de los interruptores de la especialidad: así le habla la tarjeta y la ficha al cliente (el panel conserva los suyos, en segunda persona). */
export const ESP_PUB: Record<string, Bi2> = {
  espera_sala: { es: "Sala de espera", en: "Waiting room" }, transporte_cortesia: { es: "Transporte de cortesía", en: "Courtesy ride" }, vende_piezas: { es: "Vende piezas", en: "Sells parts" },
  instala: { es: "Instala lo que vende", en: "Installs what it sells" }, pago_plazos: { es: "Pago a plazos", en: "Payment plans" },
};
export const espPublica = (k: string, en: boolean) => { const x = ESP_PUB[k]; return x ? (en ? x.en : x.es) : espEtiqueta(k, en); };
export const ESP_GUARDA = Object.keys(ESP).filter((k) => ESP[k]!.tipo !== "otro"); // las que se guardan en category_attrs.esp
export const espEtiqueta = (k: string, en: boolean) => { const x = ESP[k]; return x ? (en ? x.en : x.es) : k; };
export const TIPO_ETIQ: Record<EspTipo, Bi2> = { interruptor: { es: "Interruptor", en: "Switch" }, lista: { es: "Lista de opciones", en: "List of options" }, otro: { es: "Ya vive en otro lado", en: "Lives elsewhere" } };

/* Rótulo PÚBLICO corto de cada familia de experiencia (fila de iconos «Qué necesitas» de la página de categoría). El Super Admin conserva aparte sus
   rótulos largos (app/admin/CatalogoSub.tsx FAM). Las claves son las de subcategory_profiles.family (lib/catalogo-sub.ts FAMILIAS). */
export const FAMILIA_PUB: Record<"taller" | "rapido" | "domicilio" | "cotiza" | "cristales" | "estetica" | "llantas" | "urgencia" | "piezas" | "flota", Bi2> = {
  taller: { es: "Mecánica", en: "Mechanic" }, rapido: { es: "Servicio rápido", en: "Quick service" }, domicilio: { es: "A domicilio", en: "Mobile service" },
  cotiza: { es: "Carrocería y accesorios", en: "Body and accessories" }, cristales: { es: "Cristales", en: "Auto glass" }, estetica: { es: "Lavado y estética", en: "Wash and detailing" },
  llantas: { es: "Llantas", en: "Tires" }, urgencia: { es: "Grúa y auxilio", en: "Towing and roadside" }, piezas: { es: "Repuestos", en: "Parts" }, flota: { es: "Flotas y traslado", en: "Fleets and transport" },
};
export const familiaPub = (f: string, en = false) => { const x = (FAMILIA_PUB as Record<string, Bi2>)[f]; return x ? (en ? x.en : x.es) : ""; };
/* Rótulo del botón principal de cada perfil (subcategory_profiles.cta), en la tarjeta de la lista y en cada servicio de la ficha. */
export const CTA_ETIQ: Record<"reservar" | "cotizar" | "pedir" | "llamar" | "piezas", Bi2> = {
  reservar: { es: "Reservar", en: "Book" }, cotizar: { es: "Cotizar", en: "Get a quote" }, pedir: { es: "Pedir ahora", en: "Request now" }, llamar: { es: "Llamar", en: "Call" },
  piezas: { es: "Preguntar por una pieza", en: "Ask for a part" },
};
export const ctaEtiqueta = (c: string, en = false) => { const x = (CTA_ETIQ as Record<string, Bi2>)[c]; return x ? (en ? x.en : x.es) : ""; };

/* Compatibilidad por tipo de vehículo: «Tipos de vehículo» del panel (esp.tipos_veh) → los códigos de tamaño del vehículo del cliente (user_vehicles.size,
   la van cuenta como «s») que leen la ficha y el Booking en category_attrs.veh. 21 dic (mandato D, 0503) · «rodante» es la casa rodante (r) y el
   tráiler (t) del cliente: un tipo del panel puede dar más de un código. */
export const VEH_COMPAT: Record<string, readonly string[]> = { carro: ["c"], suv: ["s"], van: ["s"], moto: ["m"], diesel: ["d"], pesado: ["d"], rodante: ["r", "t"] };
/* Las etiquetas de filtro que salen de «Datos de tu especialidad» (category_attrs.esp). Una etiqueta solo se pone o se quita cuando su clave está
   EXPLÍCITA en esp (true la pone, false la quita, ausente no toca); para los tipos de vehículo, cuando esp.tipos_veh es una lista. */
export const ESP_FILTRO: Record<string, string> = { transporte_cortesia: "cortesia", vende_piezas: "tienda", pago_plazos: "financia", espera_sala: "espera" };
export const VEH_FILTRO: Record<string, string> = { moto: "veh-moto", diesel: "veh-diesel", rodante: "veh-rv", pesado: "veh-pesado" };

/* Lo que se le pide al cliente (subcategory_profiles.ask), en claro. */
export const ASK_ETIQ: Record<"veh" | "vin" | "fotos" | "ubic" | "sintomas" | "seguro" | "pq", Bi2> = {
  veh: { es: "Vehículo", en: "Vehicle" }, vin: { es: "Placa o VIN", en: "Plate or VIN" }, fotos: { es: "Fotos", en: "Photos" }, ubic: { es: "Ubicación", en: "Location" },
  sintomas: { es: "Síntomas", en: "Symptoms" }, seguro: { es: "Seguro", en: "Insurance" }, pq: { es: "Forma de cotizar", en: "Quote form" },
};
/* C-2b · Las dos formas de cotizar del perfil (ask.pq): traslado de un vehículo (dos lugares, fecha, si enciende y rueda) y flota (cuántos, tipos, cada cuánto). */
export const PQ_ETIQ: Record<"flota" | "traslado", Bi2> = { flota: { es: "Flota", en: "Fleet" }, traslado: { es: "Traslado", en: "Transport" } };

/* El botón del negocio patrocinado de la categoría con la MISMA regla que la ficha (n/[id]/Oficios.tsx accionDe): pedir y llamar llaman; piezas llama salvo que el negocio
   tenga tienda; sin citas en línea (o sin teléfono para llamar) queda el botón de siempre (null). Nunca «Pedir ahora»: ese flujo llega con otro mandato. */
export function ctaPatrocinado(cta: string, o: { cita: boolean; tienda: boolean; tel: boolean }): "reservar" | "cotizar" | "llamar" | "piezas" | null {
  if (!o.cita) return null;
  if (cta === "reservar" || cta === "cotizar") return cta;
  if (cta === "piezas" && o.tienda) return "piezas";
  return o.tel ? "llamar" : null;
}
