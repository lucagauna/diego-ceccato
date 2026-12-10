/**
 * Client reviews copied by hand from Diego's Google Business Profile (2026-12-09).
 * Only first name and last initial: the full name stays on Google.
 * Texts are verbatim; a review Google showed cut ends with "…" where Google cut it.
 * Reviews with stars but no text are left out. Update this list by hand when new ones arrive.
 */
export interface Opinion {
  autor: string;
  estrellas: 1 | 2 | 3 | 4 | 5;
  texto: string;
}

export const OPINIONES: Opinion[] = [
  {
    autor: "Mati G.",
    estrellas: 5,
    texto: "El mejor pintor con el que trabajé en mi vida. Cumplidor, comprometido, profesional, deja todo impecable.",
  },
  {
    autor: "Romina D.",
    estrellas: 5,
    texto:
      "Muy buena calidad de trabajo, en buen tiempo y precio razonable. Además vale destacar el asesoramiento tanto en el trabajo por hacer como en los materiales. Lo recomiendo!!",
  },
  {
    autor: "Ana Clara N.",
    estrellas: 5,
    texto: "Excelente trabajo, en tiempo y forma, super recomendable. Muy prolijo , y de confianza!!!",
  },
  {
    autor: "Daniela R.",
    estrellas: 5,
    texto:
      "En casa hizo un mueble para guardar herramientas, un armario y una alacena con bajo mesada entre otras cosas…",
  },
];
