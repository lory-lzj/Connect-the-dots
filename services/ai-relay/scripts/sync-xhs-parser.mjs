import { readFileSync, writeFileSync } from 'node:fs';
const source = new URL('../../../mcp/xiaohongshu/page-extract.js', import.meta.url);
const target = new URL('../src/xhs-page-script.txt', import.meta.url);
writeFileSync(target, readFileSync(source));
