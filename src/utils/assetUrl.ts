/**
 * Resolves a public static asset path relative to Vite's BASE_URL (e.g. "./")
 * so assets load reliably both at domain root and on GitHub Pages subpaths
 * like https://user.github.io/repo-name/.
 */
export function resolveAssetUrl(relativePath: string): string {
  const rawBase = import.meta.env.BASE_URL || './';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const cleanPath = relativePath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}
