import React from 'react';

type Props = {
  title: string;
  docPath: string;
};

type Block =
  | { type: 'h1' | 'h2' | 'h3'; text: string }
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] };

const slugify = (text: string) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-');

const parseBlocks = (markdown: string): Block[] => {
  const lines = markdown.split(/\r?\n/);
  const blocks: Block[] = [];
  let listItems: string[] = [];

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: 'ul', items: [...listItems] });
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }
    if (line.startsWith('# ')) {
      flushList();
      blocks.push({ type: 'h1', text: line.slice(2).trim() });
      continue;
    }
    if (line.startsWith('## ')) {
      flushList();
      blocks.push({ type: 'h2', text: line.slice(3).trim() });
      continue;
    }
    if (line.startsWith('### ')) {
      flushList();
      blocks.push({ type: 'h3', text: line.slice(4).trim() });
      continue;
    }
    if (line.startsWith('- ')) {
      listItems.push(line.slice(2).trim());
      continue;
    }
    flushList();
    blocks.push({ type: 'p', text: line });
  }

  flushList();
  return blocks;
};

const renderInline = (text: string): React.ReactNode[] => {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g).filter(Boolean);
  return parts.map((part, index) => {
    const match = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (!match) return <React.Fragment key={`${part}-${index}`}>{part}</React.Fragment>;
    const [, label, href] = match;
    return (
      <a
        key={`${label}-${index}`}
        href={href}
        target="_blank"
        rel="noreferrer"
        className="text-[#1A4D2E] underline hover:text-[#143d24]"
      >
        {label}
      </a>
    );
  });
};

const LegalDocumentPage: React.FC<Props> = ({ title, docPath }) => {
  const [content, setContent] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(docPath, { cache: 'no-store' });
        if (!response.ok) {
          throw new Error(`Failed to load ${docPath}`);
        }
        const text = await response.text();
        if (!active) return;
        setContent(text);
      } catch (e) {
        if (!active) return;
        setError('Unable to load this legal document right now. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [docPath]);

  const blocks = React.useMemo(() => parseBlocks(content), [content]);

  return (
    <div className="min-h-screen bg-[#F8F5F2] text-[#1A4D2E]">
      <div className="max-w-4xl mx-auto px-6 py-12">
        <h1 className="font-serif text-4xl mb-8">{title}</h1>
        {loading && <p className="font-mono text-sm opacity-70">Loading document...</p>}
        {error && <p className="text-red-600 font-medium">{error}</p>}
        {!loading && !error && (
          <article className="bg-white border border-[#1A4D2E]/10 rounded-2xl p-8 space-y-4">
            {blocks.map((block, index) => {
              if (block.type === 'h1') {
                const id = slugify(block.text);
                return (
                  <h1 id={id} key={`${id}-${index}`} className="font-serif text-3xl mt-4 first:mt-0">
                    {block.text}
                  </h1>
                );
              }
              if (block.type === 'h2') {
                const id = slugify(block.text);
                return (
                  <h2 id={id} key={`${id}-${index}`} className="font-serif text-2xl mt-6">
                    {block.text}
                  </h2>
                );
              }
              if (block.type === 'h3') {
                const id = slugify(block.text);
                return (
                  <h3 id={id} key={`${id}-${index}`} className="font-semibold text-lg mt-4">
                    {block.text}
                  </h3>
                );
              }
              if (block.type === 'ul') {
                return (
                  <ul key={`ul-${index}`} className="list-disc pl-6 space-y-2">
                    {block.items.map((item, itemIndex) => (
                      <li key={`${item}-${itemIndex}`} className="leading-relaxed">
                        {renderInline(item)}
                      </li>
                    ))}
                  </ul>
                );
              }
              return (
                <p key={`p-${index}`} className="leading-relaxed text-[#1A4D2E]/90">
                  {renderInline(block.text)}
                </p>
              );
            })}
          </article>
        )}
      </div>
    </div>
  );
};

export default LegalDocumentPage;
