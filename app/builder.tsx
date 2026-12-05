"use client";

import { useEffect, useState } from "react";
import { widthPercent, type Layout, type Mode, type Options } from "@/lib/layout";

// Knows nothing about any particular theme: the slug's layout (blocks, rows, text options)
// comes from /SLUG/layout.json, and everything on this page is built from it.

type Variant = "auto" | "dark" | "light";

const LOGIN = /^[A-Za-z0-9-]{1,39}$/;
const SLUG = /^[A-Za-z0-9_-]{1,64}$/;

// Wait until typing pauses before asking the server for anything.
function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

type Spec = { base: string; layout: Layout; opts: Options; selected: string[]; user: string };

// The image URL for one block. A text option only rides along on the blocks that show it,
// and only when it differs from the theme's default.
function blockUrl(spec: Spec, id: string, mode: Mode): string {
  const q = new URLSearchParams({ mode });
  for (const o of spec.layout.options) {
    const v = (spec.opts[o.id] ?? "").trim();
    if (o.blocks.includes(id) && v && v !== o.default) q.set(o.id, v);
  }
  return `${spec.base}/${id}?${q}`;
}

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function pictureHtml(spec: Spec, id: string, variant: Variant): string {
  const img = (mode: Mode) =>
    `<img alt="${attr(`${spec.layout.blocks[id].label} · ${spec.user}`)}" src="${attr(blockUrl(spec, id, mode))}" width="${widthPercent(spec.layout, id)}">`;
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

const rowsFor = (spec: Spec) =>
  spec.layout.rows.map((r) => r.filter((id) => spec.selected.includes(id))).filter((r) => r.length);

// Blocks in a row are joined with no whitespace at all: a space between images would
// push the row past 100% and make it wrap. Each block carries its own margin instead.
function buildSnippet(spec: Spec, variant: Variant): string {
  const rows = rowsFor(spec).map((row) => row.map((id) => pictureHtml(spec, id, variant)).join(""));
  return ['<div align="center">', rows.join("\n<br>\n"), "</div>"].join("\n");
}

export default function Builder() {
  const [origin, setOrigin] = useState("https://YOUR-SITE");
  const [user, setUser] = useState("");
  const [slug, setSlug] = useState("");
  const [variant, setVariant] = useState<Variant>("auto");
  const [copied, setCopied] = useState(false);

  // The slug's theme layout, and the choices made against it.
  const [layout, setLayout] = useState<Layout | null>(null);
  const [layoutError, setLayoutError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [opts, setOpts] = useState<Options>({});

  useEffect(() => setOrigin(window.location.origin), []);

  const userOk = LOGIN.test(user);
  const slugOk = SLUG.test(slug);

  // Load the theme behind the slug. A new theme starts with all its blocks and default texts.
  const debouncedSlug = useDebounced(slugOk ? slug : "", 500);
  useEffect(() => {
    setLayout(null);
    setLayoutError(null);
    if (!debouncedSlug) return;
    let cancelled = false;
    fetch(`/${debouncedSlug}/layout.json`)
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) return setLayoutError(res.status === 404 ? "Unknown skin slug." : `Server returned ${res.status}.`);
        const l = (await res.json()) as Layout;
        if (cancelled) return;
        setLayout(l);
        setSelected(l.rows.flat());
        setOpts(Object.fromEntries(l.options.map((o) => [o.id, o.default])));
      })
      .catch(() => !cancelled && setLayoutError("Could not reach the server."));
    return () => {
      cancelled = true;
    };
  }, [debouncedSlug]);

  const ready = userOk && !!layout && selected.length > 0;
  const spec: Spec | null = layout
    ? { base: `${origin}/${slug}/${userOk ? user : "GITHUB-USERNAME"}`, layout, opts, selected, user: userOk ? user : "GITHUB-USERNAME" }
    : null;
  const snippet = spec ? buildSnippet(spec, variant) : "";

  // Debounce a string, not the object: a new object every render would restart the timer forever.
  const previewKey = useDebounced(ready && spec ? JSON.stringify(spec) : "", 700);
  const preview: Spec | null = previewKey ? JSON.parse(previewKey) : null;
  const modes: Mode[] = variant === "auto" ? ["dark", "light"] : [variant];

  // Ask the server once per preview, so a typo shows its reason ("GitHub user not found")
  // instead of a row of broken images.
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    setProblem(null);
    if (!previewKey) return;
    const p = JSON.parse(previewKey) as Spec;
    const first = rowsFor(p)[0]?.[0];
    if (!first) return;
    let cancelled = false;
    setChecking(true);
    fetch(`${p.base}/${first}?mode=dark`)
      .then(async (res) => {
        if (cancelled || res.ok) return;
        setProblem((await res.text()).trim() || `Server returned ${res.status}.`);
      })
      .catch(() => !cancelled && setProblem("Could not reach the server."))
      .finally(() => !cancelled && setChecking(false));
    return () => {
      cancelled = true;
    };
  }, [previewKey]);

  function toggle(id: string) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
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
          {slugOk && layoutError && <span style={s.err}>{layoutError}</span>}
        </label>
        <label style={s.label}>
          Colour scheme
          <select style={s.input} value={variant} onChange={(e) => setVariant(e.target.value as Variant)}>
            <option value="auto">Follow the viewer&apos;s GitHub theme</option>
            <option value="dark">Always dark</option>
            <option value="light">Always light</option>
          </select>
        </label>
        {layout?.options.map((o) => (
          <label key={o.id} style={s.label}>
            {o.label}
            <input
              style={s.input}
              value={opts[o.id] ?? ""}
              maxLength={40}
              onChange={(e) => setOpts((cur) => ({ ...cur, [o.id]: e.target.value }))}
            />
          </label>
        ))}
      </div>

      {layout && (
        <fieldset style={s.fieldset}>
          <legend>Blocks</legend>
          {layout.rows.flat().map((id) => (
            <label key={id} style={s.check}>
              <input type="checkbox" checked={selected.includes(id)} onChange={() => toggle(id)} /> {layout.blocks[id].label}
            </label>
          ))}
        </fieldset>
      )}

      <div style={s.codeHead}>
        <strong>README code</strong>
        <button style={s.button} onClick={copy} disabled={!ready}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {spec ? <pre style={s.pre}>{snippet}</pre> : <p style={s.muted}>Enter your skin slug to load its blocks.</p>}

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
            <div style={{ width: "100%", maxWidth: 830 }} dangerouslySetInnerHTML={{ __html: buildSnippet(preview, mode) }} />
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
