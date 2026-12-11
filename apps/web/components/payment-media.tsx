"use client";

import { useQuery } from "@tanstack/react-query";
import { FileTextIcon, ImageIcon, ImageOffIcon } from "lucide-react";
import { useState } from "react";

import { paymentMediaUrlQueryOptions } from "@/src/data-access-layer/payments/payments-query-options";

export function PaymentMedia({ path, label }: { path: string | null; label: string }) {
  const source = path?.trim() || null;
  const directSource = source ? isDirectMediaSource(source) : false;
  const storagePath = source && !directSource ? source : null;
  const signedUrlQuery = useQuery(paymentMediaUrlQueryOptions(storagePath));
  const url = directSource ? source : (signedUrlQuery.data ?? null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (!source) {
    return (
      <div
        className="flex size-14 items-center justify-center rounded-lg border border-dashed bg-muted/30 text-muted-foreground"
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
        className="flex size-14 items-center justify-center rounded-lg border bg-muted/30 text-muted-foreground"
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
        className="flex size-14 items-center justify-center rounded-lg border bg-muted/30 text-muted-foreground"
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

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="group relative block size-14 overflow-hidden rounded-lg border bg-muted/30"
      title={source}
    >
      {image ? (
        <img
          src={url}
          alt={`Proof for ${label}`}
          className="size-full object-cover transition-transform group-hover:scale-105"
          loading="lazy"
          onError={() => setFailedUrl(url)}
        />
      ) : (
        <span className="flex size-full items-center justify-center text-muted-foreground">
          <FileTextIcon className="size-5" aria-hidden />
        </span>
      )}
    </a>
  );
}

function isDirectMediaSource(value: string): boolean {
  return /^(https?:|data:|blob:|\/)/i.test(value);
}

function looksLikeImage(value: string): boolean {
  if (/^(data:image|blob:)/i.test(value)) return true;
  // Storage paths and URLs: trust the extension. PDFs and extensionless paths get a file icon.
  return /\.(avif|gif|jpe?g|png|svg|webp)(\?|#|$)/i.test(value);
}
