/**
 * schema.org structured data. Only facts Diego confirmed go here.
 * The home address is never published: the business is service-area only.
 */
import { NOMBRE, NOMBRE_DIEGO, PERFILES, TELEFONO } from "./contacto";
import { PARTIDOS_POR_ZONA } from "./lugares";
import { urlAbsoluta } from "./sitio";
import type { Foto, Trabajo } from "./trabajos";

const SITIO = urlAbsoluta("/").replace(/\/$/, "");

// The partidos of Zona Norte, where Diego works: the same list the place pages use.
const areaServed = PARTIDOS_POR_ZONA["Zona Norte"].map((nombre) => ({
  "@type": "AdministrativeArea",
  name: nombre,
  containedInPlace: { "@type": "AdministrativeArea", name: "Buenos Aires, Argentina" },
}));

/** The home-services business, used by /pintura/ and /arreglos-del-hogar/. */
export function negocioHogar() {
  return {
    "@context": "https://schema.org",
    "@type": "HousePainter",
    "@id": `${SITIO}/#hogar`,
    name: NOMBRE,
    url: `${SITIO}/pintura/`,
    telephone: `+${TELEFONO.e164}`,
    sameAs: PERFILES,
    description:
      "Pintura de interiores, exteriores y frentes, hierro y madera, y arreglos para la casa en Tigre y Zona Norte. 30 años de oficio.",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Tigre",
      addressRegion: "Buenos Aires",
      addressCountry: "AR",
    },
    areaServed,
    openingHoursSpecification: {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      opens: "08:00",
      closes: "17:00",
    },
    founder: { "@id": `${SITIO}/#diego` },
  };
}

/** The site itself, home only: gives search engines the name to show for the site. */
export function sitioWeb() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITIO}/#sitio`,
    name: NOMBRE,
    url: `${SITIO}/`,
    inLanguage: "es-AR",
    publisher: { "@id": `${SITIO}/#hogar` },
  };
}

/** The trail from the home down to a page, for search results: each step a name and a site path. */
export function migas(pasos: { nombre: string; ruta: `/${string}` }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ nombre: "Inicio", ruta: "/" as const }, ...pasos].map((paso, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: paso.nombre,
      item: `${SITIO}${paso.ruta}`,
    })),
  };
}

/** Diego as a person, used by the home page. */
export function personaDiego() {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": `${SITIO}/#diego`,
    name: NOMBRE_DIEGO,
    url: `${SITIO}/`,
    telephone: `+${TELEFONO.e164}`,
    sameAs: PERFILES,
    jobTitle: "Pintor",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Tigre",
      addressRegion: "Buenos Aires",
      addressCountry: "AR",
    },
  };
}

/** The list of jobs as a collection: each job by position, title and URL, in the order the page shows them. */
export function listaTrabajos(trabajos: Trabajo<Foto>[]) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Trabajos terminados en Tigre y Zona Norte",
    url: urlAbsoluta("/trabajos/"),
    inLanguage: "es-AR",
    isPartOf: { "@id": `${SITIO}/#sitio` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: trabajos.length,
      itemListElement: trabajos.map((trabajo, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: urlAbsoluta(`/trabajos/${trabajo.slug}/`),
        name: trabajo.titulo,
      })),
    },
  };
}

/**
 * One published job as an Article: what was done, when, where, its photos, and who did it.
 * Links to Diego and his business by @id, so search engines tie every job to them.
 */
export function trabajoPublicado(trabajo: Trabajo<Foto>) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: trabajo.titulo,
    description: trabajo.texto,
    datePublished: trabajo.fecha,
    mainEntityOfPage: urlAbsoluta(`/trabajos/${trabajo.slug}/`),
    image: trabajo.fotos.map((foto) => urlAbsoluta(`/img/publicados/${foto.archivo}`)),
    author: { "@id": `${SITIO}/#diego` },
    publisher: { "@id": `${SITIO}/#hogar` },
    contentLocation: {
      "@type": "Place",
      name: trabajo.barrio,
      address: {
        "@type": "PostalAddress",
        ...(trabajo.localidad ? { addressLocality: trabajo.localidad } : {}),
        ...(trabajo.partido ? { addressRegion: trabajo.partido } : {}),
        addressCountry: "AR",
      },
    },
  };
}
