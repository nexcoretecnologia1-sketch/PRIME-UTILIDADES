import Link from "next/link";

export function LinkUnavailable() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="card max-w-sm p-6 text-center">
        <h1 className="text-lg font-bold">Link indisponível</h1>
        <p className="mt-2 text-sm text-slate-600">Este link expirou ou não está mais ativo. Fale com seu vendedor.</p>
        <Link href="/" className="btn-primary mt-4">
          Ver catálogo
        </Link>
      </div>
    </main>
  );
}
