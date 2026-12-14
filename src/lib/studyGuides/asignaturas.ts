// De qué asignatura del catálogo cuelga cada guía de estudio. Va en un módulo aparte, sin imports, porque
// también lo leen next.config.ts (las URL viejas de las guías, /library/reumatologia/guia, se redirigen
// allí) y la página de la guía (qué guías se generan en la build). lib/studyGuides/index.ts lo reexporta.

/** Clave de la guía → id de la asignatura del catálogo en la que se enseña. */
export const ASIGNATURA_DE_GUIA: Readonly<Record<string, number>> = {
  neurologia: 1478, // Neurología y Neurocirugía
  'cirugia-general': 3, // Digestivo y Cirugía General
  reumatologia: 3080, // Reumatología
  inmunologia: 4344, // Inmunología
  oftalmologia: 4343, // Oftalmología
  urologia: 764, // Urología
  dermatologia: 1425, // Dermatología
  traumatologia: 4, // Traumatología y Cirugía Ortopédica
  pediatria: 5, // Pediatría
  endocrinologia: 6, // Endocrinología
  neumologia: 207, // Neumología y Cirugía Torácica
  infecciosas: 338, // Infecciosas y Microbiología
  cardiologia: 2, // Cardiología y Cirugía Cardiovascular
}
