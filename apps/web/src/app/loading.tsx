import Skeleton from "@/components/ui/Skeleton";

// WHY project-standards §9 + vercel-nextjs-standards: per-segment streaming
// fallback so navigation never shows a blank screen.
export default function Loading() {
  return (
    <main aria-busy="true" aria-label="Loading">
      <Skeleton lines={6} />
    </main>
  );
}
