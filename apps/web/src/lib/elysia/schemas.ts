import { t } from "elysia";

const UUID_PATTERN =
  "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$";

export function uuid(options: { error?: string } = {}) {
  return t.String({ pattern: UUID_PATTERN, ...options });
}

export function nullable<T extends Parameters<typeof t.Union>[0][number]>(
  schema: T,
  options?: { error?: string },
) {
  return t.Union([schema, t.Null()] as const, options);
}
