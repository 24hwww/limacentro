import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Normaliza una URL de usuario a http(s). Añade https:// si falta el esquema
 * y devuelve null para esquemas peligrosos (javascript:, data:, etc.) o
 * entradas que no son URL válidas.
 */
export function safeHttpUrl(value?: string | null): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.toString()
  } catch {
    return null
  }
}

/**
 * Serializa JSON para embeber dentro de <script type="application/ld+json">.
 * Escapa `<` para que `</script>` en datos de usuario no rompa el tag
 * (prevención de XSS almacenado).
 */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

// Avatares DiceBear (https://www.dicebear.com): estilo "glass" para todas las
// categorías, seed = nombre del negocio para que cada uno sea distinto.
export function businessAvatarUrl(
  _category: string,
  seed: string | number,
): string {
  return `https://api.dicebear.com/9.x/glass/svg?seed=${encodeURIComponent(String(seed))}`
}

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function businessSlug(name: string, id: string | number): string {
  return `${slugify(name) || 'negocio'}-${id}`
}

export function parseBusinessSlugId(slug: string): number | null {
  const match = slug.match(/(?:^|-)(\d+)$/)
  if (!match) return null
  const id = Number(match[1])
  return Number.isInteger(id) && id > 0 ? id : null
}

export function businessPath(b: { id: string | number; name: string }): string {
  return `/negocio/${businessSlug(b.name, b.id)}`
}
