import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

function safeMarkdownUrl(url: string): string {
  const cleaned = defaultUrlTransform(url);
  if (!cleaned) return '';
  if (cleaned.startsWith('#') || cleaned.startsWith('/')) return cleaned;
  try {
    const parsed = new URL(cleaned);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function MathMarkdown({
  content,
  className = '',
  inverted = false,
}: {
  content: string;
  className?: string;
  inverted?: boolean;
}) {
  const toneClass = inverted
    ? 'markdown-inverted text-slate-100'
    : 'text-slate-800 dark:text-slate-200';
  return (
    <div className={`markdown-content text-[15px] ${toneClass} ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { trust: false, strict: 'ignore' }]]}
        urlTransform={safeMarkdownUrl}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
