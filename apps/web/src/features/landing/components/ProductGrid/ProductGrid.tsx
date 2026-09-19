'use client';

/* features/landing/components/ProductGrid/ProductGrid.tsx — lab product grid.
 * WHY (product-wall pattern): four products as a quiet 2x2 grid on
 * paper — icon tile, name, tagline, desc, mono meta, real link. No cards
 * with shadows; hairline borders only. Copy and hrefs arrive via props. */

import { ArrowUpRight } from 'lucide-react';
import type { LabProduct } from '@/features/landing/model/model';
import './ProductGrid.css';

export default function ProductGrid({ items }: { items: LabProduct[] }) {
  return (
    <section className="productgrid" id="products" aria-labelledby="products-title">
      <div className="productgrid__inner">
        <p className="productgrid__kicker">The products</p>
        <h2 id="products-title" className="productgrid__title">
          One workspace for every health question
        </h2>
        <p className="productgrid__lede">
          Four tools behind one quiet surface. Pick the one that matches what
          you need right now.
        </p>
        <ul className="productgrid__grid">
          {items.map((item, i) => (
            <li key={item.name} className="productgrid__cell">
              <span
                className="productgrid__index"
                aria-hidden="true"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="productgrid__icon" aria-hidden="true">
                <item.icon className="productgrid__icon-glyph" strokeWidth={1.75} />
              </span>
              <h3 className="productgrid__name">{item.name}</h3>
              <p className="productgrid__tagline">{item.tagline}</p>
              <p className="productgrid__desc">{item.desc}</p>
              <p className="productgrid__meta">{item.meta}</p>
              <a href={item.href} className="productgrid__link" aria-label={`Open ${item.name}`}>
                Open {item.name}
                <ArrowUpRight className="productgrid__link-icon" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
