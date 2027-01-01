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
    ? 'markdown-inverted !text-slate-100'
    : 'text-slate-800 dark:text-slate-200';
  return (
    <div className={`markdown-content text-[15px] ${toneClass} ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { trust: false, strict: 'ignore' }]]}
        urlTransform={safeMarkdownUrl}
        components={
          inverted
            ? {
                p: ({ children }) => <p className="!text-slate-100 leading-relaxed">{children}</p>,
                li: ({ children }) => <li className="!text-slate-100 leading-relaxed">{children}</li>,
                strong: ({ children }) => <strong className="!text-white font-semibold">{children}</strong>,
                em: ({ children }) => <em className="!text-emerald-200 italic">{children}</em>,
                h1: ({ children }) => <h1 className="!text-white">{children}</h1>,
                h2: ({ children }) => <h2 className="!text-white">{children}</h2>,
                h3: ({ children }) => <h3 className="!text-emerald-300">{children}</h3>,
                h4: ({ children }) => <h4 className="!text-emerald-200">{children}</h4>,
                code: ({ children }) => (
                  <code className="!text-emerald-200 !bg-white/15">{children}</code>
                ),
                blockquote: ({ children }) => (
                  <blockquote className="!text-slate-100">{children}</blockquote>
                ),
              }
            : undefined
        }
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
