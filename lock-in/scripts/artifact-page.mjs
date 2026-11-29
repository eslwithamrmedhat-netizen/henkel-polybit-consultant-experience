// Turns the single-file build into an Artifact page body: the publisher wraps it in its own
// <!doctype><html><head><body> skeleton, so we emit <title>, <style> and the body content only.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = readFileSync(path.join(root, 'dist-artifact/index.html'), 'utf8');
const head = html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>'));
const body = html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('</body>'));
const title = '<title>LOCK IN</title>';
const styles = head.match(/<style[\s\S]*?<\/style>/g) ?? [];
const scripts = head.match(/<script[\s\S]*?<\/script>/g) ?? [];
const out = [title, '<meta name="description" content="LOCK IN — 16-week hybrid build. Today has a mission. Execute it.">', ...styles, body.trim(), ...scripts].join('\n');
writeFileSync(path.join(root, 'dist-artifact/lock-in.html'), out);
console.log(`lock-in.html ${(out.length / 1024 / 1024).toFixed(2)} MB · ${styles.length} style · ${scripts.length} script`);
