export { cn } from "cn";

/** Two-letter avatar initials: first letters of the first two words, or the first two characters. */
export function initialsFor(name: string): string {
  const [first, second] = name.split(/[\s@.]+/).filter(Boolean);
  const letters = first && second ? `${first[0]}${second[0]}` : name.slice(0, 2);
  return letters.toUpperCase() || "?";
}
