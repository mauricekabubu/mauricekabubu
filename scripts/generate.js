#!/usr/bin/env node
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const USERNAME = process.env.GH_USERNAME || process.env.GITHUB_REPOSITORY_OWNER;
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const LANGUAGES = [
  { name: 'HTML', color: '#e34c26' },
  { name: 'TypeScript', color: '#a855f7' },
  { name: 'Python', color: '#3572A5' },
  { name: 'CSS', color: '#ec4899' }
];
const FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

function escapeXml(value) {
  return String(value).replace(/[<>&'"]/g, (char) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;'
  })[char]);
}

async function githubJson(url) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'profile-readme-stats-generator'
  };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;

  const response = await fetch(url, { headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = body.message || response.statusText;
    throw new Error(`GitHub API ${response.status} for ${url}: ${detail}`);
  }
  return body;
}

async function getRepositories(username) {
  const repos = [];
  for (let page = 1; ; page += 1) {
    const url = new URL(`https://api.github.com/users/${encodeURIComponent(username)}/repos`);
    url.search = new URLSearchParams({ type: 'owner', per_page: '100', page: String(page) });
    const batch = await githubJson(url);
    if (!Array.isArray(batch)) throw new Error('GitHub returned an invalid repository list.');
    repos.push(...batch);
    if (batch.length < 100) return repos;
  }
}

async function getLanguageTotals(repos) {
  const totals = new Map();
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(6, repos.length) }, async () => {
    while (nextIndex < repos.length) {
      const repo = repos[nextIndex];
      nextIndex += 1;
      const url = `https://api.github.com/repos/${encodeURIComponent(repo.owner.login)}/${encodeURIComponent(repo.name)}/languages`;
      const languages = await githubJson(url);
      if (!languages || typeof languages !== 'object' || Array.isArray(languages)) {
        throw new Error(`GitHub returned invalid language data for ${repo.full_name}.`);
      }
      for (const [language, bytes] of Object.entries(languages)) {
        if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
          throw new Error(`GitHub returned invalid byte counts for ${repo.full_name}.`);
        }
        totals.set(language, (totals.get(language) || 0) + bytes);
      }
    }
  });
  await Promise.all(workers);
  return totals;
}

async function getSearchCount(query) {
  const url = new URL('https://api.github.com/search/issues');
  url.search = new URLSearchParams({ q: query, per_page: '1' });
  const result = await githubJson(url);
  if (!Number.isInteger(result.total_count) || result.incomplete_results) {
    throw new Error(`GitHub returned an incomplete count for search "${query}".`);
  }
  return result.total_count;
}

async function getCommitCount(username, startDate) {
  const url = new URL('https://api.github.com/search/commits');
  url.search = new URLSearchParams({
    q: `author:${username} committer-date:>=${startDate}`,
    per_page: '1'
  });
  const result = await githubJson(url);
  if (!Number.isInteger(result.total_count) || result.incomplete_results) {
    throw new Error('GitHub returned an incomplete commit count.');
  }
  return result.total_count;
}

function formatPercent(value) {
  return `${value >= 10 ? Math.round(value) : Number(value.toFixed(1))}%`;
}

function renderRadar(totals) {
  const width = 440;
  const height = 400;
  const cx = 220;
  const cy = 204;
  const maxRadius = 104;
  const maxValue = Math.max(...LANGUAGES.map(({ name }) => totals.get(name) || 0), 0);
  const values = LANGUAGES.map(({ name }) => totals.get(name) || 0);
  const points = values.map((value, index) => {
    const radius = maxValue ? maxRadius * Math.sqrt(value / maxValue) : 0;
    const angle = (-Math.PI / 2) + index * (Math.PI / 2);
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
  });
  const pointList = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const rings = [0.25, 0.5, 0.75, 1].map((scale) => {
    const coords = [0, 1, 2, 3].map((index) => {
      const angle = (-Math.PI / 2) + index * (Math.PI / 2);
      return `${(cx + Math.cos(angle) * maxRadius * scale).toFixed(1)},${(cy + Math.sin(angle) * maxRadius * scale).toFixed(1)}`;
    }).join(' ');
    return `<polygon points="${coords}" fill="none" stroke="#1f2a37" stroke-width="1"/>`;
  }).join('\n');
  const vertices = points.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="#1de9b6"/>`).join('\n');
  const labels = [
    `<text x="${cx}" y="78" text-anchor="middle" font-size="13" fill="#e6edf3">HTML</text>`,
    `<text x="342" y="${cy + 4}" text-anchor="start" font-size="13" fill="#e6edf3">TypeScript</text>`,
    `<text x="${cx}" y="332" text-anchor="middle" font-size="13" fill="#e6edf3">Python</text>`,
    `<text x="98" y="${cy + 4}" text-anchor="end" font-size="13" fill="#e6edf3">CSS</text>`
  ].join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT}">
<rect x="1" y="1" width="438" height="398" rx="14" fill="#0a0e14" stroke="#2dd4bf" stroke-width="1.5"/>
<text x="220" y="40" text-anchor="middle" font-size="18" font-weight="700" fill="#1de9b6">Language Radar</text>
${rings}
${[0, 1, 2, 3].map((index) => {
    const angle = (-Math.PI / 2) + index * (Math.PI / 2);
    return `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(angle) * maxRadius).toFixed(1)}" y2="${(cy + Math.sin(angle) * maxRadius).toFixed(1)}" stroke="#1f2a37"/>`;
  }).join('\n')}
<polygon points="${pointList}" fill="#1de9b6" fill-opacity="0.25" stroke="#1de9b6" stroke-width="2" stroke-linejoin="round"/>
${vertices}
${labels}
<text x="220" y="378" text-anchor="middle" font-size="11" fill="#8b949e">Code proportion per language, square-root scale</text>
</svg>
`;
}

function renderTopLanguages(totals, updated) {
  const width = 440;
  const height = 400;
  const allLanguages = [...totals.entries()]
    .filter(([, bytes]) => bytes > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([name, bytes]) => ({
      name,
      bytes,
      color: LANGUAGES.find((language) => language.name === name)?.color || '#8b949e'
    }));
  const entries = LANGUAGES.map(({ name, color }) => ({
    name,
    bytes: totals.get(name) || 0,
    color
  }));
  const totalBytes = allLanguages.reduce((sum, entry) => sum + entry.bytes, 0);
  let cursor = 28;
  const bar = allLanguages.map((entry) => {
    const segmentWidth = totalBytes ? 384 * entry.bytes / totalBytes : 0;
    const segment = `<rect x="${cursor.toFixed(1)}" y="68" width="${segmentWidth.toFixed(1)}" height="12" fill="${entry.color}"/>`;
    cursor += segmentWidth;
    return segment;
  }).join('\n');
  const rows = entries.map((entry, index) => {
    const y = 128 + index * 58;
    const percentage = totalBytes ? entry.bytes / totalBytes * 100 : 0;
    const percentLabel = formatPercent(percentage);
    const progressWidth = 384 * percentage / 100;
    return `<circle cx="33" cy="${y - 5}" r="5" fill="${entry.color}"/>
<text x="48" y="${y}" font-size="14" fill="#e6edf3">${escapeXml(entry.name)}</text>
<text x="412" y="${y}" text-anchor="end" font-size="14" font-weight="700" fill="#1de9b6">${percentLabel}</text>
<rect x="28" y="${y + 12}" width="384" height="5" rx="2.5" fill="#1b2330"/>
<rect x="28" y="${y + 12}" width="${progressWidth.toFixed(1)}" height="5" rx="2.5" fill="${entry.color}"/>`;
  }).join('\n');
  const empty = entries.length ? '' : '<text x="220" y="190" text-anchor="middle" font-size="13" fill="#8b949e">No language data available</text>';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT}">
<rect x="1" y="1" width="438" height="398" rx="14" fill="#0a0e14" stroke="#2dd4bf" stroke-width="1.5"/>
<text x="220" y="40" text-anchor="middle" font-size="18" font-weight="700" fill="#1de9b6">Top languages</text>
<clipPath id="bar"><rect x="28" y="68" width="384" height="12" rx="6"/></clipPath>
<g clip-path="url(#bar)">${bar}</g>
${rows}
${empty}
<text x="220" y="378" text-anchor="middle" font-size="11" fill="#8b949e">updated on ${escapeXml(updated)}</text>
</svg>
`;
}

function renderStats(stats) {
  const labels = [
    ['Repositories', stats.repositories],
    ['Commits in the last year', stats.commits],
    ['Pull requests', stats.pullRequests],
    ['Stars received', stats.stars]
  ];
  const columns = labels.map(([label, value], index) => {
    const x = 110 + index * 220;
    const divider = index ? `<line x1="${index * 220}" y1="26" x2="${index * 220}" y2="84" stroke="#2a3441"/>` : '';
    return `${divider}
<text x="${x}" y="42" text-anchor="middle" font-size="12" fill="#8b949e">${escapeXml(label)}</text>
<text x="${x}" y="84" text-anchor="middle" font-size="34" font-weight="700" fill="#1de9b6">${value}</text>`;
  }).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="880" height="110" viewBox="0 0 880 110" font-family="${FONT}">
<rect x="1" y="1" width="878" height="108" rx="14" fill="#0a0e14" stroke="#2dd4bf" stroke-width="1.5"/>
${columns}
</svg>
`;
}

async function main() {
  if (!USERNAME) throw new Error('Set GH_USERNAME or GITHUB_REPOSITORY_OWNER before running this script.');
  const date = new Date();
  const startDate = new Date(date);
  startDate.setUTCFullYear(startDate.getUTCFullYear() - 1);
  const updated = date.toISOString().slice(0, 10);
  const start = startDate.toISOString().slice(0, 10);

  const repos = await getRepositories(USERNAME);
  const [languageTotals, commits, pullRequests] = await Promise.all([
    getLanguageTotals(repos),
    getCommitCount(USERNAME, start),
    getSearchCount(`author:${USERNAME} type:pr`)
  ]);
  const stats = {
    repositories: repos.length,
    commits,
    pullRequests,
    stars: repos.reduce((sum, repo) => sum + (Number(repo.stargazers_count) || 0), 0)
  };

  await fs.mkdir(ASSETS, { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(ASSETS, 'radar.png'), renderRadar(languageTotals), 'utf8'),
    fs.writeFile(path.join(ASSETS, 'top-langs.webp'), renderTopLanguages(languageTotals, updated), 'utf8'),
    fs.writeFile(path.join(ASSETS, 'stats.svg'), renderStats(stats), 'utf8')
  ]);
  console.log(`Updated profile stats for ${USERNAME} on ${updated}.`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Unable to update profile stats: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { main, renderRadar, renderTopLanguages, renderStats };
