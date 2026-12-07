// Builds card/stats.svg: a pie chart of the languages in my repos.
// White background, JetBrains Mono throughout, smileys from gaknippel.com.
// Run: GITHUB_TOKEN=... node card/make-card.mjs   (the GitHub Action does this daily)
import { readFileSync, writeFileSync } from 'node:fs';

const USER = 'gaknippel';
const dir = new URL('./', import.meta.url);
const b64 = (f) => readFileSync(new URL(f, dir)).toString('base64');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN is not set');

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    query: `query($login: String!) { user(login: $login) {
      repositories(ownerAffiliations: OWNER, isFork: false, first: 100) {
        nodes { languages(first: 10, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name } } } }
      } } }`,
    variables: { login: USER },
  }),
});
const json = await res.json();
if (!res.ok || json.errors) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(json.errors ?? json)}`);
const user = json.data.user;

// --- languages ---
const bytes = {};
for (const repo of user.repositories.nodes)
  for (const e of repo.languages.edges) bytes[e.node.name] = (bytes[e.node.name] ?? 0) + e.size;
const totalBytes = Object.values(bytes).reduce((a, b) => a + b, 0) || 1;
const langs = Object.entries(bytes)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 6)
  .map(([name, size]) => ({ name: name.toLowerCase(), pct: (size / totalBytes) * 100 }));

// Slices in a fixed, colorblind-checked hue order; whatever is left over is a gray "other".
const SLICE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];
const FACES = ['grin', 'tongue', 'smug', 'happy', 'cat', 'dizzy'];
langs.forEach((l, i) => Object.assign(l, { color: SLICE[i], face: FACES[i] }));
const rest = 100 - langs.reduce((n, l) => n + l.pct, 0);
if (rest >= 0.1) langs.push({ name: 'other', pct: rest, color: '#c4c4c4' });

// --- layout ---
const W = 900, PAD = 40;
const face = (name, x, y, size, delay) =>
  `<g transform="translate(${x} ${y})"><image class="pop" style="animation-delay:${delay}s" href="data:image/png;base64,${b64(`face-${name}.png`)}" width="${size}" height="${size}"/></g>`;

// Languages: pie on the left, legend on the right.
const LY = 128;
const R = 92, CX = PAD + R, CY = LY + 24 + R;
let angle = -Math.PI / 2;
const pt = (a) => `${(CX + R * Math.cos(a)).toFixed(2)} ${(CY + R * Math.sin(a)).toFixed(2)}`;
const slices = langs
  .map((l) => {
    const sweep = (l.pct / 100) * Math.PI * 2, a0 = angle;
    angle += sweep;
    const title = `<title>${esc(l.name)}: ${l.pct.toFixed(1)}%</title>`;
    if (sweep >= Math.PI * 2 - 1e-6) return `<circle cx="${CX}" cy="${CY}" r="${R}" fill="${l.color}">${title}</circle>`;
    return `<path d="M${CX} ${CY} L${pt(a0)} A${R} ${R} 0 ${sweep > Math.PI ? 1 : 0} 1 ${pt(angle)} Z" fill="${l.color}" stroke="#fff" stroke-width="2" stroke-linejoin="round">${title}</path>`;
  })
  .join('');

const LEG_X = PAD + R * 2 + 56, LEG_W = (W - PAD - LEG_X - 32) / 2, ROWS = Math.ceil(langs.length / 2);
const legend = langs
  .map((l, i) => {
    const x = LEG_X + Math.floor(i / ROWS) * (LEG_W + 32), y = LY + 16 + (i % ROWS) * 48;
    const mark = l.face
      ? face(l.face, x, y, 34, 0.3 + i * (2 / 12))
      : `<circle cx="${x + 17}" cy="${y + 17}" r="13" fill="none" stroke="#c4c4c4" stroke-width="2"/>`;
    return `
  ${mark}
  <rect x="${x + 46}" y="${y + 11}" width="12" height="12" rx="2" fill="${l.color}"/>
  <text x="${x + 66}" y="${y + 22}" class="lang">${esc(l.name)}</text>
  <text x="${x + LEG_W}" y="${y + 22}" class="dim" text-anchor="end">${l.pct.toFixed(1)}%</text>`;
  })
  .join('');
const H = Math.ceil(Math.max(CY + R, LY + 16 + ROWS * 48) + 32);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${USER}'s most used languages">
<style>
  @font-face { font-family: 'JetBrains Mono'; font-weight: 100 800; src: url(data:font/woff2;base64,${b64('jetbrains-mono.woff2')}) format('woff2'); }
  text { font-family: 'JetBrains Mono', monospace; fill: #000; }
  .title { font-size: 28px; font-weight: 700; }
  .label { font-size: 16px; font-weight: 700; }
  .lang { font-size: 17px; font-weight: 600; }
  .dim { font-size: 14px; fill: #737373; }
  /* The home page's smiley pop: shoots up thin, lands flat, rebounds. 12fps, each pose held. */
  @keyframes pop {
    0% { transform: scale(0, 0); }
    11.1% { transform: translateY(-8%) scale(0.35, 1.55) rotate(4deg); }
    22.2% { transform: translateY(-34%) scale(0.75, 1.3) rotate(-10deg); }
    33.3% { transform: translateY(-38%) scale(1.05, 0.95) rotate(-6deg); }
    44.4% { transform: translateY(0) scale(1.4, 0.6) rotate(5deg); }
    55.5% { transform: translateY(-14%) scale(0.82, 1.22) rotate(-4deg); }
    66.6% { transform: translateY(0) scale(1.14, 0.86) rotate(2deg); }
    77.7% { transform: translateY(-3%) scale(0.96, 1.05) rotate(-1deg); }
    88.8%, 100% { transform: none; }
  }
  .pop { animation: pop 0.75s steps(1, end) both; transform-box: fill-box; transform-origin: 50% 100%; }
  @media (prefers-reduced-motion: reduce) { .pop { animation: none; } }
</style>
<rect width="${W}" height="${H}" fill="#fff"/>

${face('grin', PAD, 30, 44, 0.1)}
<text x="${PAD + 58}" y="62" class="title">${USER}</text>

<text x="${PAD}" y="${LY}" class="label">languages</text>
${slices}
${legend}
</svg>
`;

writeFileSync(new URL('stats.svg', dir), svg);
console.log(`wrote card/stats.svg (${(svg.length / 1024).toFixed(0)} KB): ${langs.map((l) => l.name).join(', ')}`);
