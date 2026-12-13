// Otros nombres con los que aparece una asignatura o un tema en los apuntes, para sugerir la carpeta. Puro.
//
// Hacen falta donde el catálogo no se llama como los manuales: «Mosaico» es «Miscelánea y Ciencias Básicas» en los
// de AMIR, y sus temas son bloques enteros (Anestesiología), mientras que cada PDF es un capítulo suyo («Hipertermia
// maligna»), que no se parece en nada al nombre del tema (04/12/2026: seis PDF de Anestesia, seis en «Sin clasificar»).
//
// Por sigla de la asignatura (única y fija) y, en los temas, por el principio de su nombre. Un alias de más manda
// cosas a donde no es: solo nombres que en un temario MIR no son de otro sitio.

/** Sigla → otros nombres de la asignatura entera. */
export const ALIAS_ASIGNATURA: Record<string, string[]> = {
  MO: ['Miscelánea y Ciencias Básicas', 'Miscelánea', 'Ciencias Básicas'],
  ES: ['Estadística', 'Bioestadística', 'Epidemiología'],
  ED: ['Endocrinología y Nutrición', 'Endocrinología, metabolismo y nutrición'],
  NR: ['Neurología', 'Neurocirugía'],
  TR: ['Traumatología', 'Ortopedia', 'Traumatología y Ortopedia'],
  DG: ['Digestivo', 'Aparato digestivo', 'Cirugía General', 'Cirugía General y del Aparato Digestivo'],
  CD: ['Cardiología', 'Cirugía Cardiovascular'],
  NM: ['Neumología', 'Cirugía Torácica'],
  // «Enfermedades infecciosas» no: es un tema de Dermatología.
  IF: ['Infecciosas', 'Microbiología'],
  GO: ['Ginecología', 'Obstetricia'],
  OR: ['ORL'],
}

/** Sigla → [principio del nombre del tema (sin tildes), capítulos que son suyos]. */
export const ALIAS_TEMA: Record<string, [string, string[]][]> = {
  MO: [
    [
      'anestesiologia',
      [
        'Anestesia', 'Fundamentos de anestesiología', 'Valoración preoperatoria', 'Valoración preanestésica', 'Anestesia general', 'Anestesia locorregional',
        'Anestesia en paciente especial', 'Fármacos anestésicos', 'Relajantes musculares', 'Bloqueantes neuromusculares', 'Hipertermia maligna', 'Manejo de la vía aérea',
        'Dolor postoperatorio', 'Cuidados intensivos', 'Cuidados críticos', 'Medicina intensiva', 'Ventilación mecánica', 'Soporte vital', 'Reanimación cardiopulmonar',
        'Patologías y accidentes por exposición ambiental', 'Golpe de calor', 'Hipotermia', 'Electrocución', 'Ahogamiento', 'Mal de altura',
      ],
    ],
    ['farmacologia', ['Farmacocinética', 'Farmacodinamia', 'Interacciones farmacológicas', 'Reacciones adversas a medicamentos', 'Toxicología', 'Intoxicaciones y antídotos']],
    ['genetica', ['Herencia mendeliana', 'Patrones de herencia', 'Citogenética', 'Consejo genético', 'Genética molecular', 'Genética del cáncer']],
    ['geriatria', ['Valoración geriátrica integral', 'Síndromes geriátricos', 'Fragilidad', 'Caídas en el anciano', 'Úlceras por presión', 'Envejecimiento', 'Polifarmacia']],
    ['medicina legal', ['Bioética', 'Consentimiento informado', 'Secreto profesional', 'Certificado de defunción', 'Derecho sanitario', 'Tanatología', 'Responsabilidad profesional']],
    ['medicina preventiva', ['Salud pública', 'Vacunas', 'Vacunación', 'Programas de cribado', 'Promoción de la salud', 'Higiene hospitalaria']],
    ['paciente terminal', ['Cuidados paliativos', 'Control de síntomas en paliativos', 'Sedación paliativa', 'Enfermo terminal']],
    ['planificacion', ['Gestión sanitaria', 'Economía de la salud', 'Calidad asistencial', 'Demografía', 'Sistema Nacional de Salud', 'Indicadores de salud']],
  ],
}
