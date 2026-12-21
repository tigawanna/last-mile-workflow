/**
 * Message templates with `{placeholder}` slots, as staff type them in settings.
 * Placeholders are word characters in braces: `{tenant_name}`, `{code}`.
 */
export const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;

export type TemplateVariable<Key extends string> = { key: Key; label: string };

export type MessageTemplate<Key extends string, Input> = {
  /** The placeholders this template knows, in the order the editor lists them. */
  variables: readonly TemplateVariable<Key>[];
  /** The text each placeholder becomes for one input. */
  values: (input: Input) => Record<Key, string>;
  /** Fills every known placeholder. Unknown ones are left as typed so they stay visible. */
  render: (template: string, input: Input) => string;
  /** Placeholders in `template` this template does not know, for validation. */
  unknownPlaceholders: (template: string) => string[];
};

/** Every placeholder name in `template`, in order, with repeats. */
export function placeholdersIn(template: string): string[] {
  return [...template.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1] ?? "");
}

/**
 * Declares a template: which placeholders it accepts and how an input fills them.
 *
 * ```ts
 * const greeting = defineTemplate({
 *   variables: [{ key: "name", label: "Name" }] as const,
 *   values: (person: { name: string }) => ({ name: person.name }),
 * });
 * greeting.render("Hi {name}", { name: "Amina" }); // "Hi Amina"
 * ```
 */
export function defineTemplate<Key extends string, Input>(definition: {
  variables: readonly TemplateVariable<Key>[];
  values: (input: Input) => Record<Key, string>;
}): MessageTemplate<Key, Input> {
  const known = new Set<string>(definition.variables.map((variable) => variable.key));
  return {
    variables: definition.variables,
    values: definition.values,
    render(template, input) {
      const values: Record<string, string> = definition.values(input);
      return template.replace(PLACEHOLDER_PATTERN, (whole, key: string) =>
        known.has(key) ? (values[key] ?? whole) : whole,
      );
    },
    unknownPlaceholders(template) {
      return placeholdersIn(template).filter((key) => !known.has(key));
    },
  };
}
