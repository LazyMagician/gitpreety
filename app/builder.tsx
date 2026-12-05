"use client";

import { useEffect, useState } from "react";
import { BLOCKS, DEFAULT_OPTIONS, ROWS, widthPercent, type BlockId } from "@/lib/layout";

type Variant = "auto" | "dark" | "light";
type Mode = "dark" | "light";

const LOGIN = /^[A-Za-z0-9-]{1,39}$/;
const SLUG = /^[A-Za-z0-9_-]{1,64}$/;
const ALL = Object.keys(BLOCKS) as BlockId[];

// Wait until typing pauses before the previews ask the server for new images.
function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

type Spec = { base: string; status: string; tagline: string };

// The image URL for one block. Only the blocks that show the custom text carry it.
function blockUrl(spec: Spec, id: BlockId, mode: Mode): string {
  const q = new URLSearchParams({ mode });
  if (id === "status" && spec.status && spec.status !== DEFAULT_OPTIONS.status) q.set("status", spec.status);
  if (id === "footer" && spec.tagline && spec.tagline !== DEFAULT_OPTIONS.tagline) q.set("tagline", spec.tagline);
  return `${spec.base}/${id}?${q}`;
}

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

function pictureHtml(spec: Spec, id: BlockId, variant: Variant, user: string): string {
  const img = (mode: Mode) =>
    `<img alt="${attr(`${BLOCKS[id].label} · ${user}`)}" src="${attr(blockUrl(spec, id, mode))}" width="${widthPercent(id)}">`;
  if (variant !== "auto") return img(variant);
  // No whitespace anywhere inside <picture>: it is an inline element, so a line break or an
  // indent in it renders as a space, and those spaces push a full row past 100% so it wraps.
  return (
    "<picture>" +
    `<source media="(prefers-color-scheme: dark)" srcset="${attr(blockUrl(spec, id, "dark"))}">` +
    `<source media="(prefers-color-scheme: light)" srcset="${attr(blockUrl(spec, id, "light"))}">` +
    img("dark") +
    "</picture>"
  );
}

const rowsFor = (selected: Set<BlockId>) => ROWS.map((r) => r.filter((id) => selected.has(id))).filter((r) => r.length);

// Blocks in a row are joined with no whitespace at all: a space between images would
// push the row past 100% and make it wrap. Each block carries its own margin instead.
function buildSnippet(spec: Spec, selected: Set<BlockId>, variant: Variant, user: string): string {
  const rows = rowsFor(selected).map((row) => row.map((id) => pictureHtml(spec, id, variant, user)).join(""));
  return ['<div align="center">', rows.join("\n<br>\n"), "</div>"].join("\n");
}

export default function Builder() {
  const [origin, setOrigin] = useState("https://YOUR-SITE");
  const [user, setUser] = useState("");
  const [slug, setSlug] = useState("");
  const [variant, setVariant] = useState<Variant>("auto");
  const [selected, setSelected] = useState<Set<BlockId>>(new Set(ALL));
  const [status, setStatus] = useState(DEFAULT_OPTIONS.status);
  const [tagline, setTagline] = useState(DEFAULT_OPTIONS.tagline);
  const [copied, setCopied] = useState(false);

  useEffect(() => setOrigin(window.location.origin), []);

  const userOk = LOGIN.test(user);
  const slugOk = SLUG.test(slug);
  const ready = userOk && slugOk && selected.size > 0;
  const shownUser = userOk ? user : "GITHUB-USERNAME";
  const spec: Spec = {
    base: `${origin}/${slugOk ? slug : "SKIN-SLUG"}/${shownUser}`,
    status: status.trim(),
    tagline: tagline.trim(),
  };

  const snippet = buildSnippet(spec, selected, variant, shownUser);

  // Debounce a string, not the object: a new object every render would restart the timer forever.
  const previewKey = useDebounced(ready ? JSON.stringify(spec) : "", 700);
  const preview: Spec | null = previewKey ? JSON.parse(previewKey) : null;
  const modes: Mode[] = variant === "auto" ? ["dark", "light"] : [variant];

  // Ask the server once per preview, so a typo shows its reason ("GitHub user not found",
  // "Not found" for a wrong slug) instead of a row of broken images.
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    setProblem(null);
    if (!previewKey) return;
    const { base } = JSON.parse(previewKey) as Spec;
    let cancelled = false;
    setChecking(true);
    fetch(`${base}/footer?mode=dark`)
      .then(async (res) => {
        if (cancelled || res.ok) return;
        const text = (await res.text()).trim();
        setProblem(text === "Not found" ? "Unknown skin slug." : text || `Server returned ${res.status}.`);
      })
      .catch(() => !cancelled && setProblem("Could not reach the server."))
      .finally(() => !cancelled && setChecking(false));
    return () => {
      cancelled = true;
    };
  }, [previewKey]);

  function toggle(id: BlockId) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function copy() {
    await navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <main style={s.main}>
      <h1 style={{ margin: 0 }}>README skins</h1>
      <p style={s.muted}>
        Each block is its own image. The code below places them side by side so they read as one dashboard: paste it
        into the README of your <code>username/username</code> repository.
      </p>

      <div style={s.grid}>
        <label style={s.label}>
          GitHub username
          <input style={s.input} value={user} onChange={(e) => setUser(e.target.value.trim())} placeholder="octocat" />
          {user && !userOk && <span style={s.err}>Letters, numbers and dashes only.</span>}
        </label>
        <label style={s.label}>
          Skin slug
          <input style={s.input} value={slug} onChange={(e) => setSlug(e.target.value.trim())} placeholder="secret slug" />
          {slug && !slugOk && <span style={s.err}>Letters, numbers, dashes and underscores only.</span>}
        </label>
        <label style={s.label}>
          Colour scheme
          <select style={s.input} value={variant} onChange={(e) => setVariant(e.target.value as Variant)}>
            <option value="auto">Follow the viewer&apos;s GitHub theme</option>
            <option value="dark">Always dark</option>
            <option value="light">Always light</option>
          </select>
        </label>
        <label style={s.label}>
          On-call status
          <input style={s.input} value={status} maxLength={40} onChange={(e) => setStatus(e.target.value)} />
        </label>
        <label style={s.label}>
          Footer tagline
          <input style={s.input} value={tagline} maxLength={40} onChange={(e) => setTagline(e.target.value)} />
        </label>
      </div>

      <fieldset style={s.fieldset}>
        <legend>Blocks</legend>
        {ALL.map((id) => (
          <label key={id} style={s.check}>
            <input type="checkbox" checked={selected.has(id)} onChange={() => toggle(id)} /> {BLOCKS[id].label}
          </label>
        ))}
      </fieldset>

      <div style={s.codeHead}>
        <strong>README code</strong>
        <button style={s.button} onClick={copy} disabled={!ready}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre style={s.pre}>{snippet}</pre>

      <strong>Preview</strong>
      {!preview && <p style={s.muted}>Fill in the username and slug, and pick at least one block.</p>}
      {preview && checking && <p style={s.muted}>Loading…</p>}
      {preview && problem && <p style={s.err}>Couldn&apos;t load the skin: {problem}</p>}
      {preview &&
        !checking &&
        !problem &&
        modes.map((mode) => (
          <div key={mode} style={{ ...s.preview, background: mode === "dark" ? "#0d1117" : "#ffffff" }}>
            <span style={{ ...s.muted, color: mode === "dark" ? "#8b949e" : "#57606a" }}>GitHub {mode} theme</span>
            {/* The exact README code, forced to this colour scheme, so the preview wraps
                exactly where GitHub would. Every value in it is escaped by buildSnippet. */}
            <div
              style={{ width: "100%", maxWidth: 830 }}
              dangerouslySetInnerHTML={{ __html: buildSnippet(preview, selected, mode, shownUser) }}
            />
          </div>
        ))}
    </main>
  );
}

const s: Record<string, React.CSSProperties> = {
  main: { fontFamily: "ui-monospace, monospace", padding: 32, maxWidth: 960, margin: "0 auto", display: "grid", gap: 16 },
  muted: { color: "#57606a", margin: 0 },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 },
  label: { display: "grid", gap: 6, fontSize: 14 },
  input: { font: "inherit", padding: "8px 10px", border: "1px solid #d0d7de", borderRadius: 6 },
  err: { color: "#cf222e", fontSize: 13, margin: 0 },
  fieldset: { border: "1px solid #d0d7de", borderRadius: 6, display: "flex", flexWrap: "wrap", gap: "8px 20px", fontSize: 14 },
  check: { display: "flex", alignItems: "center", gap: 6, cursor: "pointer" },
  codeHead: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  button: { font: "inherit", padding: "6px 14px", borderRadius: 6, border: "1px solid #d0d7de", cursor: "pointer" },
  pre: { background: "#f6f8fa", border: "1px solid #d0d7de", borderRadius: 6, padding: 16, overflowX: "auto", margin: 0, maxHeight: 360 },
  preview: { border: "1px solid #d0d7de", borderRadius: 6, padding: 16, display: "grid", gap: 8, justifyItems: "center" },
};
