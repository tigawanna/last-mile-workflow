/** Fills the unreadable-message reply template for one sender. */
export function renderUnreadableReply(
  template: string,
  tenantName: string | null | undefined,
): string {
  const name = (tenantName ?? "").replace(/^Sample /, "").trim() || "there";
  return template.replaceAll("{tenant_name}", name);
}
