// Shared by the app (ForumSearch) and api/forum-chart.ts.

/** XenForo's URL slug for a thread title ("Blue Train - John Coltrane" -> "blue-train-john-coltrane").
 *  The forum redirects any other slug to this one, which costs a second, slow, round trip. */
export function threadSlug(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9_]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
