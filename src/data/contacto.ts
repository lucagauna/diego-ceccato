/** Single source of truth for how people reach Diego. Every page and profile must match these values. */

/** The business name, the same one the Google Business Profile shows. */
export const NOMBRE = "Diego Ceccato Pintor";

/** Diego himself: the person, and the name the logo carries. */
export const NOMBRE_DIEGO = "Diego Ceccato";

export const TELEFONO = {
  /** How the number is written on screen. */
  visible: "11 3488 3317",
  /** International format without "+", as wa.me and tel: links expect it. */
  e164: "5491134883317",
} as const;

/** The hours, split for places that show them as a short headline and a note. */
export const HORAS = "de 8 a 17";
export const DIAS = "lunes a viernes";
export const HORARIO = `${DIAS[0].toUpperCase()}${DIAS.slice(1)} ${HORAS}`;

/** Diego's Instagram profile, where he posts his jobs. */
export const INSTAGRAM = "https://www.instagram.com/diegoceccato.pintura/";

/**
 * Diego's Google Business Profile ("Compartir" on the profile gives the link). Listed in the
 * structured data so search engines tie the site to the profile; left out while unknown.
 */
// The share link (share.google/Kv63L5tbgQvT7dkd7) resolves to this Knowledge Graph id, which does not change.
export const PERFIL_GOOGLE: string | null = "https://www.google.com/search?kgmid=/g/11p2k73zg0";

/** Where a client leaves a Google review: the "Pedir reseñas" link of the profile, which opens the review box. */
export const RESENA_GOOGLE = "https://g.page/r/CX6xzdzMziRMEAI/review";

/** Diego's public profiles, for the structured data's sameAs. */
export const PERFILES = [INSTAGRAM, ...(PERFIL_GOOGLE ? [PERFIL_GOOGLE] : [])];

export const ZONAS = [
  "Vicente López",
  "San Isidro",
  "San Fernando",
  "Tigre",
  "Nordelta",
  "Benavídez",
  "Malvinas Argentinas",
] as const;

/** What to send Diego for a painting quote: the same data Google's AI overviews ask for. */
export const DATOS_PRESUPUESTO = [
  "Una foto de lo que hay que pintar.",
  "Si es interior o exterior.",
  "Cuántos ambientes son, o los metros aproximados.",
  "Si hay grietas, humedad o pintura que se descascara.",
] as const;

/** The service areas as a sentence: "A, B y C" or "A, B o C". */
export function listarZonas(conector: "y" | "o" = "y"): string {
  return ZONAS.join(", ").replace(/, ([^,]*)$/, ` ${conector} $1`);
}

/**
 * Pre-filled WhatsApp message per origin.
 * Each one is different on purpose: it tells Diego where the chat came from.
 */
export const MENSAJES = {
  inicio: "Hola Diego, te escribo desde tu página",
  pintura: "Hola Diego, quiero pedirte un presupuesto de pintura",
  arreglos: "Hola Diego, quiero pedirte un presupuesto para un arreglo en casa",
  trabajos: "Hola Diego, vi tus trabajos y quiero pedirte un presupuesto",
  google: "Hola Diego, te encontré en Google",
} as const;

export type Origen = keyof typeof MENSAJES;

/** What the page knows about the visitor's interest: the place it is about, or the job they looked at. */
export type Detalle = { lugar: string } | { trabajo: string };

/** The pre-filled message, naming the place or the job when the page knows it, so Diego does not have to ask. */
export function mensajeWhatsApp(origen: Origen, detalle?: Detalle): string {
  if (detalle && "trabajo" in detalle) return `Hola Diego, vi tu trabajo "${detalle.trabajo}" y quiero pedirte un presupuesto`;
  if (detalle) return `${MENSAJES[origen]} en ${detalle.lugar}`;
  return MENSAJES[origen];
}

/** The plain quote request the home's builder uses when only a place is picked. */
export const PEDIDO = "Hola Diego, quiero pedirte un presupuesto";

/** The message the home's builder starts from when a trade is picked: painting keeps the painting page's words. */
export function mensajePedido(oficio: string): string {
  return oficio === "Pintura" ? MENSAJES.pintura : `${PEDIDO} de ${oficio.toLowerCase()}`;
}

export function linkWhatsApp(origen: Origen, detalle?: Detalle): string {
  return `https://wa.me/${TELEFONO.e164}?text=${encodeURIComponent(mensajeWhatsApp(origen, detalle))}`;
}

export function linkTelefono(): string {
  return `tel:+${TELEFONO.e164}`;
}
