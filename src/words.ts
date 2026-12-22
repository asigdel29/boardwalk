// Languages of the page. Stable text keys retain translations while English copy can change.
import { recall, remember } from './store.ts';
import type { Text } from './words/text.ts';

/** Languages, with their own names. */
export const LANGUAGES = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português' };

/** Code of a language that the page has. */
export type Language = keyof typeof LANGUAGES;

/** Files of the languages. The page loads only the one that it shows. */
const FILES: Record<Exclude<Language, 'en'>, () => Promise<{ default: Record<Text, string> }>> = {
  es: () => import('./words/es.ts'), fr: () => import('./words/fr.ts'), de: () => import('./words/de.ts'), pt: () => import('./words/pt.ts'),
};

/** Approved English labels, using the existing language store and stable keys. */
const ENGLISH: Partial<Record<Text, string>> = {
  'Skip the game': 'view portfolio',
  'Guided tour': 'take a tour',
  'Help': 'how to play',
};

/** Approved cover introduction, wrapped to the width of the printed page. */
export const INTRO = 'i’m anu. i love building things, and i lead engineering at lora. this city is a way to explore what i’ve made.';

/** Texts of the present language; empty for English. */
let texts: Partial<Record<Text, string>> = {};

/** True for the code of a language that the page has. */
const has = (code: string): code is Language => code in LANGUAGES;

/** The first language of a list that the page has, for example "pt" for "pt-BR". Without one, it is English. */
export const pick = (wanted: readonly string[]): Language => wanted.map((tag) => tag.slice(0, 2).toLowerCase()).find(has) ?? 'en';

/** Language of the player: the one from the last visit, or the one of the browser. */
export const first = (): Language => pick([String(recall('language', '')), ...navigator.languages]);

/** Changes the language of the page. */
export async function speak(language: Language): Promise<void> {
  texts = language === 'en' ? {} : (await FILES[language]()).default;
  document.documentElement.lang = language;
}

/** Changes the language, and keeps the choice for the next visit. */
export async function choose(language: Language): Promise<void> {
  await speak(language);
  remember('language', language);
}

/** Text in the language of the page, with values in their places. */
export const say = (text: Text, ...values: (string | number)[]): string => fill(texts[text] ?? ENGLISH[text] ?? text, values);

/** Puts values in the places "{0}", "{1}" and so on. */
export const fill = (text: string, values: (string | number)[]): string => text.replace(/\{(\d)\}/g, (_, i: string) => String(values[Number(i)]));
