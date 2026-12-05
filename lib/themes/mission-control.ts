import { createHash } from "crypto";
import type { RadarData } from "../github";

const W = 820;
const H = 420;
const CX = 190;
const CY = 210;
const R = 160;
const PX = 430;

const STYLE = `<style>
.sweep{transform-origin:190px 210px;animation:spin 4s linear infinite}
@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
.ping{transform-origin:center;transform-box:fill-box;animation:ping 2.4s ease-out infinite}
@keyframes ping{0%{transform:scale(1);opacity:0.9}100%{transform:scale(5);opacity:0}}
.blink{animation:blink 1s steps(1) infinite}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}
.head{font-family:monospace;font-size:15px;fill:#6fd3ff;letter-spacing:2px}
.big{font-family:monospace;font-size:30px;fill:#ff7a00}
.small{font-family:monospace;font-size:12px;fill:#8aa3b8}
.tag{font-family:monospace;font-size:11px}
.line{font-family:monospace;font-size:13px;fill:#d8e6f2}
.foot{font-family:monospace;font-size:11px;fill:#8aa3b8}
</style>`;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The same key always lands in the same spot; more commits sit further out.
function place(key: string, strength: number): [number, number] {
  const n = parseInt(createHash("md5").update(key).digest("hex").slice(0, 8), 16);
  const angle = ((n % 360) * Math.PI) / 180;
  const radius = 40 + Math.min(strength, 10) * 9 + (Math.floor(n / 360) % 10);
  return [CX + radius * Math.cos(angle), CY + radius * Math.sin(angle)];
}

export function renderMissionControl(d: RadarData): string {
  const ranked = [...d.pushes].sort((a, b) => b.commits - a.commits);
  const out: string[] = [];

  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  out.push(STYLE);
  out.push(`<rect width="${W}" height="${H}" rx="10" fill="#070b10"/>`);
  out.push(`<circle cx="${CX}" cy="${CY}" r="${R}" fill="#0c141d" stroke="#1f3446" stroke-width="2"/>`);
  out.push(`<circle cx="${CX}" cy="${CY}" r="53" fill="none" stroke="#1f3446"/>`);
  out.push(`<circle cx="${CX}" cy="${CY}" r="107" fill="none" stroke="#1f3446"/>`);
  out.push(`<line x1="${CX - R}" y1="${CY}" x2="${CX + R}" y2="${CY}" stroke="#1f3446"/>`);
  out.push(`<line x1="${CX}" y1="${CY - R}" x2="${CX}" y2="${CY + R}" stroke="#1f3446"/>`);

  // Sweep wedge, rotated by the CSS animation.
  const edgeX = CX + R * Math.cos((-50 * Math.PI) / 180);
  const edgeY = CY + R * Math.sin((-50 * Math.PI) / 180);
  out.push(
    `<g class="sweep"><path d="M${CX},${CY} L${CX + R},${CY} A${R},${R} 0 0 0 ${edgeX.toFixed(1)},${edgeY.toFixed(1)} Z" fill="rgba(46,224,107,0.28)"/></g>`
  );

  // Blips: green for pushes, yellow for new repos.
  const blips: { x: number; y: number; label: string; color: string }[] = [];
  for (const { repo, commits } of ranked.slice(0, 8)) {
    const [x, y] = place(repo, commits);
    blips.push({ x, y, label: `${repo} +${commits}`, color: "#2ee06b" });
  }
  for (const repo of d.newRepos.slice(0, 4)) {
    const [x, y] = place("new:" + repo, 1);
    blips.push({ x, y, label: `NEW ${repo}`, color: "#ffd23f" });
  }

  if (blips.length === 0) {
    out.push(`<text x="${CX}" y="${CY}" text-anchor="middle" class="blink small">NO SIGNAL · 24H</text>`);
  }
  blips.forEach((b, i) => {
    const delay = ((i * 0.7) % 2.4).toFixed(1);
    out.push(
      `<circle class="ping" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="6" fill="none" stroke="${b.color}" stroke-width="2" style="animation-delay:${delay}s"/>`
    );
    out.push(`<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="6" fill="${b.color}"/>`);
    const left = b.x < CX;
    const lx = left ? b.x - 10 : b.x + 10;
    out.push(
      `<text x="${lx.toFixed(1)}" y="${(b.y + 4).toFixed(1)}" text-anchor="${left ? "end" : "start"}" class="tag" fill="${b.color}">${esc(b.label)}</text>`
    );
  });

  // Right-hand panel: stats.
  const commits24h = d.pushes.reduce((sum, p) => sum + p.commits, 0);
  out.push(`<text x="${PX}" y="50" class="head">MISSION CONTROL · ${esc(d.login.toUpperCase())}</text>`);
  const stats: [string, number][] = [
    ["REPOS", d.publicRepos],
    ["FOLLOWERS", d.followers],
    ["COMMITS 24H", commits24h],
    ["NEW REPOS 24H", d.newRepos.length],
  ];
  stats.forEach(([label, value], idx) => {
    const x = PX + (idx % 2) * 185;
    const y = 70 + Math.floor(idx / 2) * 80;
    out.push(`<rect x="${x}" y="${y}" width="170" height="66" fill="none" stroke="#1f3446" stroke-width="2"/>`);
    out.push(`<text x="${x + 12}" y="${y + 36}" class="big">${value}</text>`);
    out.push(`<text x="${x + 12}" y="${y + 56}" class="small">${esc(label)}</text>`);
  });

  // Right-hand panel: signal log.
  out.push(`<text x="${PX}" y="250" class="head">SIGNAL LOG · 24H</text>`);
  const lines: [string, string][] = ranked
    .slice(0, 5)
    .map((p) => [`[+] ${p.repo} · ${p.commits} commits pushed`, "#2ee06b"]);
  for (const repo of d.newRepos.slice(0, 3)) lines.push([`[*] ${repo} · repository created`, "#ffd23f"]);
  if (lines.length === 0) lines.push(["[ ] no activity in the last 24 hours", "#8aa3b8"]);
  let y = 276;
  for (const [text, color] of lines.slice(0, 8)) {
    out.push(`<text x="${PX}" y="${y}" class="line" fill="${color}">${esc(text)}</text>`);
    y += 20;
  }

  out.push(`<text x="${PX}" y="${H - 16}" class="foot">AUTO-UPDATES EVERY 30 MIN · GITHUB</text>`);
  out.push("</svg>");
  return out.join("\n");
}
