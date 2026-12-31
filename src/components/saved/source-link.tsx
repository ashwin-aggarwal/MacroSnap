/** The web page a food's numbers were copied from. */
export function SourceLink({ detail }: { detail: Record<string, unknown> }) {
  const url = typeof detail.url === "string" && URL.canParse(detail.url) ? new URL(detail.url) : null;
  if (!url || !/^https?:$/.test(url.protocol)) return null;
  return (
    <a href={url.href} target="_blank" rel="noreferrer nofollow" className="underline [overflow-wrap:anywhere]">
      Open {url.hostname.replace(/^www\./, "")}
    </a>
  );
}
