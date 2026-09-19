'use client';

/* features/landing/components/ReleaseNotes/ReleaseNotes.tsx — release
 * rows. WHY (release-row pattern): editorial rows —
 * mono date, tag pill, title, desc, arrow link. Hairline dividers, no
 * cards. Copy and hrefs arrive via props. */

import { ArrowRight } from 'lucide-react';
import type { LabRelease } from '@/features/landing/model/model';
import './ReleaseNotes.css';

export default function ReleaseNotes({ items }: { items: LabRelease[] }) {
  return (
    <section className="releasenotes" id="releases" aria-labelledby="releases-title">
      <div className="releasenotes__inner">
        <p className="releasenotes__kicker">Release notes</p>
        <h2 id="releases-title" className="releasenotes__title">
          New lately
        </h2>
        <p className="releasenotes__lede">
          Small ships, written down. What changed and where to try it.
        </p>
        <ol className="releasenotes__list">
          {items.map((release) => (
            <li key={release.title} className="releasenotes__row">
              <p className="releasenotes__date">{release.date}</p>
              <p className="releasenotes__tag">{release.tag}</p>
              <div className="releasenotes__body">
                <h3 className="releasenotes__row-title">{release.title}</h3>
                <p className="releasenotes__desc">{release.desc}</p>
              </div>
              <a
                href={release.href}
                className="releasenotes__link"
                aria-label={`Read release notes: ${release.title}`}
              >
                <span className="releasenotes__link-text">Read notes</span>
                <ArrowRight className="releasenotes__link-icon" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
