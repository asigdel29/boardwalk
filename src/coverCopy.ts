// The cover copy schema and built-in fallback, shared by the page and the read endpoint.

/** English cover values by stable ID. Keep the IDs when editing the words. */
const EN = {
  label: "Boardwalk, a city on a chessboard", tagline: "A CITY ON A CHESSBOARD by", byline: "Anu Sigdel",
  bioFirst: "(founding engineer at Lora", bioSecond: "engineering leader, who still ships)", stick: "Stick",
  drag: "Drag", tap: "Tap", jump: "Jump",
  steer: "walk or steer", look: "look around", go: "go there, attack, ride",
  ramp: "fly off a ramp", open: "Open", tear: "TEAR THE PAGE",
  skip: "Skip the game", loading: "SETTING UP THE BOARD", retry: "The city did not load. Try again",
};

/** Texts that an owner can edit on the cover. */
export type CoverCopy = typeof EN;

/** Shipped translations, used only where a store override is absent. */
const FALLBACK = {
  en: EN,
  de: {
    label: "Boardwalk, eine Stadt auf einem Schachbrett", tagline: "EINE STADT AUF EINEM SCHACHBRETT von", bioFirst: "(Founding Engineer bei Lora",
    bioSecond: "leitet Technik und schreibt noch Code)", stick: "Stick", drag: "Ziehen",
    tap: "Tippen", jump: "Sprung", steer: "gehen oder lenken",
    look: "umsehen", go: "hingehen, angreifen, reiten", ramp: "über eine Rampe fliegen",
    open: "Öffnen", tear: "REISS DIE SEITE AB", skip: "Spiel überspringen",
    loading: "DAS BRETT WIRD AUFGEBAUT", retry: "Die Stadt lädt nicht. Neuer Versuch",
  },
  es: {
    label: "Boardwalk, una ciudad en un tablero de ajedrez", tagline: "UNA CIUDAD EN UN TABLERO DE AJEDREZ por", bioFirst: "(founding engineer en Lora",
    bioSecond: "lidera ingeniería y aún programa)", stick: "Palanca", drag: "Arrastrar",
    tap: "Tocar", jump: "Saltar", steer: "andar o conducir",
    look: "mirar alrededor", go: "ir, atacar, montar", ramp: "volar en una rampa",
    open: "Abrir", tear: "RASGA LA PÁGINA", skip: "Saltar el juego",
    loading: "PREPARANDO EL TABLERO", retry: "La ciudad no cargó. Reintentar",
  },
  fr: {
    label: "Boardwalk, une ville sur un échiquier", tagline: "UNE VILLE SUR UN ÉCHIQUIER par", bioFirst: "(founding engineer chez Lora",
    bioSecond: "dirige l'ingénierie et code encore)", stick: "Manche", drag: "Glisser",
    tap: "Toucher", jump: "Sauter", steer: "marcher ou conduire",
    look: "regarder autour", go: "y aller, attaquer, monter", ramp: "voler sur un tremplin",
    open: "Ouvrir", tear: "DÉCHIREZ LA PAGE", skip: "Passer le jeu",
    loading: "MISE EN PLACE DU JEU", retry: "La ville n'a pas chargé. Réessayer",
  },
  pt: {
    label: "Boardwalk, uma cidade num tabuleiro de xadrez", tagline: "UMA CIDADE NUM TABULEIRO DE XADREZ por", bioFirst: "(founding engineer na Lora",
    bioSecond: "lidera engenharia e ainda programa)", stick: "Alavanca", drag: "Arrastar",
    tap: "Tocar", jump: "Saltar", steer: "andar ou conduzir",
    look: "olhar em volta", go: "ir, atacar, montar", ramp: "voar numa rampa",
    open: "Abrir", tear: "RASGUE A PÁGINA", skip: "Pular o jogo",
    loading: "PREPARANDO O TABULEIRO", retry: "A cidade não carregou. Tentar de novo",
  },
};

/** An edit is an atomic version of the optional per-language overrides. */
export type CoverEdition = {
  /** An owner-assigned label for identifying this edit or rolling back. */
  version: string;
  /** A partial set of editable cover IDs for each language. */
  locales: Partial<Record<keyof typeof FALLBACK, Partial<CoverCopy>>>;
};

/** The empty edition selects the built-in words in all languages. */
export const BUILT_IN: CoverEdition = { version: 'built-in', locales: {} };

/** Checks for a JSON object, not a list or scalar. */
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Accepts plain single-line text only; bounds the amount of text we lay out. */
const line = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 120 && !/[\u0000-\u001f\u007f]/.test(value);

/** Rejects an entire edit when a locale or key is unknown, or its value is not safe plain text. */
export function edition(value: unknown): CoverEdition | undefined {
  if (!object(value) || !line(value.version) || !object(value.locales)) return;
  for (const [locale, texts] of Object.entries(value.locales)) {
    if (!Object.hasOwn(FALLBACK, locale) || !object(texts)) return;
    if (!Object.entries(texts).every(([id, text]) => Object.hasOwn(EN, id) && line(text))) return;
  }
  return { version: value.version, locales: value.locales };
}

/** Layers a single edition over the built-in translations. */
export function coverCopy(language: keyof typeof FALLBACK, edit: CoverEdition = BUILT_IN): CoverCopy {
  return { ...EN, ...FALLBACK[language], ...edit.locales[language] };
}
