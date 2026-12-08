"use client";

import { CheckIcon, CreditCardIcon } from "lucide-react";

const highlights = [
  "Review payment proof + corrected details",
  "Admin + employee roles protected by Supabase RLS",
  "Payment history + audit events in one place",
];

const fineDots = {
  backgroundImage:
    "radial-gradient(circle, color-mix(in oklch, var(--color-primary) 28%, transparent) 1px, transparent 1px)",
  backgroundSize: "22px 22px",
};

const wideDots = {
  backgroundImage:
    "radial-gradient(circle, color-mix(in oklch, var(--color-primary) 18%, transparent) 1.5px, transparent 1.5px)",
  backgroundSize: "88px 88px",
  backgroundPosition: "11px 11px",
};

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-shell bg-background flex min-h-[100dvh] w-full">
      <aside className="relative hidden w-1/2 flex-col gap-10 overflow-hidden border-r border-border/60 bg-primary/5 px-12 py-14 lg:flex xl:px-16 xl:py-16">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={fineDots}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={wideDots}
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <CreditCardIcon className="size-4" aria-hidden />
          </div>
          <span className="font-mono text-xs font-medium tracking-[0.18em] uppercase">
            Last Mile Workflow
          </span>
        </div>

        <div className="relative z-10 flex flex-1 flex-col justify-start pt-12">
          <div className="max-w-md">
            <p className="mb-6 font-mono text-[0.65rem] font-medium tracking-[0.2em] text-primary uppercase">
              Property payment operations
            </p>
            <h2 className="text-4xl leading-[1.1] font-semibold tracking-tight text-balance md:text-5xl">
              Rent payments,{" "}
              <span className="text-primary">reviewed with evidence.</span>
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Check payment proof, correct extracted details, + keep rent
              payments ready for reconciliation.
            </p>
            <ul className="mt-7 border-t border-border/60">
              {highlights.map((highlight, index) => (
                <li
                  key={highlight}
                  className="flex items-start gap-4 border-b border-border/60 py-3 text-sm"
                >
                  <span className="mt-0.5 font-mono text-[0.65rem] text-muted-foreground">
                    0{index + 1}
                  </span>
                  <span className="min-w-0 flex-1">{highlight}</span>
                  <CheckIcon
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    aria-hidden
                  />
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="relative z-10 flex items-end justify-between gap-6">
          <p className="font-mono text-[0.65rem] text-muted-foreground">
            Last Mile Workflow
          </p>
          <p className="font-mono text-[0.65rem] text-muted-foreground">
            Supabase + Next.js
          </p>
        </div>
      </aside>

      <main className="flex min-h-[100dvh] w-full flex-1 items-center justify-center bg-primary/10 px-6 py-14 sm:px-12 lg:w-1/2 lg:px-16 xl:px-24">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

export function AuthFormHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="mb-8 flex flex-col gap-3 text-center">
      <h1 className="text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
        {title}
      </h1>
      <p className="max-w-sm text-sm leading-relaxed text-pretty text-muted-foreground">
        {description}
      </p>
    </header>
  );
}
