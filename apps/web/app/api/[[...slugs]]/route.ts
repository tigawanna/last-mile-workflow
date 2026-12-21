import { app } from "@/modules/api/app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Every method goes to Elysia, which does the routing and answers 404 for anything it
// does not know. Listing only the methods in use would make a new PUT or PATCH route
// fail with Next's 405 before Elysia saw it.
export const GET = app.fetch;
export const POST = app.fetch;
export const PUT = app.fetch;
export const PATCH = app.fetch;
export const DELETE = app.fetch;
export const OPTIONS = app.fetch;
export const HEAD = app.fetch;
