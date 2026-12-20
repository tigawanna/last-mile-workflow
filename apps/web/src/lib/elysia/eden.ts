/** What every Eden Treaty call resolves to. */
export type EdenResult = { data: unknown; error: unknown; status: number };

/** The `{ error: string }` message the server sent, or a fallback that names the status. */
export function edenErrorMessage(error: unknown, status: number): string {
  const value =
    typeof error === "object" && error !== null && "value" in error
      ? (error as { value: unknown }).value
      : error;
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof (value as { error: unknown }).error === "string"
  ) {
    return (value as { error: string }).error;
  }
  if (typeof value === "string") return value;
  if (error instanceof Error) return error.message;
  return `Request failed (${status}).`;
}

/** Unwrap an Eden response, throwing the server's error message on failure. */
export async function unwrap<R extends EdenResult>(
  request: Promise<R>,
): Promise<NonNullable<R["data"]>> {
  const result = await request;
  if (result.error !== null) {
    throw new Error(edenErrorMessage(result.error, result.status));
  }
  return result.data as NonNullable<R["data"]>;
}

/**
 * Unwrap a binary download. The client must return `response.blob()` from `onResponse`
 * for attachments, because Eden would otherwise parse the body as text.
 */
export async function unwrapBlob(request: Promise<EdenResult>): Promise<Blob> {
  const result = await request;
  if (result.error !== null) {
    throw new Error(edenErrorMessage(result.error, result.status));
  }
  if (typeof Blob !== "undefined" && result.data instanceof Blob) return result.data;
  throw new Error("Download failed.");
}
