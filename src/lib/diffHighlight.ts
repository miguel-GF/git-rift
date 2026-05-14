import hljs from 'highlight.js/lib/core';
import typescript  from 'highlight.js/lib/languages/typescript';
import javascript  from 'highlight.js/lib/languages/javascript';
import python      from 'highlight.js/lib/languages/python';
import rust        from 'highlight.js/lib/languages/rust';
import go          from 'highlight.js/lib/languages/go';
import css         from 'highlight.js/lib/languages/css';
import xml         from 'highlight.js/lib/languages/xml';   // html, svg, svelte, vue
import json        from 'highlight.js/lib/languages/json';
import bash        from 'highlight.js/lib/languages/bash';
import yaml        from 'highlight.js/lib/languages/yaml';
import markdown    from 'highlight.js/lib/languages/markdown';
import sql         from 'highlight.js/lib/languages/sql';
import cpp         from 'highlight.js/lib/languages/cpp';
import java        from 'highlight.js/lib/languages/java';
import kotlin      from 'highlight.js/lib/languages/kotlin';
import ruby        from 'highlight.js/lib/languages/ruby';
import php         from 'highlight.js/lib/languages/php';
import ini         from 'highlight.js/lib/languages/ini';   // toml, ini
import swift       from 'highlight.js/lib/languages/swift';
import csharp      from 'highlight.js/lib/languages/csharp';
import dart        from 'highlight.js/lib/languages/dart';

hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('python',     python);
hljs.registerLanguage('rust',       rust);
hljs.registerLanguage('go',         go);
hljs.registerLanguage('css',        css);
hljs.registerLanguage('xml',        xml);
hljs.registerLanguage('json',       json);
hljs.registerLanguage('bash',       bash);
hljs.registerLanguage('yaml',       yaml);
hljs.registerLanguage('markdown',   markdown);
hljs.registerLanguage('sql',        sql);
hljs.registerLanguage('cpp',        cpp);
hljs.registerLanguage('java',       java);
hljs.registerLanguage('kotlin',     kotlin);
hljs.registerLanguage('ruby',       ruby);
hljs.registerLanguage('php',        php);
hljs.registerLanguage('ini',        ini);
hljs.registerLanguage('swift',      swift);
hljs.registerLanguage('csharp',     csharp);
hljs.registerLanguage('dart',       dart);

const EXT_MAP: Record<string, string> = {
  ts: 'typescript', tsx: 'typescript',
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  py: 'python',
  rs: 'rust',
  go: 'go',
  css: 'css', scss: 'css', less: 'css',
  html: 'xml', htm: 'xml', xml: 'xml', svg: 'xml', vue: 'xml', svelte: 'xml',
  json: 'json', jsonc: 'json',
  sh: 'bash', bash: 'bash', zsh: 'bash',
  yml: 'yaml', yaml: 'yaml',
  md: 'markdown', mdx: 'markdown',
  sql: 'sql',
  c: 'cpp', h: 'cpp', cpp: 'cpp', cc: 'cpp', hpp: 'cpp',
  java: 'java',
  kt: 'kotlin', kts: 'kotlin',
  rb: 'ruby',
  php: 'php',
  toml: 'ini', ini: 'ini', cfg: 'ini',
  swift: 'swift',
  cs: 'csharp',
  dart: 'dart',
};

export function langFromFilename(filename: string): string | null {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  return EXT_MAP[ext] ?? null;
}

export function hlight(content: string, lang: string | null): string {
  if (!lang) return escHtml(content);
  try {
    return hljs.highlight(content, { language: lang, ignoreIllegals: true }).value;
  } catch {
    return escHtml(content);
  }
}

export function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
