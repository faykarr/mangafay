export function buildProxyImageUrl(rawUrl: string, referer?: string): string {
  if (!rawUrl) return "";
  if (rawUrl.startsWith("/api/proxy/image")) return rawUrl;
  const params = new URLSearchParams();
  params.set("url", rawUrl);
  if (referer) {
    params.set("referer", referer);
  }
  return `/api/proxy/image?${params.toString()}`;
}
