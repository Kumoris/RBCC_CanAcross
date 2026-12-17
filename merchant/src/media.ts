// Keep stable public paths in IndexedDB even when the page embeds its own artwork.
declare global {
  interface Window { merchantAssets?: Record<string,string> }
}
export function media(path?: string) {
  if (!path || !path.startsWith('/')) return path
  return window.merchantAssets?.[path] ?? path
}
