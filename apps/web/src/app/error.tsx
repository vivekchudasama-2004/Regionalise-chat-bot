"use client";

// WHY project-standards §9 + vercel-nextjs-standards: per-segment error
// boundary with recovery action — never a blank screen or raw stack leak.
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main role="alert" className="mx-auto max-w-xl px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm opacity-70">
        {process.env.NODE_ENV === "development" ? error.message : "Please try again. If the problem continues, contact support."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 inline-flex min-h-[44px] items-center rounded-lg px-5 font-medium"
      >
        Try again
      </button>
    </main>
  );
}
