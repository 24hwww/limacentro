import { Link, createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { lazy, Suspense, useEffect, useState } from 'react'
import { db } from '@/lib/db'
import {
  safeHttpUrl,
  safeJsonLd,
  businessSlug,
  businessAvatarUrl,
  parseBusinessSlugId,
} from '@/lib/utils'
import { BusinessReviews } from '@/components/BusinessReviews'
import { Phone, Globe, Navigation, MapPin, Loader2 } from 'lucide-react'
import type { Business } from '@/types'

// El mapa solo se carga en el cliente (MapLibre necesita DOM/WebGL)
const MapBoard = lazy(() => import('@/components/MapBoard'))

// VITE_* se inyecta en build y funciona tanto en SSR como en el cliente
const SITE_URL = import.meta.env.VITE_SITE_URL || 'https://limacentro.com'
const DEFAULT_IMAGE = 'https://picsum.photos/seed/limacentro/1200/630'

const getBusiness = createServerFn({ method: 'GET' })
  .validator((id: unknown) => {
    const n = Number(id)
    if (!Number.isInteger(n) || n <= 0) throw notFound()
    return n
  })
  .handler(async ({ data: id }) => {
    const b = await db.business.findUnique({ where: { id } })
    if (!b) return null
    return {
      id: b.id,
      name: b.name,
      category: b.category,
      district: b.district,
      address: b.address,
      description: b.description || 'Negocio registrado en LimaCentro.',
      phone: b.phone,
      website: safeHttpUrl(b.website),
      rating: b.rating ? Number(b.rating) : null,
      lat: Number(b.lat),
      lng: Number(b.lng),
      imageUrl: safeHttpUrl(b.imageUrl),
      updatedAt: b.updatedAt.toISOString(),
    }
  })

type BusinessData = NonNullable<Awaited<ReturnType<typeof getBusiness>>>

export const Route = createFileRoute('/negocio/$slug')({
  loader: async ({ params }) => {
    const id = parseBusinessSlugId(params.slug)
    if (!id) throw notFound()
    const business = await getBusiness({ data: id })
    if (!business) throw notFound()
    const canonical = businessSlug(business.name, business.id)
    if (params.slug !== canonical) {
      throw redirect({
        to: '/negocio/$slug',
        params: { slug: canonical },
        statusCode: 301,
      })
    }
    return business
  },
  head: ({ loaderData: b }) => {
    if (!b) return {}
    const canonicalUrl = `${SITE_URL}/negocio/${businessSlug(b.name, b.id)}`
    const title = `${b.name} en ${b.district}, Lima | LimaCentro`
    const description =
      `${b.name}. ${b.category} en ${b.district}. ${b.description}`.slice(0, 155)
    const imageUrl = b.imageUrl || DEFAULT_IMAGE

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'LocalBusiness',
          name: b.name,
          description: b.description,
          image: imageUrl,
          url: canonicalUrl,
          telephone: b.phone || undefined,
          address: {
            '@type': 'PostalAddress',
            streetAddress: b.address,
            addressLocality: b.district,
            addressRegion: 'Lima',
            addressCountry: 'PE',
          },
          geo: {
            '@type': 'GeoCoordinates',
            latitude: b.lat,
            longitude: b.lng,
          },
          aggregateRating: b.rating
            ? {
                '@type': 'AggregateRating',
                ratingValue: b.rating,
                bestRating: 5,
                worstRating: 1,
                ratingCount: 1,
              }
            : undefined,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'LimaCentro',
              item: SITE_URL,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: b.name,
              item: canonicalUrl,
            },
          ],
        },
      ],
    }

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { name: 'keywords', content: `${b.name}, ${b.category}, ${b.district}, Lima, negocios` },
        { property: 'og:type', content: 'website' },
        { property: 'og:locale', content: 'es_PE' },
        { property: 'og:site_name', content: 'LimaCentro' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: canonicalUrl },
        { property: 'og:image', content: imageUrl },
        { property: 'og:image:alt', content: b.name },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
        { name: 'twitter:image', content: imageUrl },
      ],
      links: [{ rel: 'canonical', href: canonicalUrl }],
      scripts: [
        {
          type: 'application/ld+json',
          // safeJsonLd escapa "<" para evitar XSS vía datos de negocio
          children: safeJsonLd(jsonLd),
        },
      ],
    }
  },
  notFoundComponent: () => (
    <main className="min-h-screen bg-gray-100 flex items-center justify-center p-6">
      <div className="bg-white rounded-xl p-8 shadow-sm text-center">
        <h1 className="text-xl font-bold text-gray-900">
          Negocio no encontrado
        </h1>
        <Link
          to="/"
          className="mt-4 inline-block text-sm text-blue-700 hover:underline"
        >
          Volver a LimaCentro
        </Link>
      </div>
    </main>
  ),
  component: BusinessSeoPage,
})

const GOOGLE_DIRS_URL = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
const WAZE_URL = (lat: number, lng: number) =>
  `https://www.waze.com/ul?ll=${lat},${lng}&navigate=yes`

function BusinessSeoPage() {
  const business = Route.useLoaderData() as BusinessData
  const website = safeHttpUrl(business.website)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const mapBusiness: Business = {
    id: business.id,
    name: business.name,
    category: business.category,
    district: business.district,
    address: business.address,
    description: business.description,
    phone: business.phone ?? '',
    website: business.website ?? '',
    rating: business.rating ?? 5,
    lat: business.lat,
    lng: business.lng,
  }

  return (
    <main className="min-h-screen bg-gray-100">
      <section className="mx-auto max-w-3xl p-6 md:p-10">
        <Link to="/" className="text-sm text-blue-700 hover:underline">
          Volver a LimaCentro
        </Link>
        <article className="mt-4 rounded-xl bg-white p-6 shadow-sm">
          <div className="flex items-start gap-4">
            <img
              src={businessAvatarUrl(business.category, business.name)}
              alt={`Avatar de ${business.name}`}
              className="w-20 h-20 rounded-xl bg-gray-100 object-cover flex-shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-gray-900">{business.name}</h1>
              <p className="mt-1 text-sm uppercase tracking-wide text-blue-700">
                {business.category}
              </p>
              <p className="mt-1 flex items-center text-sm text-gray-600">
                <MapPin className="w-4 h-4 mr-1 flex-shrink-0" />
                {business.address}, {business.district}, Lima
              </p>
            </div>
          </div>
          <p className="mt-5 text-gray-800">{business.description}</p>

          <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
            {business.phone && (
              <a
                href={`https://wa.me/${business.phone.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 bg-green-50 text-green-800 py-3 rounded-xl font-semibold text-sm hover:bg-green-100 transition-colors border border-green-300"
              >
                <Phone className="w-4 h-4" />
                WhatsApp
              </a>
            )}
            {website && (
              <a
                href={website}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 bg-blue-50 text-blue-800 py-3 rounded-xl font-semibold text-sm hover:bg-blue-100 transition-colors border border-blue-300"
              >
                <Globe className="w-4 h-4" />
                Sitio Web
              </a>
            )}
            <a
              href={GOOGLE_DIRS_URL(business.lat, business.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 bg-gray-900 text-white py-3 rounded-xl font-semibold text-sm hover:bg-gray-800 transition-colors"
            >
              <Navigation className="w-4 h-4" />
              Google Maps
            </a>
            <a
              href={WAZE_URL(business.lat, business.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 bg-sky-600 text-white py-3 rounded-xl font-semibold text-sm hover:bg-sky-700 transition-colors"
            >
              <Navigation className="w-4 h-4" />
              Waze
            </a>
          </div>
          {business.phone && (
            <a
              href={`tel:${business.phone.replace(/[^0-9+]/g, '')}`}
              className="mt-3 inline-block text-sm text-green-700 hover:underline"
            >
              {business.phone}
            </a>
          )}
        </article>

        <div className="mt-4 rounded-xl bg-white p-4 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900 mb-3">Ubicación</h2>
          <div className="h-72 md:h-96 rounded-lg overflow-hidden border border-gray-200">
            {mounted ? (
              <Suspense
                fallback={
                  <div className="w-full h-full bg-gray-100 flex items-center justify-center text-gray-500">
                    <Loader2 className="w-6 h-6 animate-spin" />
                  </div>
                }
              >
                <MapBoard
                  center={{ lat: business.lat, lng: business.lng }}
                  businesses={[mapBusiness]}
                  onMarkerClick={() => {}}
                  onMapBackgroundClick={() => {}}
                />
              </Suspense>
            ) : (
              <div className="w-full h-full bg-gray-100" />
            )}
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-white p-6 shadow-sm">
          <BusinessReviews businessId={Number(business.id)} />
        </div>
      </section>
    </main>
  )
}
