/* Minimal, safe Markdown to HTML renderer (no external deps, XSS-proof). */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inline(s: string): string {
  return s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noreferrer">$1</a>',
    );
}

export function mdToHtml(src: string): string {
  const text = escapeHtml(src ?? '');
  const blocks: string[] = [];
  const fenceRe = /```([\w+-]*)\n?([\s\S]*?)(?:```|$)/g;
  const out = text.replace(fenceRe, (_m, lang: string, code: string) => {
    const langLabel = (lang || 'code').trim().toLowerCase();
    const safeLang = langLabel.replace(/[^a-z0-9+#-]/g, '').slice(0, 24) || 'code';
    const inner = code.replace(/\n$/, '');
    blocks.push(
      '<div class="nx-codeblock"><div class="nx-codeblock-head"><span class="nx-codeblock-lang">' +
        (safeLang === 'code' ? 'code' : safeLang) +
        '</span><button type="button" class="nx-codeblock-copy" data-copy-code>Копировать</button></div><pre><code>' +
        inner +
        '</code></pre></div>',
    );
    return '@@BLOCK' + (blocks.length - 1) + '@@';
  });

  const lines = out.split('\n');
  const html: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  let quote = false;

  const closeList = () => {
    if (list) {
      html.push('</' + list + '>');
      list = null;
    }
  };
  const closeQuote = () => {
    if (quote) {
      html.push('</blockquote>');
      quote = false;
    }
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const blockMatch = line.match(/^@@BLOCK(\d+)@@$/);
    if (blockMatch) {
      closeList();
      closeQuote();
      html.push(blocks[Number(blockMatch[1])]);
      continue;
    }
    if (!line.trim()) {
      closeList();
      closeQuote();
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      closeList();
      closeQuote();
      const lvl = h[1].length;
      html.push('<h' + lvl + '>' + inline(h[2]) + '</h' + lvl + '>');
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      closeQuote();
      if (list !== 'ul') {
        closeList();
        html.push('<ul>');
        list = 'ul';
      }
      html.push('<li>' + inline(line.replace(/^\s*[-*+]\s+/, '')) + '</li>');
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      closeQuote();
      if (list !== 'ol') {
        closeList();
        html.push('<ol>');
        list = 'ol';
      }
      html.push('<li>' + inline(line.replace(/^\s*\d+\.\s+/, '')) + '</li>');
      continue;
    }
    if (/^&gt;\s?/.test(line)) {
      closeList();
      if (!quote) {
        html.push('<blockquote>');
        quote = true;
      }
      html.push(inline(line.replace(/^&gt;\s?/, '')));
      continue;
    }
    if (/^---+$/.test(line.trim())) {
      closeList();
      closeQuote();
      html.push('<hr/>');
      continue;
    }
    closeList();
    closeQuote();
    html.push('<p>' + inline(line) + '</p>');
  }
  closeList();
  closeQuote();
  return html.join('');
}
