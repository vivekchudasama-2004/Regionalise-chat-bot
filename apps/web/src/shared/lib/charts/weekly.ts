// Pure helper: deterministic-free mock series for sparkline placeholders.
// Kept in a dependency-free module so pages can import it WITHOUT pulling
// recharts (via Sparkline) into their initial bundle.
export function generateWeeklyData(baseValue: number, variance: number = 0.3): number[] {
  return Array.from({ length: 7 }, (_, i) => {
    const randomFactor = 1 + (Math.random() - 0.5) * variance;
    const trendFactor = 1 + i * 0.05; // Slight upward trend
    return Math.round(baseValue * randomFactor * trendFactor);
  });
}
