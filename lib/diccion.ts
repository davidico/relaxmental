import { pd } from "./dates";

/** sonido · trabalenguas · palabra coloquial · alternativas más elegantes */
const DIAS: [string, string, string, string][] = [
  ["r", "Aurora cura la rara pera que Mario guarda para la hora de Clara.", "apúrate", "date prisa; no demores; sé diligente"],
  ["rr", "El perro de Rosa corre rápido y rompe la reja del rancho del río.", "está bien", "de acuerdo; con gusto; así sea"],
  ["l", "Lola lleva la luz lenta de la lámpara a la loma lejana.", "me molesta", "me incomoda; me inquieta; me entristece"],
  ["tr", "Tres tristes truchas trepan el tronco tras el trueno del trigal.", "mande / ¿cómo?", "¿perdón?; ¿podría repetirlo?"],
  ["pl", "Pablo plantó plátanos en la plaza y plegó el plano con placer.", "ya mismo", "de inmediato; en este instante; sin demora"],
  ["cl", "Clara clavó clavos claros en la clase y aclaró la clave del claustro.", "chévere", "excelente; admirable; extraordinario"],
  ["s", "Sara sirve sopa sabrosa a sus siete sobrinos sentados en la sala.", "qué pena", "lamento; disculpe; con respeto"],
  ["z", "Zacarías cazó cinco zorros zurdos y zarpó hacia la zona azul.", "nomás", "solamente; únicamente; basta"],
  ["r", "Aurora ora por la primera hora y mira con cariño a su prima Mariana.", "cosa", "asunto; tema; verdad"],
  ["rr", "Rafa recorre la arena rojiza arrastrando un carro roto con rabia.", "todo bien", "con bien; sin novedad; en paz"],
  ["l", "Luis lee la lista de lirios lilas que Lucía le leyó el lunes.", "un montón", "muchísimo; abundante; en gran medida"],
  ["tr", "El tranquilo trovador trazó tres trayectos con su trompeta.", "como que", "es decir; por ejemplo; a saber"],
  ["pl", "Plácido plegó la pluma plateada y la plantó en la plancha del plomero.", "o sea", "es decir; en otras palabras; dicho de otro modo"],
  ["cl", "El clérigo claro clamó en el claustro con claridad y aclamó la clemencia.", "la verdad", "en verdad; sinceramente; ciertamente"],
  ["s", "Susana sube sin susto la senda sur de la sierra, sola y serena.", "pues", "entonces; por lo tanto; así que"],
  ["z", "Cecilia cierra la cerca azul del zaguán con cerezas en el cesto.", "es que", "sucede que; ocurre que; la razón es que"],
  ["r", "Aurora pregunta por el cura que por la mañana cuida la hora del coro.", "yo creo", "considero; opino; tengo la convicción"],
  ["rr", "El ferrocarril rugió y arrancó entre los rieles del barro rojo.", "no sé", "desconozco; no tengo certeza; lo ignoro"],
  ["l", "La loba lenta lame la leche que le dejó el leal lechero.", "tipo", "clase; especie; manera"],
  ["tr", "Un trapecista tropezó con el trípode y tiró trece trozos de trigo.", "nada que ver", "no guarda relación; es distinto; no corresponde"],
  ["pl", "Pilar pliega la plata plana y la pone plácida sobre el plato.", "pasarla bien", "disfrutar; gozarse; alegrarse"],
  ["cl", "El clavo claro clausuró la clínica y clasificó las claves de Claudio.", "mucho gusto", "es un honor; encantado; me alegra conocerle"],
  ["s", "Seis sastres sabios cosen sus sábanas sobre sillas sin sonidos.", "hacer", "realizar; ejecutar; llevar a cabo"],
  ["z", "Zoila empieza a zurcir la zapatilla azul con hilo de zafiro.", "dar", "entregar; ofrecer; conceder"],
  ["r", "La mariposa curiosa gira por el aire puro sobre la ribera.", "decir", "expresar; manifestar; declarar"],
  ["rr", "Rosa y Ramón corren por la carretera, arrastran la carreta y reparten rosas.", "ver", "observar; contemplar; considerar"],
  ["l", "Elena lee en la tarde la loable ley que el abuelo le explicó.", "tener", "poseer; contar con; disponer de"],
  ["tr", "El tren troncal trepó la trocha con tres toneladas de trigo tostado.", "muy bueno", "excelente; admirable; magnífico"],
  ["pl", "El pueblo aplaude al plomero que plantó el plan en la plaza del templo.", "problema", "dificultad; prueba; desafío"],
  ["cl", "Clemente clasifica las claves del clarinete y declara claro el acorde.", "gracias", "le agradezco; le quedo agradecido; Dios le bendiga"],
];

const CONSEJOS = [
  "Habla más despacio: la prisa se come las sílabas.",
  "Haz una pausa antes de la idea importante.",
  "Abre bien la boca en las vocales, sobre todo en la a y la o.",
  "Termina las palabras: no te comas la s ni la d final.",
  "Baja el tono al final de la frase para sonar seguro.",
  "Cambia las muletillas («o sea», «como que», «pues») por un silencio.",
  "Respira por el diafragma antes de empezar a hablar.",
  "Lee en voz alta cinco minutos cada día, marcando cada sílaba.",
  "Grábate y escúchate: lo que corriges, lo notas.",
  "Una idea por frase: frases cortas suenan más claras.",
];

/** El ejercicio de dicción de una fecha. shortcut: al acabar los 30 días vuelve a empezar; si se pide contenido nuevo, pedirlo a la IA */
export function diccionDe(fecha: string) {
  const n = Math.round(pd(fecha).getTime() / 864e5);
  const i = ((n % DIAS.length) + DIAS.length) % DIAS.length;
  const [sonido, trabalenguas, palabra, alternativas] = DIAS[i];
  return { dia: i + 1, sonido, trabalenguas, palabra, alternativas, consejo: CONSEJOS[i % CONSEJOS.length] };
}
