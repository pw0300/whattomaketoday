import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const distDir = join(process.cwd(), 'dist');
const assetsDir = join(distDir, 'assets');

if (!existsSync(distDir)) {
  console.error('[BundleCheck] dist/ not found. Run `npm run build` first.');
  process.exit(1);
}

const banned = [
  { name: 'require()', regex: /\brequire\(/ },
  { name: 'eval()', regex: /\beval\(/ },
  { name: 'new Function()', regex: /new Function\(/ }
];

const getFiles = (dir) => {
  const entries = readdirSync(dir);
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      files.push(...getFiles(full));
    } else if (entry.endsWith('.js')) {
      files.push(full);
    }
  }
  return files;
};

const scanDirs = existsSync(assetsDir) ? [assetsDir] : [distDir];
const files = scanDirs.flatMap(getFiles);

const violations = [];
for (const file of files) {
  const content = readFileSync(file, 'utf8');
  for (const rule of banned) {
    if (rule.regex.test(content)) {
      if (rule.name === 'require()') {
        const globalRegex = new RegExp(rule.regex, 'g');
        const matches = [...content.matchAll(globalRegex)];

        let valid = true;
        for (const m of matches) {
          const start = m.index;
          const end = Math.min(content.length, start + 50);
          const snippet = content.substring(start, end);

          // Exception: @emotion/* feature detection is safe (try-catch wrapped in vendor bundle)
          // Allow checks for both cache, is-prop-valid, etc.
          if (snippet.includes('require("@emotion/') || snippet.includes("require('@emotion/")) {
            continue;
          }

          console.error(`[BundleCheck] Violation context: ...${snippet}...`);
          valid = false;
          break;
        }

        if (valid) continue;
      }

      violations.push({ file, rule: rule.name });
    }
  }
}

if (violations.length > 0) {
  console.error('[BundleCheck] Forbidden patterns found:');
  violations.forEach(v => console.error(`- ${v.rule} in ${v.file}`));
  process.exit(1);
}

console.log('[BundleCheck] OK');
