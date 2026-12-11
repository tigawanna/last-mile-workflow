"use client";

import { ListFilterIcon, SearchIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export type ListFilterOption<V extends string> = {
  value: V;
  label: string;
  /** Shown beside the label in the menu; omit while loading. */
  count?: number;
  /** Highlights a count that needs attention, like failed messages. */
  tone?: "warning" | "destructive";
};

const toneVariant = {
  warning: "warning-light",
  destructive: "destructive-light",
} as const;

/**
 * Search box with a "Show" filter menu to its right, the toolbar every list uses.
 * Extra controls (method, period) go in `children` and sit after the filter.
 */
export function ListToolbar<V extends string>({
  search,
  filter,
  children,
  className,
}: {
  search: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    label: string;
    searching?: boolean;
  };
  /** Omit for a list with nothing to filter by. */
  filter?: {
    label: string;
    value: V;
    options: ListFilterOption<V>[];
    onChange: (value: V) => void;
  };
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        // Sticks under the phone header (h-12) or the top of the page while the list scrolls.
        // The card around it needs overflow-clip, not overflow-hidden, or sticky has no effect.
        "sticky top-12 z-[5] flex flex-col gap-3 border-b bg-card p-4 md:top-0 lg:flex-row lg:items-center",
        className,
      )}
    >
      <div className="flex flex-1 gap-2 lg:max-w-xl">
        <InputGroup className="flex-1">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={search.value}
            onChange={(event) => search.onChange(event.target.value)}
            placeholder={search.placeholder}
            aria-label={search.label}
          />
          {search.searching ? (
            <InputGroupAddon align="inline-end">
              <Spinner />
            </InputGroupAddon>
          ) : null}
        </InputGroup>
        {filter ? <FilterMenu filter={filter} /> : null}
      </div>
      {children ? (
        <div className="flex flex-wrap items-center gap-3 lg:ml-auto">{children}</div>
      ) : null}
    </div>
  );
}

function FilterMenu<V extends string>({
  filter,
}: {
  filter: NonNullable<Parameters<typeof ListToolbar<V>>[0]["filter"]>;
}) {
  const labels = Object.fromEntries(filter.options.map((option) => [option.value, option.label]));

  return (
    <Select
      value={filter.value}
      items={labels}
      onValueChange={(next) => {
        if (next !== null) filter.onChange(next as V);
      }}
    >
      <SelectTrigger aria-label={filter.label} className="min-w-36">
        <ListFilterIcon className="text-muted-foreground" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false} className="min-w-52">
        {filter.options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
            {option.count === undefined ? null : (
              <Badge
                variant={option.tone && option.count > 0 ? toneVariant[option.tone] : "secondary"}
                className="ml-auto tabular-nums"
              >
                {option.count}
              </Badge>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
