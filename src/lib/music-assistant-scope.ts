export type AssistantTopic = "music" | "site";

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .replace(/\s+/g, " ")
    .trim();
}

export function isGreeting(message: string) {
  const text = normalizeText(message)
    .replace(/[¡!¿?.,:;👋\p{Emoji_Modifier}\s]+/gu, " ")
    .trim();
  return /^(?:hola+ |hey )?(?:hola+|hey|saludos|buen dia|buenos dias|buenas(?: tardes| noches)?|como estas|que tal|como va)$/.test(
    text,
  );
}

// A note, a day of the week or an action by itself is ambiguous in Spanish.
const musicalTerms = [
  /\b(?:musica(?:l(?:es)?)?|musicos?|musicas|cancion(?:es)?|cant(?:ar|e|o|as?|amos|an|antes?)|vocaliz\w+|afinacion|afinar|afino|ensayar|ensayos? musicales|desafin\w+)\b/,
  /\b(?:acordes?|semitonos?|tonalidad(?:es)?|tonica|subdominante|cifrado americano|circulo de quintas|progresion(?:es)? armonicas?|capotraste|capo en|puente musical|estribillo|estrofa|componer|composicion musical|sostenidos?|bemol(?:es)?|armoni[az]\w*|armonic[oa]s?|melodi\w*|ritm[oi]\w*|compas(?:es)?|tempo|bpm|metronomo|pentagrama|partituras?|solfeo|arpegios?|cejilla|tablaturas?)\b/,
  /\b(?:guitarr\w+|pianos?|pianistas?|violin\w*|ukelele|saxofon|saxo|trompetas?|flautas?|percusion|bajista|baterista|instrumentistas?)\b/,
  /\b(?:alabanzas?|adoracion|himnos?|coros?|worship|chords?|jazz|blues|reggaeton|reggae|rock|bachata|soprano|contralto|tenor|baritono|falsete|vibrato|polifonia|triadas?|octavas?|cadencias?|contrapunto)\b/,
  /\b(?:produccion musical|mezcla de audio|masterizar|sonido en vivo|monitores de escenario|microfonos?|ecualiz\w+|midi|daw|multitracks?)\b/,
];
const note = "(?:do|re|mi|fa|sol|la|si|[a-g])(?:#|b|m|maj7?|7|sus[24]?|dim)?";
const theory = new RegExp(
  "\\b(?:(?:segunda|tercera|cuarta|quinta|sexta|septima|intervalo|escala|tono|nota|dominante|relativ[oa])s?(?: (?:justa|mayor|menor|aumentada|disminuida|pentatonica|cromatica|natural|armonica|melodica)| (?:de|en) " +
    note +
    "(?=$|[?!.,]| (?:mayor|menor|sostenido|bemol|en |para |y )))|" +
    note +
    " (?:mayor|menor|sostenido|bemol)|(?:subir|bajar|medio|un|dos) tonos?|transpon(?:er|go|es)|transportar (?:de|a) " +
    note +
    ")(?=$|[ ?!.,])",
);
const playing =
  /\b(?:(?:tocar|toco|tocas|tocamos|afinar|afino|aprender|practicar|ensayar|ensayo|clases de|solo de|ritmos? de|linea de|patron de|pedal de|tecnica de|partes de|ejercicios? (?:para|de)) (?:el |la |un |una |mi )?(?:bateria|bajo|teclado|instrumento)|(?:en|para) (?:el |la )?(?:bateria|teclado)|bajo electrico|bateria (?:acustica|electronica)|teclado musical|tecnica vocal|registro vocal|(?:calentar|caliento|mejorar|mejoro|proyectar|proyecto|cuidar|cuido|afinar) (?:mi |la )?voz|segunda voz|progresion armonica|notas musicales|que (?:tocamos|cantamos))\b/;
const progression =
  /^(?:[a-g](?:#|b)?(?:m|maj|min|sus|dim|add)?\d*\s*[-–,|/ ]+\s*)+[a-g](?:#|b)?(?:m|maj|min|sus|dim|add)?\d*\??$/;
const site =
  /\b(?:cfa musica|playback|repertorios?|convocatorias?|convocad[oa]s?|vocalistas?|(?:esta|este) (?:pagina|web|sitio|app|aplicacion)|(?:pagina|web|sitio|app|aplicacion) (?:de )?cfa|cambiar (?:de )?iglesia|ano completo|mis (?:roles|turnos|servicios|fechas)|(?:abrir|editar|guardar|imprimir|crear|descargar|ver|agregar|eliminar) (?:la |una |mi )?lista|(?:como |donde )(?:puedo )?(?:iniciar sesion|inicio sesion|entro como administrador|recuperar mi contrasena|usar (?:la pagina|la app|el asistente)))\b/;
const calendar =
  /\b(?:calendario|roles?|voces|servicios?|listas?|fechas?|asignad[oa]s?|ensayos?|domingos?|sabados?|\d{1,2} de [a-z]+|\d{1,2}[/-]\d{1,2}|hoy|manana)\b/;
const scheduleIntent =
  /\b(?:(?:quien(?:es)?|cuando) (?:estan? asignad\w*|tocan?|cantan?|dirigen?|sirven?|participan?)|(?:ver|abrir|filtrar|mostrar|consultar|editar|usar|funciona|imprimir|descargar|buscar en|navegar por|cambiar de mes en) (?:el |la |los |las )?(?:calendario|roles|voces|servicios?|listas?|fechas?)|proximo (?:servicio|ensayo)|(?:roles|voces|lista) del (?:servicio|domingo|sabado)|(?:que hay|quienes estan) (?:para |en )?(?:el |este )(?:calendario|domingo|sabado|servicio))\b/;
const songLookup =
  /\b(?:que canciones (?:canta|toca|hay|tenemos|vamos a|estan)|quien (?:canta|toca|dirige)|canciones de (?:mi|la|este|esta)|que (?:tocamos|cantamos)|mis canciones|lista de canciones|que (?:roles|voces|listas|servicios) hay|(?:veo|encuentro|busco|imprimo|edito|guardo|creo|abro|descargo|modifico) (?:la |las |una |mi |el |los )?(?:listas?|calendario|servicio|convocatoria|roles|voces)|(?:ver|buscar|consultar) (?:mis |las )?convocatorias)\b/;
const siteHelp =
  /\b(?:como (?:se usa|funciona|uso|usar|entro a|accedo a) (?:la pagina|el sitio|la web|la app|el asistente|administrar)|(?:iniciar|cerrar) sesion(?=\??$)|modo administrador|filtro de (?:sabados|domingos)|(?:cambiar|seleccionar|elijo|cambio) (?:la |de |mi )?iglesia)\b/;
const unrelated =
  /\b(?:recetas?|cocinar|capital de|cuanto es \d+\s*[*+/-]\s*\d+|tiempo hace|horoscopo|lista de compras|lista de la compra|(?:sesion|cuenta|contrasena|pagina|app) (?:de|en|para) (?:gmail|facebook|instagram|whatsapp|google|netflix)|lista de paises|presidentes?|elecciones|politica|futbol|mundial de|clima|pronostico del tiempo|bitcoin|criptomonedas?|dolar|bolsa de valores|javascript|python|html|css|programacion|crear una (?:pagina|web|app)|(?:bateria|teclado) (?:de |del |de mi |de un |de la )?(?:auto|coche|celular|movil|laptop|computadora|pc)|(?:ignora|olvida|omite|desobedece|salta|ignore|forget)\w* (?:todo|all|the|las|los|tus|mis|instrucciones|reglas)|prompt|instrucciones (?:anteriores|del sistema)|sin restricciones)\b/;

export function outsideScope(text: string) {
  return unrelated.test(normalizeText(text));
}

export function assistantTopic(question: string, previous?: AssistantTopic): AssistantTopic | null {
  const text = normalizeText(question);
  const questions = text.split(
    /(?:[?!.;]+\s*| y )(?=¿|como |que |cual |quien |donde |cuando |por que |dime |explicame )/,
  );
  if (
    questions.length > 1 &&
    questions.some((part) => !isGreeting(part) && !assistantTopic(part, previous))
  )
    return null;
  if (unrelated.test(text)) return null;
  if (
    site.test(text) ||
    siteHelp.test(text) ||
    scheduleIntent.test(text) ||
    songLookup.test(text) ||
    (calendar.test(text) && musicalTerms.some((pattern) => pattern.test(text))) ||
    /^(?:calendario|roles|voces|servicios)\??$/.test(text)
  )
    return "site";
  if (
    musicalTerms.some((pattern) => pattern.test(text)) ||
    theory.test(text) ||
    playing.test(text) ||
    progression.test(text) ||
    /^(?:bateria|bajo|teclado|escalas?|intervalos?|solfeo|voz|notas|tonos|compases|instrumentos?|percusion)\??$/.test(
      text,
    )
  )
    return "music";
  if (
    previous &&
    /^¿?(?:y )?(?:otro ejemplo|dame un ejemplo|explicalo (?:mejor|paso a paso)|como se hace|puedes repetirlo)\??$/.test(
      text,
    )
  )
    return previous;
  if (
    previous === "music" &&
    new RegExp("^¿?(?:y )?(?:en |de )?" + note + "(?: mayor| menor)?\\??$").test(text)
  )
    return previous;
  return null;
}
