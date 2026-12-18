"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLinkIcon, FileTextIcon, ImageIcon, ImageOffIcon } from "lucide-react";
import { useState } from "react";

import { paymentMediaUrlQueryOptions } from "@/src/data-access-layer/payments/payments-query-options";

const boxClass = {
  thumbnail: "size-14",
  preview: "h-96 w-full",
} as const;

export function PaymentMedia({
  path,
  label,
  size = "thumbnail",
}: {
  path: string | null;
  label: string;
  /**
   * thumbnail: a 56px square for lists. preview: the whole image or PDF, for reading it.
   * PDFs show in the browser's own viewer; a thumbnail can only label them.
   */
  size?: keyof typeof boxClass;
}) {
  const box = boxClass[size];
  const source = path?.trim() || null;
  const directSource = source ? isDirectMediaSource(source) : false;
  const storagePath = source && !directSource ? source : null;
  const signedUrlQuery = useQuery(paymentMediaUrlQueryOptions(storagePath));
  const url = directSource ? source : (signedUrlQuery.data ?? null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (!source) {
    return (
      <div
        className={`flex ${box} items-center justify-center rounded-lg border border-dashed bg-muted/30 text-muted-foreground`}
        title="No proof attached"
      >
        <ImageIcon className="size-5" aria-hidden />
        <span className="sr-only">No proof attached</span>
      </div>
    );
  }

  if (signedUrlQuery.isError || (url !== null && failedUrl === url)) {
    return (
      <div
        className={`flex ${box} items-center justify-center rounded-lg border bg-muted/30 text-muted-foreground`}
        title={`Proof could not be loaded: ${source}`}
      >
        <ImageOffIcon className="size-5" aria-hidden />
        <span className="sr-only">Proof could not be loaded</span>
      </div>
    );
  }

  if (!url) {
    return (
      <div
        className={`flex ${box} items-center justify-center rounded-lg border bg-muted/30 text-muted-foreground`}
        title={source}
      >
        {signedUrlQuery.isPending ? (
          <span className="text-[0.65rem]">Loading</span>
        ) : (
          <FileTextIcon className="size-5" aria-hidden />
        )}
      </div>
    );
  }

  const image = looksLikeImage(source);
  const pdf = looksLikePdf(source);

  if (pdf && size === "preview") {
    return (
      <div className={`flex ${box} flex-col overflow-hidden rounded-lg border bg-muted/30`}>
        <iframe src={url} title={`Proof for ${label} (PDF)`} className="min-h-0 flex-1 bg-white" />
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 border-t px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ExternalLinkIcon className="size-3.5" aria-hidden />
          Open PDF in a new tab
        </a>
      </div>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`group relative block ${box} overflow-hidden rounded-lg border bg-muted/30`}
      title={source}
    >
      {image ? (
        <img
          src={url}
          alt={`Proof for ${label}`}
          className={
            size === "preview"
              ? "size-full object-contain"
              : "size-full object-cover transition-transform group-hover:scale-105"
          }
          loading="lazy"
          onError={() => setFailedUrl(url)}
        />
      ) : (
        <span className="flex size-full flex-col items-center justify-center gap-0.5 text-muted-foreground">
          <FileTextIcon className="size-5" aria-hidden />
          {pdf ? <span className="text-[0.6rem] font-medium">PDF</span> : null}
        </span>
      )}
    </a>
  );
}

function isDirectMediaSource(value: string): boolean {
  return /^(https?:|data:|blob:|\/)/i.test(value);
}

function looksLikePdf(value: string): boolean {
  return /^data:application\/pdf/i.test(value) || /\.pdf(\?|#|$)/i.test(value);
}

function looksLikeImage(value: string): boolean {
  if (/^(data:image|blob:)/i.test(value)) return true;
  // Storage paths and URLs: trust the extension. PDFs and extensionless paths get a file icon.
  return /\.(avif|gif|jpe?g|png|svg|webp)(\?|#|$)/i.test(value);
}
