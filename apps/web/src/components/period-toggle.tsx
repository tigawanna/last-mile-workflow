"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { periodLabels, periodValues, type Period } from "@/modules/payments/payment-views";

export function PeriodToggle({
  value,
  onChange,
  periods = periodValues,
}: {
  value: Period;
  onChange: (period: Period) => void;
  periods?: readonly Period[];
}) {
  return (
    <ToggleGroup
      aria-label="Capture period"
      variant="outline"
      size="sm"
      spacing={0}
      value={[value]}
      onValueChange={(next: string[]) => {
        // A second click on the active item yields an empty array; keep the current period.
        const period = periods.find((candidate) => candidate === next[0]);
        if (period) onChange(period);
      }}
      className="max-w-full overflow-x-auto"
    >
      {periods.map((period) => (
        <ToggleGroupItem
          key={period}
          value={period}
          className="px-3 aria-pressed:bg-primary/20 aria-pressed:text-primary"
        >
          {periodLabels[period]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
