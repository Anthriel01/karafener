/**
 * One Turkish source string: the text, where it appears (for the translator) and the most characters
 * the layout holds. `{name}` marks a value filled in at run time and must survive translation.
 */
export type Entry = readonly [text: string, context: string, maxChars: number];
