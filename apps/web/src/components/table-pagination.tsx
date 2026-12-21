"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination";
import { PAGE_SIZE, pageCount } from "@/lib/pagination";

/** Pages to number: first, last, and the current page with one on each side. */
function visiblePages(current: number, last: number): Array<number | "gap"> {
  const pages = new Set([1, last, current - 1, current, current + 1]);
  const sorted = [...pages].filter((page) => page >= 1 && page <= last).sort((a, b) => a - b);
  const result: Array<number | "gap"> = [];
  for (const page of sorted) {
    const previous = result.at(-1);
    if (typeof previous === "number" && page - previous > 1) result.push("gap");
    result.push(page);
  }
  return result;
}

/**
 * Footer for a table of `total` rows. Renders nothing for a single page. Each page is a
 * real link that changes `?page=` and keeps the other filters, so back/forward and shared
 * URLs work.
 */
export function TablePagination({ page, total }: { page: number; total: number }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const last = pageCount(total);
  if (total <= PAGE_SIZE) return null;

  function hrefFor(target: number) {
    const params = new URLSearchParams(searchParams.toString());
    if (target <= 1) params.delete("page");
    else params.set("page", String(target));
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  }

  const first = (page - 1) * PAGE_SIZE + 1;
  const lastRow = Math.min(page * PAGE_SIZE, total);

  return (
    <div className="flex flex-col items-center gap-3 border-t px-4 py-3 sm:flex-row sm:justify-between">
      <p className="text-sm text-muted-foreground tabular-nums">
        {first}–{lastRow} of {total}
      </p>
      <Pagination className="mx-0 w-auto">
        <PaginationContent>
          <PaginationItem>
            <PageButton href={hrefFor(page - 1)} disabled={page <= 1} label="Previous page">
              <ChevronLeftIcon data-icon="inline-start" />
              <span className="hidden sm:block">Previous</span>
            </PageButton>
          </PaginationItem>
          {visiblePages(page, last).map((target, index) =>
            target === "gap" ? (
              <PaginationItem key={`gap-${index}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={target}>
                <Button
                  variant={target === page ? "outline" : "ghost"}
                  size="icon"
                  className="tabular-nums"
                  nativeButton={false}
                  render={
                    <Link
                      href={hrefFor(target)}
                      aria-current={target === page ? "page" : undefined}
                      aria-label={`Page ${target}`}
                    />
                  }
                >
                  {target}
                </Button>
              </PaginationItem>
            ),
          )}
          <PaginationItem>
            <PageButton href={hrefFor(page + 1)} disabled={page >= last} label="Next page">
              <span className="hidden sm:block">Next</span>
              <ChevronRightIcon data-icon="inline-end" />
            </PageButton>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}

function PageButton({
  href,
  disabled,
  label,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <Button variant="ghost" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button variant="ghost" aria-label={label} nativeButton={false} render={<Link href={href} />}>
      {children}
    </Button>
  );
}
