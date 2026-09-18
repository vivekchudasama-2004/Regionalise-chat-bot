'use client';

/* features/landing/components/OrbitalHealth/OrbitalHealth.tsx — the ONE bold
 * moment on the landing page. Everything else stays quiet (DECISIONS.md).
 * Motion: slow orbital drift only, skipped under prefers-reduced-motion. */

import { MessageCircle, FileSearch, MapPin, HeartPulse } from 'lucide-react';
import './OrbitalHealth.css';

export default function OrbitalHealth() {
  return (
    <div
      className="orbital"
      role="img"
      aria-label="Health assistant status: all systems normal. Chat, reports, and care finder connected."
    >
      {/* rings */}
      <div className="orbital__ring" />
      <div className="orbital__ring orbital__ring--mid" />
      <div className="orbital__ring orbital__ring--inner" />

      {/* orbit A — chat */}
      <div className="orbital__spin orbital__spin--a">
        <span className="orbital__node orbital__node--primary">
          <MessageCircle className="lab-icon" aria-hidden="true" />
        </span>
      </div>

      {/* orbit B — reports + finder */}
      <div className="orbital__spin orbital__spin--b">
        <span className="orbital__node orbital__node--top">
          <FileSearch className="lab-icon lab-icon--sm" aria-hidden="true" />
        </span>
        <span className="orbital__node orbital__node--bottom">
          <MapPin className="lab-icon lab-icon--sm" aria-hidden="true" />
        </span>
      </div>

      {/* core */}
      <div className="orbital__core">
        <HeartPulse className="orbital__core-icon" strokeWidth={1.75} aria-hidden="true" />
      </div>
    </div>
  );
}
