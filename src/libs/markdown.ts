import MarkdownIt from 'markdown-it';

// html:false escapes raw tags; markdown-it's default link validation blocks javascript: URLs.
const md = new MarkdownIt({ html: false, linkify: true });
md.renderer.rules.link_open = (tokens, i, options, _env, self) => {
  tokens[i].attrSet('rel', 'nofollow ugc noopener');
  return self.renderToken(tokens, i, options);
};

export const renderMarkdown = (source: string) => md.render(source || '');
