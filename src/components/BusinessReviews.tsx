import React, { useCallback, useEffect, useState } from 'react';
import { Star, Flag, Send, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import type { BusinessReviewsData } from '@/types';

interface BusinessReviewsProps {
  businessId: number;
}

function Stars({
  value,
  onSelect,
  size = 'w-5 h-5',
}: {
  value: number;
  onSelect?: (n: number) => void;
  size?: string;
}) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onSelect}
          onClick={() => onSelect?.(n)}
          className={onSelect ? 'cursor-pointer' : 'cursor-default'}
          aria-label={`${n} estrellas`}
        >
          <Star
            className={`${size} ${
              n <= value
                ? 'text-yellow-500 fill-yellow-500'
                : 'text-gray-300'
            }`}
          />
        </button>
      ))}
    </div>
  );
}

export const BusinessReviews: React.FC<BusinessReviewsProps> = ({
  businessId,
}) => {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [data, setData] = useState<BusinessReviewsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportDone, setReportDone] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/businesses/${businessId}/reviews`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('error');
      const json = (await res.json()) as BusinessReviewsData;
      setData(json);
      if (json.myReview) {
        setRating(json.myReview.rating);
        setComment(json.myReview.comment ?? '');
      }
      setReportDone(json.reported);
    } catch {
      setError('No se pudieron cargar las opiniones.');
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitReview = async () => {
    if (rating < 1 || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch(`/api/businesses/${businessId}/reviews`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, comment: comment || null }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Error al guardar');
      }
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 3000);
      await load();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Error al guardar');
    } finally {
      setSubmitting(false);
    }
  };

  const submitReport = async () => {
    if (reportReason.trim().length < 5 || reporting) return;
    setReporting(true);
    try {
      const res = await fetch(`/api/businesses/${businessId}/report`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reportReason }),
      });
      if (!res.ok) throw new Error('error');
      setReportDone(true);
      setShowReport(false);
      setReportReason('');
    } catch {
      setSubmitError('No se pudo enviar la denuncia. Inténtalo de nuevo.');
    } finally {
      setReporting(false);
    }
  };

  if (loading || authLoading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="mt-8 border-t border-gray-200 pt-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold text-gray-900">
          Opiniones{data && data.count > 0 ? ` (${data.count})` : ''}
        </h3>
        {data && data.average !== null && (
          <div className="flex items-center gap-1.5">
            <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
            <span className="font-semibold text-gray-800">
              {data.average.toFixed(1)}
            </span>
          </div>
        )}
      </div>

      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}

      {/* Formulario de valoración */}
      {isAuthenticated ? (
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
          <p className="text-sm font-semibold text-gray-800 mb-2">
            {data?.myReview ? 'Tu valoración' : 'Valora este negocio'}
          </p>
          <div className="mb-3">
            <Stars value={rating} onSelect={setRating} />
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Cuéntanos tu experiencia (opcional)"
            maxLength={1000}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 mb-3"
          />
          {submitError && (
            <p className="text-xs text-red-600 mb-2">{submitError}</p>
          )}
          <div className="flex items-center gap-3">
            <button
              onClick={() => void submitReview()}
              disabled={rating < 1 || submitting}
              className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {data?.myReview ? 'Actualizar' : 'Enviar valoración'}
            </button>
            {submitted && (
              <span className="text-sm text-green-600 font-medium">
                ¡Gracias por tu opinión!
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
          <p className="text-sm text-gray-700 mb-3">
            Iniciar sesión con Google para calificar y dejar un comentario.
          </p>
          <GoogleSignInButton />
        </div>
      )}

      {/* Denuncia */}
      {isAuthenticated && (
        <div className="mb-6">
          {reportDone ? (
            <p className="text-sm text-gray-500 flex items-center gap-1.5">
              <Flag className="w-4 h-4" />
              Ya reportaste este negocio. Gracias por avisarnos.
            </p>
          ) : showReport ? (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4">
              <p className="text-sm font-semibold text-red-900 mb-2">
                ¿Por qué denuncias este negocio?
              </p>
              <textarea
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Ej: negocio cerrado, información incorrecta, contenido inapropiado..."
                maxLength={1000}
                rows={3}
                className="w-full px-3 py-2 border border-red-300 rounded-lg text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-red-500 mb-3"
              />
              <div className="flex items-center gap-3">
                <button
                  onClick={() => void submitReport()}
                  disabled={reportReason.trim().length < 5 || reporting}
                  className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {reporting ? 'Enviando...' : 'Enviar denuncia'}
                </button>
                <button
                  onClick={() => setShowReport(false)}
                  className="text-sm text-gray-600 hover:text-gray-900"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowReport(true)}
              className="text-sm text-gray-500 hover:text-red-600 flex items-center gap-1.5 transition-colors"
            >
              <Flag className="w-4 h-4" />
              Denunciar este negocio
            </button>
          )}
        </div>
      )}

      {/* Lista de opiniones */}
      {data && data.reviews.length > 0 ? (
        <ul className="space-y-4">
          {data.reviews.map((r) => (
            <li
              key={r.id}
              className="border-b border-gray-100 pb-4 last:border-0"
            >
              <div className="flex items-center gap-3 mb-1.5">
                {r.user.avatarUrl ? (
                  <img
                    src={r.user.avatarUrl}
                    alt={r.user.name}
                    className="w-8 h-8 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-sm">
                    {r.user.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">
                    {r.user.name}
                  </p>
                  <p className="text-xs text-gray-500">
                    {new Date(r.createdAt).toLocaleDateString('es-PE', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <Stars value={r.rating} size="w-3.5 h-3.5" />
              </div>
              {r.comment && (
                <p className="text-sm text-gray-700 leading-relaxed pl-11">
                  {r.comment}
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-500">
          Aún no hay opiniones. ¡Sé el primero en opinar!
        </p>
      )}
    </div>
  );
};
