import { Elysia, status } from "elysia";

/** Throw from a handler (or anything it calls) to answer with `{ error: message }` and this status. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const UNEXPECTED_ERROR_MESSAGE = "Something went wrong on the server. Try again.";

/**
 * Turns every failure into `{ error: string }` with a fitting status, so the Eden client
 * has one error shape to read. A schema's `error` option becomes the validation message.
 * Only `ApiError` messages reach the caller as written; throw one for anything the user
 * should read.
 * `as: "global"` applies it to every route of the app that uses this plugin.
 */
export const errorHandler = new Elysia({ name: "error-handler" }).onError(
  { as: "global" },
  ({ code, error, request, path }) => {
    if (error instanceof ApiError) {
      return status(error.status, { error: error.message });
    }
    if (code === "VALIDATION") {
      const detailed = error.valueError;
      const schemaError = (detailed?.schema as { error?: unknown } | undefined)?.error;
      const message =
        typeof schemaError === "string"
          ? schemaError
          : (detailed?.message ?? "Check the request and try again.");
      return status(400, { error: message });
    }
    if (code === "PARSE") {
      // Elysia wraps anything thrown while parsing, including an `onParse` guard's
      // ApiError (401, 403, 413), in a ParseError that keeps it as `cause`.
      if (error.cause instanceof ApiError) {
        return status(error.cause.status, { error: error.cause.message });
      }
      return status(400, { error: "Could not read the request body." });
    }
    if (code === "NOT_FOUND") {
      return status(404, { error: "Not found." });
    }
    // Anything else is a fault on our side. Its message can hold database or library
    // internals, so it goes to the server log and the caller gets a generic answer.
    console.error(`${request.method} ${path} failed`, error);
    return status(500, { error: UNEXPECTED_ERROR_MESSAGE });
  },
);
