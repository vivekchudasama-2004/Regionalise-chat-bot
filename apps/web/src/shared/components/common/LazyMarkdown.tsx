'use client';

import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface LazyMarkdownProps {
  content: string;
  components?: Components;
  className?: string;
}

// react-markdown + remark-gfm live in this module so route bundles stay lean.
// Load it via next/dynamic (ssr: false) — see reports/admin/chat usages.
export default function LazyMarkdown({
  content,
  components,
  className,
}: LazyMarkdownProps) {
  const body = (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {content}
    </ReactMarkdown>
  );
  if (className) return <div className={className}>{body}</div>;
  return body;
}
