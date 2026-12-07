#!/usr/bin/env node
/* Builds assets/banner.svg. If assets/banner-bg.jpg exists it is embedded as
 * base64 (GitHub blocks external requests); otherwise a grayscale swirl
 * placeholder is drawn. Edit CONFIG, then run: node scripts/build-banner.js */
const fs = require('fs');
const path = require('path');

const CONFIG = {
  title: 'MAURICE KABUBU',
  subtitle: 'Software Developer · Backend Engineer · AI Builder',
  country: 'Kenya'
};
const FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
const W = 1200, H = 300;
const dir = path.join(__dirname, '..', 'assets');
const bgFile = ['banner-bg.jpg', 'banner-bg.jpeg', 'banner-bg.png'].map(f => path.join(dir, f)).find(fs.existsSync);

let bg;
if (bgFile) {
  const mime = bgFile.endsWith('png') ? 'image/png' : 'image/jpeg';
  const b64 = fs.readFileSync(bgFile).toString('base64');
  bg = `<image href="data:${mime};base64,${b64}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" style="filter:grayscale(1)"/>`;
} else {
  let swirls = '';
  for (let i = 0; i < 14; i++) {
    const r = 18 + i * 17, y = 70 + Math.sin(i) * 10;
    swirls += `<path d="M ${300 - r} ${y} a ${r} ${r * 0.55} 0 1 1 ${r * 1.4} ${r * 0.5} a ${r * 0.6} ${r * 0.3} 0 0 0 ${-r * 0.6} ${-r * 0.2}" fill="none" stroke="#9aa0a6" stroke-opacity="${(0.55 - i * 0.03).toFixed(2)}" stroke-width="2"/>`;
    swirls += `<path d="M 0 ${40 + i * 18} Q 300 ${i * 14} 600 ${60 + i * 16} T 1200 ${30 + i * 15}" fill="none" stroke="#7d848c" stroke-opacity="0.22" stroke-width="2"/>`;
  }
  bg = `<rect width="${W}" height="${H}" fill="#0b0d10"/>${swirls}
<polygon points="0,300 0,190 30,190 30,150 45,150 45,120 55,100 65,120 65,150 90,150 90,175 120,175 120,140 135,140 135,110 145,90 155,110 155,140 180,140 180,200 230,200 230,300" fill="#050607"/>`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}">
<clipPath id="r"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14"/></clipPath>
<g clip-path="url(#r)">
${bg}
<rect width="${W}" height="${H}" fill="#000" fill-opacity="0.35"/>
</g>
<text x="830" y="140" text-anchor="middle" font-size="48" font-weight="700" letter-spacing="3" fill="#ffffff">${CONFIG.title}</text>
<text x="830" y="182" text-anchor="middle" font-size="17" fill="#1de9b6">${CONFIG.subtitle}</text>
<text x="830" y="218" text-anchor="middle" font-size="14" fill="#ffffff">${CONFIG.country}</text>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="none" stroke="#d0d7de" stroke-opacity="0.6" stroke-width="1"/>
</svg>
`;
fs.writeFileSync(path.join(dir, 'banner.svg'), svg);
console.log('Wrote assets/banner.svg' + (bgFile ? ` (embedded ${path.basename(bgFile)})` : ' (placeholder background)'));
