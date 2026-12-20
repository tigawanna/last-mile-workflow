/**
 * Demo tools (switch user, simulate WhatsApp traffic, add sample data) exist only in
 * `next dev`, or in a build made with NEXT_PUBLIC_DEV_TOOLS=true for recording demos.
 * The API routes behind them return 404 otherwise.
 */
export const devToolsEnabled =
  process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_DEV_TOOLS === "true";
