
const fs = require('fs');
const path = require('path');

const bundlePath = process.argv[2];
if (!bundlePath) {
    console.error("Usage: node debugBundle.js <path-to-bundle>");
    process.exit(1);
}

const content = fs.readFileSync(bundlePath, 'utf8');
const regex = /\brequire\(/g;
let match;

while ((match = regex.exec(content)) !== null) {
    const start = Math.max(0, match.index - 50);
    const end = Math.min(content.length, match.index + 100);
    console.log(`Found at ${match.index}:`);
    console.log(content.substring(start, end));
    console.log("-----------------------------------");
}
