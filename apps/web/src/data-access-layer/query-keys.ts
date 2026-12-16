export const queryKeys = {
  session: ["auth-session"] as const,
  profile: (userId: string | null | undefined) => ["profile", userId] as const,
  profiles: ["profiles"] as const,
  payments: ["payments"] as const,
  dashboard: ["dashboard"] as const,
  tenants: ["tenants"] as const,
  inbound: ["inbound"] as const,
  workspaceSettings: ["workspace-settings"] as const,
  extractionModels: ["extraction-models"] as const,
  modelUsage: ["model-usage"] as const,
};
