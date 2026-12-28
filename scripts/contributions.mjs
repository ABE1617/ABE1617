// Draws the last year of contributions as an isometric city of cubes.
// Usage: GITHUB_TOKEN=... node scripts/contributions.mjs <login> <outDir>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [login, out] = process.argv.slice(2);
const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
  totalContributions weeks{contributionDays{date contributionCount weekday}}}}}}`;
const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'contributions-svg' },
  body: JSON.stringify({ query, variables: { login } }),
});
const json = await res.json();
if (!json.data?.user) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(json.errors ?? json)}`);

const cal = json.data.user.contributionsCollection.contributionCalendar;
const days = cal.weeks.flatMap((w, x) => w.contributionDays.map((d) => ({ ...d, x, y: d.weekday })));
const active = days.filter((d) => d.contributionCount > 0).length;
const peak = days.reduce((a, d) => (d.contributionCount > a.contributionCount ? d : a));
let run = 0;
const streak = days.reduce((best, d) => Math.max(best, (run = d.contributionCount ? run + 1 : 0)), 0);

const font = readFileSync(new URL('./host-grotesk.woff2', import.meta.url)).toString('base64');
const num = (n) => n.toLocaleString('en-US');
const month = (iso, o) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });

const W = 1200, H = 560;
const DX = 17.2, DY = 6.6; // one week along the street
const EX = -13.5, EY = 9.4; // one weekday across it
const OX = 150, OY = 118;
const GAP = 0.86;
const TOP = 150; // tallest tower, px

const themes = {
  dark: { ink: '#ffffff', dim: '#8b98b8', empty: '#1b2338', ramp: ['#2a42c4', '#3a57f2', '#5a74ff', '#9fb0ff'], side: ['#1b2c8c', '#2438b0', '#2b45dc', '#3a57ff'], peak: '#ffffff' },
  light: { ink: '#0b0d1c', dim: '#5b6478', empty: '#e6e9f3', ramp: ['#c3ccff', '#8d9dff', '#5670ff', '#2f4be0'], side: ['#95a4fb', '#6278f5', '#3a55ea', '#2036bd'], peak: '#0b0d1c' },
};

const shade = (hex, k) =>
  '#' + [1, 3, 5].map((i) => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');

function render(t) {
  const max = peak.contributionCount || 1;
  const height = (n) => (n ? 7 + (TOP - 7) * (n / max) ** 0.62 : 0);
  const level = (n) => (n >= max * 0.3 ? 3 : n >= max * 0.12 ? 2 : n >= max * 0.03 ? 1 : 0);
  const f = (n) => +n.toFixed(1);
  const cubes = [...days]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((d) => {
      const n = d.contributionCount, h = height(n);
      const x = OX + d.x * DX + d.y * EX, y = OY + d.x * DY + d.y * EY;
      const ax = DX * GAP, ay = DY * GAP, bx = EX * GAP, by = EY * GAP;
      const top = `M0 0l${f(ax)} ${f(ay)} ${f(bx)} ${f(by)} ${f(-ax)} ${f(-ay)}z`;
      if (!n) return `<path transform="translate(${f(x)} ${f(y)})" d="${top}" fill="${t.empty}"/>`;
      const c = d === peak ? t.peak : t.ramp[level(n)];
      const side = t.side[d === peak ? 3 : level(n)];
      const left = `M${f(bx)} ${f(by)}l${f(ax)} ${f(ay)}v${f(h)}l${f(-ax)} ${f(-ay)}z`;
      const right = `M${f(ax)} ${f(ay)}l${f(bx)} ${f(by)}v${f(h)}l${f(-bx)} ${f(-by)}z`;
      const delay = f(d.x * 0.028 + d.y * 0.03);
      // The tower slides up from behind its own footprint.
      return `<g transform="translate(${f(x)} ${f(y - h)})"><title>${d.date}: ${n}</title><g class="c" style="--h:${f(h)}px;animation-delay:${delay}s">` +
        `<path d="${left}" fill="${side}"/><path d="${right}" fill="${shade(side, 0.7)}"/><path d="${top}" fill="${c}"/></g></g>`;
    }).join('');

  let last = '';
  const months = cal.weeks.map((w, x) => {
    const m = month(w.contributionDays[0].date, { month: 'short' });
    if (m === last || x > 50) return '';
    const first = last === ''; last = m;
    if (first) return '';
    const px = OX + x * DX + 7 * EX - 4, py = OY + x * DY + 7 * EY + 20;
    return `<text class="m" x="${f(px)}" y="${f(py)}">${m}</text>`;
  }).join('');

  const stat = (x, v, l) => `<g transform="translate(${x} 0)"><text class="n" y="0">${v}</text><text class="l" y="26">${l}</text></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${num(cal.totalContributions)} contributions in the last year">
<style>@font-face{font-family:HG;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:300 800}
text{font-family:HG,-apple-system,'Segoe UI',sans-serif;fill:${t.ink}}
.big{font-size:92px;font-weight:650;letter-spacing:-.045em}.sub{font-size:22px;fill:${t.dim}}
.n{font-size:34px;font-weight:600;letter-spacing:-.03em}.l{font-size:17px;fill:${t.dim}}.m{font-size:14px;fill:${t.dim}}
.c{animation:up .9s cubic-bezier(.2,.9,.25,1.12) both}
@keyframes up{from{transform:translateY(var(--h)) scaleY(.02);opacity:0}30%{opacity:1}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.c{animation:none}}</style>
${cubes}${months}
<g transform="translate(1160 92)" text-anchor="end"><text class="big">${num(cal.totalContributions)}</text><text class="sub" y="36">contributions in the last year</text></g>
<g transform="translate(40 500)">${stat(0, num(active), 'active days')}${stat(150, `${streak} days`, 'longest streak')}${stat(320, num(peak.contributionCount), `on ${month(peak.date, { month: 'long', day: 'numeric' })}, the best day`)}</g>
</svg>`;
}

mkdirSync(out, { recursive: true });
for (const [name, t] of Object.entries(themes)) writeFileSync(`${out}/contributions-${name}.svg`, render(t));
console.log(`${cal.totalContributions} contributions, ${active} active days, streak ${streak}, peak ${peak.contributionCount}`);
