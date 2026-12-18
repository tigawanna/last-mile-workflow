"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  captureHealthQueryOptions,
  STUCK_AFTER_MINUTES,
} from "@/src/data-access-layer/inbound/inbound-query-options";

/**
 * WhatsApp messages that were saved but did not become payments. Neutral surface with a
 * red icon: it asks for attention without turning the page into an error screen.
 */
export function CaptureHealthAlert({ action }: { action?: React.ReactNode }) {
  const healthQuery = useQuery(captureHealthQueryOptions);
  const health = healthQuery.data;
  if (!health || (health.failed === 0 && health.stuck === 0)) return null;

  const total = health.failed + health.stuck;
  const detail = [
    health.failed > 0 ? `${health.failed} could not be read` : null,
    health.escalated > 0 ? `${health.escalated} needing a manual check` : null,
    health.stuck > 0
      ? `${health.stuck} never finished processing (over ${STUCK_AFTER_MINUTES} min)`
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Alert className="*:[svg]:text-destructive">
      <CircleAlertIcon />
      <AlertTitle>
        {total} WhatsApp {total === 1 ? "message needs" : "messages need"} a person
      </AlertTitle>
      <AlertDescription>
        {detail}. Retry once the cause is fixed, or capture the payment by hand.
      </AlertDescription>
      {action ? <AlertAction>{action}</AlertAction> : null}
    </Alert>
  );
}
