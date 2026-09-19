"use client";

import React from 'react';
import dynamic from 'next/dynamic';

import ChartRenderer, { type LegacyChartData } from './ChartRenderer';

interface MessageRendererProps {
    content: string;
}

// Parse markdown content and render with charts support
const MessageRenderer: React.FC<MessageRendererProps> = ({ content }) => {
    // Split content by chart code blocks
    const parts = parseContent(content);

    return (
        <div className="message-content space-y-3 max-w-full break-words">
            {parts.map((part, index) => {
                if (part.type === 'chart' && isChartData(part.data)) {
                    return <ChartRenderer key={index} data={part.data} />;
                }
                if (part.type === 'chart') {
                    return <MarkdownText key={index} text={part.content || ''} />;
                }
                return <MarkdownText key={index} text={part.content || ''} />;
            })}
        </div>
    );
};

// Narrow an unknown backend payload to the ChartData shape ChartRenderer
// expects. Non-conforming payloads fall back to text rendering at the call site.
function isChartData(value: unknown): value is
    | {
          type: 'bar' | 'line' | 'pie';
          title?: string;
          data: { name: string; value: number }[];
      }
    | LegacyChartData {
    if (typeof value !== 'object' || value === null) return false;
    const v = value as Record<string, unknown>;
    if (
        (v.type === 'bar' || v.type === 'line' || v.type === 'pie') &&
        Array.isArray(v.data)
    ) {
        return true;
    }
    // Legacy Chart.js-style payload ({ labels, datasets }) — ChartRenderer
    // normalises this shape internally.
    return Array.isArray(v.labels) && Array.isArray(v.datasets);
}

// Parse content to extract chart blocks and regular text
// Chart payloads are backend JSON (unknown shape until validated at render).
function parseContent(content: string): Array<{ type: 'text' | 'chart'; content?: string; data?: unknown }> {
    const parts: Array<{ type: 'text' | 'chart'; content?: string; data?: unknown }> = [];

    // Regex to match ```chart ... ``` or ```json ... ``` blocks
    const blockRegex = /```(chart|json)\s*([\s\S]*?)```/g;

    let lastIndex = 0;
    let match;

    while ((match = blockRegex.exec(content)) !== null) {
        // Add text before the block
        if (match.index > lastIndex) {
            const textContent = content.slice(lastIndex, match.index).trim();
            if (textContent) {
                parts.push({ type: 'text', content: textContent });
            }
        }

        const blockType = match[1];
        const blockContent = match[2].trim();

        // Try to parse the JSON content
        try {
            const jsonContent = JSON.parse(blockContent);

            // Check if it's a chart definition
            // Either specifically ```chart``` block OR ```json``` block with type:"chart"
            if (blockType === 'chart' || (blockType === 'json' && jsonContent.type === 'chart')) {
                if (jsonContent.data) {
                    parts.push({ type: 'chart', data: jsonContent });
                } else {
                    // Fallback for valid JSON but invalid chart structure
                    parts.push({ type: 'text', content: '```' + blockType + '\n' + blockContent + '\n```' });
                }
            } else {
                // Regular JSON block, render as text
                parts.push({ type: 'text', content: '```' + blockType + '\n' + blockContent + '\n```' });
            }
        } catch {
            // JSON parse error, show as code block
            parts.push({ type: 'text', content: '```' + blockType + '\n' + blockContent + '\n```' });
        }

        lastIndex = match.index + match[0].length;
    }

    // Add remaining text after last chart block
    if (lastIndex < content.length) {
        const textContent = content.slice(lastIndex).trim();
        if (textContent) {
            parts.push({ type: 'text', content: textContent });
        }
    }

    // If no parts found, return the whole content as text
    if (parts.length === 0 && content.trim()) {
        parts.push({ type: 'text', content: content });
    }

    return parts;
}

// react-markdown + remark-gfm are ~110KB. Most chat messages are plain text, so
// the renderer is split: only content that actually looks like markdown pays
// for the parser. Presumptive test covers the formats the model emits.
const LOOKS_LIKE_MARKDOWN = /(^|\n)\s*(?:#{1,6}\s|[-*+]\s|\d+\.\s|>\s|\|)|\*\*|__|`|\[.+\]\(.+\)/;

const LazyMarkdown = dynamic(() => import('@/components/ui/LazyMarkdown'), {
    ssr: false,
    loading: () => <span>{''}</span>,
});

// Markdown rendered safely via react-markdown (no dangerouslySetInnerHTML).
const MarkdownText: React.FC<{ text: string }> = ({ text }) => {
    // Plain text short-circuit: keeps the parser out of the common path.
    if (!LOOKS_LIKE_MARKDOWN.test(text)) {
        return <span className="whitespace-pre-wrap break-words">{text}</span>;
    }

    return (
        <div
            className="prose prose-invert prose-sm max-w-none break-words
                       prose-headings:text-white prose-headings:font-semibold prose-headings:mt-4 prose-headings:mb-2
                       prose-p:text-slate-300 prose-p:leading-relaxed
                       prose-strong:text-white prose-strong:font-semibold
                       prose-ul:text-slate-300 prose-ol:text-slate-300
                       prose-li:marker:text-teal-400
                       prose-code:text-teal-300 prose-code:bg-slate-800/50 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded
                       prose-pre:bg-slate-800/50 prose-pre:border prose-pre:border-white/10"
        >
            <LazyMarkdown
                content={text}
                components={{
                    table: ({ children }) => (
                        <div className="overflow-x-auto my-4 rounded-xl border border-white/10 bg-white/5">
                            <table className="w-full text-sm text-left">{children}</table>
                        </div>
                    ),
                    thead: ({ children }) => <thead className="bg-white/5">{children}</thead>,
                    tbody: ({ children }) => <tbody className="divide-y divide-white/5">{children}</tbody>,
                    th: ({ children }) => (
                        <th className="px-4 py-3 border-b border-white/10 bg-white/5 font-semibold text-white normal-case tracking-normal text-xs whitespace-nowrap">
                            {children}
                        </th>
                    ),
                    td: ({ children }) => (
                        <td className="px-4 py-3 border-b border-white/5 text-slate-300 whitespace-nowrap">{children}</td>
                    ),
                }}
            />
        </div>
    );
};

export default MessageRenderer;
