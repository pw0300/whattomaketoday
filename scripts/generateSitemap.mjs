import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const baseUrl = (process.env.VITE_PUBLIC_URL || 'https://tadkasync.web.app').replace(/\/+$/, '');
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const blogPostsPath = path.resolve(scriptDir, '../data/blogPosts.ts');
const sitemapPath = path.resolve(scriptDir, '../public/sitemap.xml');

const content = await readFile(blogPostsPath, 'utf8');
const slugs = Array.from(content.matchAll(/slug:\s*'([^']+)'/g), match => match[1]);
const routes = ['/', '/blog', ...slugs.map(slug => `/blog/${slug}`)];
const urls = routes.map(route => `${baseUrl}${route}`);

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n')}\n` +
    `</urlset>\n`;

await writeFile(sitemapPath, xml, 'utf8');
console.log(`Sitemap updated with ${urls.length} URLs.`);
