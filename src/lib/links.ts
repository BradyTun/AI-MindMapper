export function compactUrl(value: string): string {
  try { const u = new URL(value); return `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}${u.search}`; } catch { return value; }
}
export function splitLinks(text: string): { text: string; href?: string }[] {
  return text.split(/(https?:\/\/[^\s<>]+)/gi).filter(Boolean).flatMap(part => {
    if (!/^https?:\/\//i.test(part)) return [{ text: part }];
    let href = part;
    // Keep balanced URL parentheses (e.g. Wikipedia pages), but discard prose wrappers.
    const opening: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
    while (href) {
      const last = href.at(-1)!;
      if (/[.,;!?]/.test(last)) { href = href.slice(0, -1); continue; }
      const opener = opening[last];
      if (opener && [...href].filter(c => c === last).length > [...href].filter(c => c === opener).length) {
        href = href.slice(0, -1); continue;
      }
      break;
    }
    try {
      const url = new URL(href);
      if (!['http:', 'https:'].includes(url.protocol)) return [{ text: part }];
      return [{ text: compactUrl(href), href }, ...(href.length < part.length ? [{ text: part.slice(href.length) }] : [])];
    } catch { return [{ text: part }]; }
  });
}
