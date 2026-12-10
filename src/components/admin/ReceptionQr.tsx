"use client";

import { Check, Download, Link2 } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { encode } from "uqr";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { Button } from "@/components/ui/Button";

/*
 * The institution's reception code: a plain, flat, high-contrast QR (dark
 * modules on white, 4-module quiet zone, error correction M) that opens the
 * institution's page in GEDAMAK. Unlike the decorative renders on the landing
 * page, this one is meant to be scanned, so it is never styled or tilted.
 */

const QUIET = 4;
const noop = () => () => {};
const useOrigin = () =>
  useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );

function toSvg(modules: boolean[][], title: string) {
  const n = modules.length + QUIET * 2;
  let path = "";
  modules.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) path += `M${x + QUIET} ${y + QUIET}h1v1h-1z`;
    }),
  );
  const esc = title.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><title>${esc}</title><rect width="${n}" height="${n}" fill="#fff"/><path d="${path}" fill="#041020"/></svg>`;
}

export function ReceptionQr({ instId, name }: { instId: string; name: string }) {
  const { d } = useI18n();
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  const url = origin ? `${origin}/app/institutions/${encodeURIComponent(instId)}` : "";
  const svg = useMemo(() => (url ? toSvg(encode(url, { ecc: "M", border: 0 }).data, d.admin.qrAlt(name)) : ""), [url, name, d]);

  function download() {
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `gedamak-qr-${instId.slice(0, 8)}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="grid gap-6 rounded-xl bg-surface p-6 ring-1 ring-line sm:grid-cols-[auto_1fr] sm:items-center sm:gap-8" aria-labelledby="qr-title">
      <figure className="mx-auto w-44 shrink-0 rounded-lg bg-white p-2 shadow-[0_18px_40px_-18px_rgb(0_0_0/0.7)] sm:mx-0 sm:w-48">
        {svg ? (
          <div role="img" aria-label={d.admin.qrAlt(name)} className="aspect-square [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        ) : (
          <div className="aspect-square animate-pulse rounded bg-[#e8eef6]" />
        )}
      </figure>
      <div className="min-w-0">
        <h2 id="qr-title" className="text-lg">
          {d.admin.qrTitle}
        </h2>
        <p className="mt-2 max-w-[56ch] text-sm leading-relaxed text-muted">{d.admin.qrLead}</p>
        <p dir="ltr" className="mt-3 truncate font-mono text-xs text-ink-2 [unicode-bidi:plaintext]">
          {url || " "}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={download} disabled={!svg}>
            <Download className="size-4" aria-hidden="true" />
            {d.admin.qrDownload}
          </Button>
          <Button variant="ghost" onClick={copy} disabled={!url} aria-live="polite">
            {copied ? <Check className="size-4 text-teal" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
            {copied ? d.admin.qrCopied : d.admin.qrCopy}
          </Button>
        </div>
      </div>
    </section>
  );
}
