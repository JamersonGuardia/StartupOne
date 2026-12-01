"use client";

export default function MetricasError({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <div className="card mx-auto max-w-lg p-8 text-center" role="alert">
      <h1 className="text-lg font-bold text-slate-900">
        Não foi possível carregar as métricas
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        O banco não respondeu ou devolveu um formato inesperado. Tente de novo em
        instantes.
      </p>
      <button
        type="button"
        onClick={() => unstable_retry()}
        className="mt-5 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
      >
        Tentar de novo
      </button>
    </div>
  );
}
