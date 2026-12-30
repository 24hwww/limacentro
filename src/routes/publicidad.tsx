import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft, Mail } from 'lucide-react'

export const Route = createFileRoute('/publicidad')({
  head: () => ({
    meta: [
      { title: 'Publicidad | LimaCentro' },
      {
        name: 'description',
        content:
          'Anuncia tu negocio en LimaCentro y llega a más clientes en Lima, Perú.',
      },
    ],
  }),
  component: Publicidad,
})

const EMAIL = '24hwww+limacentro@gmail.com'

function Publicidad() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <Link
          to="/"
          className="inline-flex items-center text-blue-600 hover:text-blue-800 mb-6"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Volver al inicio
        </Link>

        <div className="bg-white rounded-lg shadow-md p-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-6">
            Publicidad en LimaCentro
          </h1>

          <div className="prose max-w-none text-gray-600">
            <p className="mb-4">
              ¿Quieres que más personas en Lima conozcan tu negocio? LimaCentro
              es el directorio comercial de la ciudad: miles de visitantes
              buscan cada día restaurantes, tiendas, servicios y profesionales
              en su distrito.
            </p>
            <p className="mb-4">
              Ya sea para dar a conocer un negocio nuevo, lanzar una promoción
              o destacar tu ficha entre la competencia, podemos ayudarte a
              impulsar tu presencia en la web.
            </p>
            <p className="mb-4">
              Para conocer nuestras opciones de publicidad y precios, escríbenos
              a{' '}
              <a
                href={`mailto:${EMAIL}`}
                className="text-blue-600 hover:text-blue-800 underline"
              >
                {EMAIL}
              </a>{' '}
              contando brevemente sobre tu negocio y qué te gustaría lograr.
              Te responderemos a la brevedad.
            </p>

            <a
              href={`mailto:${EMAIL}?subject=Publicidad%20en%20LimaCentro`}
              className="inline-flex items-center gap-2 mt-4 px-5 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Mail className="w-4 h-4" />
              Escríbenos por correo
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
