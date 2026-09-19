'use client';

/* features/landing/components/TickerStrip/TickerStrip.tsx — proof ticker.
 * WHY (stat-strip logic, static): a night band of real capabilities in mono,
 * separated by slashes. No invented numbers, no fake logos — every item maps
 * to a shipped feature. Static by motion budget (no marquee); horizontally
 * scrollable on 375px without breaking page layout. */

import './TickerStrip.css';

const ITEMS = [
  'chat',
  'reports',
  'hospitals',
  'outbreaks',
  '9 languages',
  'pdf + photo ocr',
  'voice input',
  'dpdp consent',
  'export + delete',
  '24/7',
];

export default function TickerStrip() {
  return (
    <div className="tickerstrip" role="note" aria-label="What Health AI does">
      <div className="tickerstrip__inner">
        {ITEMS.map((item, i) => (
          <span key={item} className="tickerstrip__item">
            {i > 0 && (
              <span className="tickerstrip__sep" aria-hidden="true">
                /
              </span>
            )}
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
