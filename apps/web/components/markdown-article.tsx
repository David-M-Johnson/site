import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize from "rehype-sanitize";

type MarkdownArticleProps = {
  title: string;
  content: string;
  sourcePath?: string;
};

export function MarkdownArticle({ title, content, sourcePath }: MarkdownArticleProps) {
  return (
    <article className="mx-auto w-full max-w-5xl px-3 py-2 md:px-4">
      <header className="mb-8 border-b border-border/70 pb-5">
        <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">{title}</h1>
        {sourcePath ? (
          <p className="mt-3 inline-flex px-1 py-1 text-xs text-muted">
            Source: {sourcePath}
          </p>
        ) : null}
      </header>
      <div className="prose prose-lg mx-auto max-w-[78ch] text-text prose-headings:text-text prose-headings:scroll-mt-24 prose-a:text-text prose-a:underline prose-a:decoration-accent prose-strong:text-text prose-blockquote:border-l-accent-2 prose-blockquote:bg-surface-2 prose-blockquote:px-4 prose-blockquote:py-2 prose-code:rounded prose-code:bg-surface-2 prose-code:px-1 prose-code:py-0.5 prose-code:text-text prose-pre:rounded-lg prose-pre:border prose-pre:border-border prose-pre:bg-surface-2 prose-hr:border-border">
        <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
          {content}
        </ReactMarkdown>
      </div>
    </article>
  );
}
