import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js/lib/common';

export interface Heading {
  level: number;
  text: string;
  slug: string;
  // zero-based
  line: number;
  parent?: Heading;
  children: Heading[];
}

type Env = { resolveImage: (src: string) => string; headings: Heading[] };

const md = new MarkdownIt({ html: true, linkify: true });
const esc = md.utils.escapeHtml;

md.core.ruler.push('source_lines_and_headings', state => {
  const env = state.env as Env;
  const used = new Set<string>();
  const stack: Heading[] = [];
  state.tokens.forEach((token, i) => {
    if (token.map && token.nesting >= 0 && token.type !== 'inline') {
      token.attrSet('data-line', String(token.map[0]));
    }
    if (token.type !== 'heading_open') return;
    const text = (state.tokens[i + 1].children ?? [])
      .map(t => (t.type === 'text' || t.type === 'code_inline' || t.type === 'image' ? t.content : t.type === 'softbreak' ? ' ' : ''))
      .join('').trim();
    const base = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-') || 'section';
    let slug = base;
    for (let n = 1; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    token.attrSet('id', slug);

    const heading: Heading = { level: Number(token.tag.slice(1)), text: text || '—', slug, line: token.map![0], children: [] };
    while (stack.length && stack[stack.length - 1].level >= heading.level) stack.pop();
    heading.parent = stack[stack.length - 1];
    (heading.parent?.children ?? env.headings).push(heading);
    stack.push(heading);
  });
});

md.core.ruler.after('inline', 'task_lists', state => {
  state.tokens.forEach((token, i) => {
    if (token.type !== 'inline' || state.tokens[i - 2]?.type !== 'list_item_open') return;
    const first = token.children?.[0];
    const match = first?.type === 'text' && /^\[([ xX])\]\s+/.exec(first.content);
    if (!match) return;
    first.content = first.content.slice(match[0].length);
    const box = new state.Token('html_inline', '', 0);
    box.content = `<input type="checkbox" disabled${match[1] === ' ' ? '' : ' checked'}> `;
    token.children!.unshift(box);
    state.tokens[i - 2].attrJoin('class', 'task');
  });
});

md.renderer.rules.fence = (tokens, idx) => {
  const token = tokens[idx];
  const lang = token.info.trim().split(/[\s{,]/)[0].toLowerCase();
  const line = token.attrGet('data-line') ?? '0';
  if (lang === 'mermaid') {
    return `<div class="mermaid-block" data-line="${line}"><pre>${esc(token.content)}</pre></div>\n`;
  }
  const code = hljs.getLanguage(lang) ? hljs.highlight(token.content, { language: lang, ignoreIllegals: true }).value : esc(token.content);
  return `<pre data-line="${line}"${lang ? ` data-lang="${esc(lang)}"` : ''}><code>${code}</code></pre>\n`;
};

md.renderer.rules.table_open = (tokens, idx, options, _env, self) => `<div class="table-wrap">${self.renderToken(tokens, idx, options)}`;
md.renderer.rules.table_close = () => '</table></div>\n';

const defaultImage = md.renderer.rules.image!;
md.renderer.rules.image = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet('src', (env as Env).resolveImage(String(tokens[idx].attrGet('src') ?? '')));
  return defaultImage(tokens, idx, options, env, self);
};

const rawHtml = (html: string, env: Env) =>
  html.replace(/(<img\b[^>]*?\ssrc\s*=\s*)(["'])(.*?)\2/gi, (_m, head: string, q: string, src: string) => `${head}${q}${esc(env.resolveImage(src))}${q}`);
md.renderer.rules.html_block = (tokens, idx, _o, env) => rawHtml(tokens[idx].content, env as Env);
md.renderer.rules.html_inline = (tokens, idx, _o, env) => rawHtml(tokens[idx].content, env as Env);

// blank front matter, keep line numbers
const body = (source: string) =>
  source.replace(/^\uFEFF/, '').replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?=\r?\n|$)/, m => m.replace(/[^\n]/g, ''));

export function render(source: string, resolveImage: (src: string) => string = s => s): { html: string; headings: Heading[] } {
  const env: Env = { resolveImage, headings: [] };
  return { html: md.render(body(source), env), headings: env.headings };
}

// visible text, with the data-line of its element
export function textBlocks(source: string): { line: number; text: string }[] {
  const blocks: { line: number; text: string }[] = [];
  let line = 0;
  for (const token of md.parse(body(source), { resolveImage: (s: string) => s, headings: [] } satisfies Env)) {
    if (token.map && token.nesting >= 0) line = token.map[0];
    let text = '';
    if (token.type === 'inline') {
      for (const t of token.children ?? []) text += t.type === 'text' || t.type === 'code_inline' ? t.content : /break$/.test(t.type) ? '\n' : '';
    } else if (token.type === 'fence' || token.type === 'code_block') {
      text = token.content;
    } else if (token.type === 'html_block') {
      text = md.utils.unescapeAll(token.content.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<[^>]*>/gi, ''));
    }
    if (text.trim()) blocks.push({ line, text });
  }
  return blocks;
}
