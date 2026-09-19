import Link from "next/link";

// WHY project-standards §9: catch-all 404 with recovery CTA — no dead ends.
export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm opacity-70">
        The page you are looking for does not exist or was moved.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-[44px] items-center rounded-lg px-5 font-medium"
      >
        Go home
      </Link>
    </main>
  );
}
