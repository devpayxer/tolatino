/* 30 dic (MF) · Las 17 categorías como las dice y las ordena el dibujo aprobado: nombre corto y una línea de tres cosas. Solo cambia lo que sigue «de fábrica»: si el equipo escribió
   otro nombre o otra línea en el Super Admin, sale el suyo (la línea del equipo, tal cual). Solo lo usa la app nueva (cliente.limpio). */
type L = "es" | "en";
type Fila = { corto: Record<L, [fabrica: string, nuevo: string]>; linea: Record<L, [fabrica: string, nuevo: string]> };
const F = (es: [string, string], en: [string, string], les: [string, string], len: [string, string]): Fila => ({ corto: { es, en }, linea: { es: les, en: len } });
const MISMO = (x: string): [string, string] => [x, x];
const NUEVAS: Record<string, Fila> = {
  "NEG-FOOD": F(MISMO("Comida"), MISMO("Food"), ["Dominicana · Panadería · Catering", "Dominicana, tacos, panadería"], ["Dominican · Bakery · Catering", "Dominican, tacos, bakery"]),
  "NEG-BELL": F(MISMO("Belleza"), MISMO("Beauty"), ["Barbería · Salón de belleza · Uñas, manicura y pedicura", "Barbería, salón, uñas"], ["Barbershop · Beauty salon · Nails, mani & pedi", "Barbershop, salon, nails"]),
  "NEG-HOGAR": F(MISMO("Hogar"), MISMO("Home"), ["Plomería · Electricista · Pintura interior", "Plomero, electricista, limpieza"], ["Plumbing · Electrician · Interior painting", "Plumber, electrician, cleaning"]),
  "NEG-AUTO": F(["Auto", "Taller"], ["Auto", "Auto repair"], ["Mecánico general · Llantas y rines · Hojalatería y choques", "Frenos, aceite, gomas"], ["General mechanic · Tires & rims · Body & collision", "Brakes, oil, tires"]),
  "NEG-SALUD": F(MISMO("Doctores"), MISMO("Doctors"), ["Medicina general · Dentista · Pediatría", "Clínica, dentista, farmacia"], ["Primary care · Dentist · Pediatrics", "Clinic, dentist, pharmacy"]),
  "NEG-MERC": F(MISMO("Mercados"), MISMO("Markets"), ["Bodega de la esquina · Carnicería · Productos dominicanos", "Súper, carnicería, bodega"], ["Corner bodega · Butcher · Dominican products", "Supermarket, butcher, bodega"]),
  "NEG-FIESTA": F(MISMO("Fiestas"), MISMO("Parties"), ["Salón de fiestas · Renta de mesas y sillas · Decoración con globos", "Salón, DJ, decoración"], ["Party hall · Table & chair rental · Balloon decor", "Party hall, DJ, decor"]),
  "NEG-NOCHE": F(["Noche", "Vida nocturna"], MISMO("Nightlife"), ["Club de salsa y bachata · Bar · Karaoke", "Discoteca, bar, karaoke"], ["Salsa & bachata club · Bar · Karaoke", "Club, bar, karaoke"]),
  "NEG-TIENDA": F(MISMO("Tiendas"), MISMO("Shops"), ["Ropa de mujer · Zapatería · Sastrería y arreglos", "Ropa, celulares, muebles"], ["Women's clothing · Shoe store · Tailoring", "Clothing, phones, furniture"]),
  "NEG-TRANS": F(MISMO("Transporte"), MISMO("Transport"), ["Traslado al aeropuerto · Viajes entre estados · Mensajería el mismo día", "Viajes, envíos, mudanza"], ["Airport transfer · Interstate trips · Same-day courier", "Rides, shipping, moving"]),
  "NEG-PRO": F(MISMO("Profesionales"), MISMO("Professionals"), ["Abogado de inmigración · Notario público · Traducción e interpretación", "Abogado, impuestos, notario"], ["Immigration lawyer · Notary public · Translation", "Lawyer, taxes, notary"]),
  "NEG-EDU": F(["Educación", "Cursos"], ["Education", "Classes"], ["Clases de inglés · Preparación para ciudadanía · GED", "Inglés, ciudadanía, CDL"], ["English classes · Citizenship prep · GED", "English, citizenship, CDL"]),
  "NEG-NINOS": F(MISMO("Niños"), MISMO("Kids"), ["Guardería · Cuidado después de la escuela · Campamento de verano", "Guardería, tareas, deportes"], ["Daycare · After-school care · Summer camp", "Daycare, homework, sports"]),
  "NEG-DEPORTE": F(MISMO("Deporte"), MISMO("Sports"), ["Gimnasio · Zumba y baile fitness · Liga de fútbol", "Gimnasio, zumba, ligas"], ["Gym · Zumba & dance fitness · Soccer league", "Gym, zumba, leagues"]),
  "NEG-FE": F(MISMO("Iglesias"), MISMO("Churches"), ["Misa en español · Iglesia evangélica · Iglesia pentecostal", "Misa, iglesia, despensa"], ["Mass in Spanish · Evangelical · Pentecostal", "Mass, church, food pantry"]),
  "NEG-INMUEBLE": F(["Bienes raíces", "Casas"], ["Real estate", "Homes"], ["Apartamentos en renta · Casas en venta · Agente bilingüe", "Renta, venta, cuartos"], ["Apartments for rent · Homes for sale · Bilingual agent", "Rent, buy, rooms"]),
  "NEG-DEALER": F(["Venta de autos", "Autos en venta"], ["Car dealers", "Cars for sale"], ["Lote de autos usados · Financiamiento con ITIN · Sin crédito", "Usados, con ITIN, camionetas"], ["Used car lot · ITIN financing · No credit", "Used, ITIN, trucks"]),
};
const ORDEN = Object.keys(NUEVAS);
/* Lo «de fábrica» pasa a como lo dice el dibujo; lo que alguien editó se respeta. */
export const deFabrica = (valor: string, fabrica: string, nuevo: string): string => (valor === fabrica ? nuevo : valor);
export const nombreNuevo = (id: string, corto: string, lang: L): string => { const x = NUEVAS[id]?.corto[lang]; return x ? deFabrica(corto, ...x) : corto; };
export const lineaNueva = (id: string, linea: string, lang: L): string => { const x = NUEVAS[id]?.linea[lang]; return x ? deFabrica(linea, ...x) : linea; };
export const enOrdenDelDibujo = <X extends { id: string }>(C: readonly X[]): X[] => { const p = (x: X) => { const i = ORDEN.indexOf(x.id); return i < 0 ? ORDEN.length : i; }; return [...C].sort((a, b) => p(a) - p(b)); };
