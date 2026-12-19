import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';

/**
 * 日报 Markdown 白名单：只留标题 / 段落 / 列表 / 强调 / 链接 / 引用 / 表格 / 代码等排版元素，
 * 链接仅允许 http(s)、mailto 与相对路径/锚点；脚本、iframe、style、图片、表单等一律剔除。
 * 这是数据 lane 做 Markdown 转义之外的第二层防线。
 */
const dailySanitizeSchema = {
  ...defaultSchema,
  tagNames: [
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'br',
    'hr',
    'ul',
    'ol',
    'li',
    'strong',
    'em',
    'del',
    'code',
    'pre',
    'blockquote',
    'a',
    'table',
    'thead',
    'tbody',
    'tfoot',
    'tr',
    'th',
    'td',
  ],
  attributes: {
    ...defaultSchema.attributes,
    a: ['href', 'title'],
    code: [['className', /^language-./]],
    th: ['align'],
    td: ['align'],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto'],
  },
  strip: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'select', 'button'],
};

/** 把 `## 今日概要` 及其段落打上标记，方便日报页用更突出的导语样式渲染 */
function rehypeDailyOverview() {
  return (tree) => {
    const children = tree.children;
    if (!Array.isArray(children)) return;
    for (let index = 0; index < children.length; index++) {
      const node = children[index];
      if (node.type !== 'element' || node.tagName !== 'h2') continue;
      const text = extractText(node).trim();
      if (text !== '今日概要') continue;
      node.properties = { ...(node.properties ?? {}), className: ['daily-overview-label'] };
      for (let cursor = index + 1; cursor < children.length; cursor++) {
        const sibling = children[cursor];
        if (sibling.type !== 'element') continue;
        if (/^h[1-6]$/.test(sibling.tagName)) break;
        if (sibling.tagName === 'p') {
          sibling.properties = {
            ...(sibling.properties ?? {}),
            className: [...(sibling.properties?.className ?? []), 'daily-overview-text'],
          };
        }
      }
    }
  };
}

function extractText(node) {
  if (node.type === 'text') return node.value ?? '';
  if (!Array.isArray(node.children)) return '';
  return node.children.map(extractText).join('');
}

/**
 * 日报 Markdown 里的站外链接统一加 target="_blank" + rel="noopener noreferrer"，
 * 由白名单过滤之后再执行，避免被 rehype-sanitize 剥掉属性。
 */
function rehypeDailyExternalLinks() {
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'element' && node.tagName === 'a') {
      const href = typeof node.properties?.href === 'string' ? node.properties.href.trim() : '';
      if (/^https?:\/\//i.test(href)) {
        node.properties = {
          ...(node.properties ?? {}),
          target: '_blank',
          rel: ['noopener', 'noreferrer'],
        };
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) visit(child);
    }
  };
  return (tree) => visit(tree);
}

// 静态站点：构建时读取 data/latest.json，无服务端、无数据库
// 部署到 GitHub Pages 子路径时通过 SITE_URL / BASE_PATH 环境变量注入
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'ignore',
  integrations: [react()],
  markdown: {
    rehypePlugins: [[rehypeSanitize, dailySanitizeSchema], rehypeDailyExternalLinks, rehypeDailyOverview],
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
