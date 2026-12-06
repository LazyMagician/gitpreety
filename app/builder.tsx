"use client";

import { useEffect, useState } from "react";
import { widthPercent, type Mode, type Options } from "@/lib/layout";
import heroArt from "@/lib/themes/assets/3d_git_illustration.png";
import type { ThemeInfo } from "@/lib/themes/types";

// Knows nothing about any particular theme: the gallery, the dropdown, the option fields, the
// block list and the README code are all built from the `themes` list the page passes in.

type Variant = "auto" | "dark" | "light";

const LOGIN = /^[A-Za-z0-9-]{1,39}$/;
const SAMPLE = "_sample"; // made-up profile the server renders without calling GitHub
const KEY_STORE = "gp-access-key";
const SITE_MODE_STORE = "gp-site-mode"; // must match the script in layout.tsx

// Wait until typing pauses before asking the server for anything.
function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

type Spec = { base: string; theme: ThemeInfo; opts: Options; selected: string[]; user: string };

// The image URL for one block. An option only rides along on the blocks that show it,
// and only when it differs from the theme's default.
function blockUrl(spec: Spec, id: string, mode: Mode): string {
  const q = new URLSearchParams({ mode });
  for (const o of spec.theme.options) {
    const v = (spec.opts[o.id] ?? "").trim();
    if (o.blocks.includes(id) && v && v.toUpperCase() !== o.default.toUpperCase()) q.set(o.id, v);
  }
  return `${spec.base}/${id}?${q}`;
}

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function pictureHtml(spec: Spec, id: string, variant: Variant): string {
  const img = (mode: Mode) =>
    `<img alt="${attr(`${spec.theme.blocks[id].label} · ${spec.user}`)}" src="${attr(blockUrl(spec, id, mode))}" width="${widthPercent(spec.theme, id)}">`;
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
  spec.theme.rows.map((r) => r.filter((id) => spec.selected.includes(id))).filter((r) => r.length);

// Blocks in a row are joined with no whitespace at all: a space between images would
// push the row past 100% and make it wrap. Each block carries its own margin instead.
function highlight(line: string) {
  const parts = line.split(/("[^"]*")/g);
  return parts.map((p, k) => {
    if (p.startsWith('"')) return <span key={k} className={p.includes("http") ? "tok-url" : "tok-str"}>{p}</span>;
    return p.split(/([\w-]+=)/g).map((q, m) =>
      /^[\w-]+=$/.test(q) ? <span key={`${k}-${m}`} className="tok-attr">{q}</span> : q,
    );
  });
}

function buildSnippet(spec: Spec, variant: Variant): string {
  const rows = rowsFor(spec).map((row) => row.map((id) => pictureHtml(spec, id, variant)).join(""));
  return ['<div align="center">', rows.join("\n<br>\n"), "</div>"].join("\n");
}

const defaultsOf = (t: ThemeInfo): Options => Object.fromEntries(t.options.map((o) => [o.id, o.default]));
const titleCase = (s: string) => s[0].toUpperCase() + s.slice(1).toLowerCase();

// Sun for light, moon for dark: used by the site's switch and the preview's.
function ModeIcon({ mode }: { mode: Mode }) {
  return mode === "light" ? (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden>
      <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
    </svg>
  );
}

export default function Builder({ themes, siteUrl }: { themes: ThemeInfo[]; siteUrl?: string }) {
  // `origin` is where this page is served from (the preview's images); `site` goes in the README
  // code: the main address when known, so copying from a snapshot deployment still works.
  const [origin, setOrigin] = useState("https://YOUR-SITE");
  const site = siteUrl ?? origin;
  const [user, setUser] = useState("");
  const [variant, setVariant] = useState<Variant>("auto");
  const [previewMode, setPreviewMode] = useState<Mode>("dark");
  // The site's own colour scheme. The script in layout.tsx has already put it on <html>.
  const [siteMode, setSiteMode] = useState<Mode>("light");
  const [copied, setCopied] = useState(false);
  // Permanent README links need the owner's access key; it's remembered in this browser only.
  const [accessKey, setAccessKey] = useState("");

  // The chosen theme, and the choices made against it. Picking a theme resets them.
  const [themeId, setThemeId] = useState(themes[0].id);
  const theme = themes.find((t) => t.id === themeId) ?? themes[0];
  const [selected, setSelected] = useState<string[]>(theme.rows.flat());
  const [opts, setOpts] = useState<Options>(defaultsOf(theme));

  useEffect(() => {
    setOrigin(window.location.origin);
    setAccessKey(localStorage.getItem(KEY_STORE) ?? "");
    const m: Mode = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    setSiteMode(m);
    setPreviewMode(m);
  }, []);

  function pickSiteMode(m: Mode) {
    setSiteMode(m);
    document.documentElement.dataset.theme = m;
    try {
      localStorage.setItem(SITE_MODE_STORE, m);
    } catch {}
    // The preview follows, unless the README is set to one scheme only.
    if (variant === "auto") setPreviewMode(m);
  }

  // A fixed colour scheme leaves only one thing to preview.
  useEffect(() => {
    if (variant !== "auto") setPreviewMode(variant);
  }, [variant]);

  function pickTheme(id: string) {
    const t = themes.find((x) => x.id === id);
    if (!t) return;
    setThemeId(id);
    setSelected(t.rows.flat());
    setOpts(defaultsOf(t));
  }

  const userOk = LOGIN.test(user);
  const shownUser = userOk ? user : "GITHUB-USERNAME";
  const allBlocks = theme.rows.flat();

  // A signed link for this theme and user, from the server. Without the access key it expires in
  // 30 minutes and only drives the preview; with it, it's permanent and goes in the README code.
  const linkAsk = useDebounced(userOk ? JSON.stringify({ theme: theme.id, user, key: accessKey.trim() }) : "", 500);
  const [link, setLink] = useState<{ ask: string; token: string; permanent: boolean } | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  useEffect(() => {
    setKeyError(null);
    if (!linkAsk) return;
    let cancelled = false;
    fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: linkAsk })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) setLink({ ask: linkAsk, token: body.token, permanent: body.permanent });
        else setKeyError(body.error || `Server returned ${res.status}.`);
      })
      .catch(() => !cancelled && setKeyError("Could not reach the server."));
    return () => {
      cancelled = true;
    };
  }, [linkAsk]);
  const current = link && link.ask === linkAsk ? link : null;

  function saveKey(k: string) {
    setAccessKey(k);
    if (k.trim()) localStorage.setItem(KEY_STORE, k.trim());
    else localStorage.removeItem(KEY_STORE);
  }

  const permanent = current?.permanent ? current.token : null;
  const spec: Spec = { base: `${site}/k/${permanent ?? "YOUR-ACCESS-LINK"}`, theme, opts, selected, user: shownUser };
  const ready = userOk && selected.length > 0 && !!permanent;
  const snippet = buildSnippet(spec, variant);

  // The preview always shows something: your data once the username is valid and a link is in,
  // sample data before.
  const previewBase = userOk && current ? `${origin}/k/${current.token}` : `${origin}/${theme.id}/${SAMPLE}`;
  const previewSpec: Spec = { ...spec, base: previewBase };
  // Debounce a string, not the object: a new object every render would restart the timer forever.
  const previewKey = useDebounced(selected.length ? JSON.stringify(previewSpec) : "", 600);
  const preview: Spec | null = previewKey ? JSON.parse(previewKey) : null;
  const previewIsSample = !!preview && preview.base.endsWith(`/${SAMPLE}`);

  // Ask the server once per preview, so a typo shows its reason ("GitHub user not found")
  // instead of a row of broken images.
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    setProblem(null);
    setChecking(false);
    if (!previewKey) return;
    const p = JSON.parse(previewKey) as Spec;
    const first = rowsFor(p)[0]?.[0];
    if (!first || p.base.endsWith(`/${SAMPLE}`)) return;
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
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#">
            <span className="brand-mark" aria-hidden>
              GP
            </span>
            <span className="brand-text">Git Preety Skins</span>
          </a>
          <nav className="topnav">
            <div className="mode-switch" role="group" aria-label="Site colour scheme">
              <button type="button" aria-pressed={siteMode === "light"} aria-label="Light mode" title="Light mode" onClick={() => pickSiteMode("light")}>
                <ModeIcon mode="light" />
              </button>
              <button type="button" aria-pressed={siteMode === "dark"} aria-label="Dark mode" title="Dark mode" onClick={() => pickSiteMode("dark")}>
                <ModeIcon mode="dark" />
              </button>
            </div>
            <a href="#themes">Themes</a>
            <a href="#install">
              <span className="nav-long">How to install</span>
              <span className="nav-short">Install</span>
            </a>
          </nav>
        </div>
      </header>

      <section className="hero">
        <span className="hero-badge">README THEMES</span>
        <h1>
          Animated, data-driven themes for your profile README.<span className="hero-cursor" aria-hidden />
        </h1>
        <p>
          Pick a theme, enter your username and paste one snippet:{" "}
          <br />
          it keeps itself up to date.
        </p>
        <div className="hero-chips">
          <span className="chip">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden>
              <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.71 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z" />
            </svg>
            {themes.length} themes
          </span>
          <span className="chip">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <path d="M13.5 9.5A6 6 0 0 1 6.5 2.5a6 6 0 1 0 7 7Z" />
            </svg>
            Dark &amp; light aware
          </span>
          <span className="chip">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M13.5 8a5.5 5.5 0 0 1-9.9 3.3M2.5 8a5.5 5.5 0 0 1 9.9-3.3M12.5 1.8v3h-3M3.5 14.2v-3h3" />
            </svg>
            Refreshes every 30 min
          </span>
          <span className="chip">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
              <circle cx="8" cy="8" r="6.5" />
              <path d="m5.6 5.6 4.8 4.8M10.4 5.6l-4.8 4.8" />
            </svg>
            No sign-in needed
          </span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="hero-art" src={heroArt.src} alt="" aria-hidden />
        <div className="hero-aside" aria-hidden>
          <span className="hero-aside-dots" />
          <span className="hero-aside-line" />
          <p className="hero-aside-text">
            Same GitHub.
            <br />
            Just prettier.
          </p>
        </div>
      </section>

      <section className="setupbar" aria-label="Set up">
        <div className="setupbar-inner">
          <label className="field setup-user">
          <span className="field-label">GitHub username</span>
          <span className={`input-group${user && !userOk ? " invalid" : ""}`}>
            <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden className="field-icon">
              <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.71 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z" />
            </svg>
            <span className="prefix">github.com/</span>
            <input
              className="input"
              value={user}
              onChange={(e) => setUser(e.target.value.trim())}
              placeholder="octocat"
              autoComplete="off"
              spellCheck={false}
            />
          </span>
          {user && !userOk ? (
            <span className="field-error">Letters, numbers and dashes only.</span>
          ) : (
            <span className="field-note">Only your public profile data is used. Nothing is stored.</span>
          )}
        </label>

        <label className="field setup-theme">
          <span className="field-label">Theme</span>
          <select className="select" value={theme.id} onChange={(e) => pickTheme(e.target.value)}>
            {themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field setup-key">
          <span className="field-label">Access key</span>
          <span className="input-group">
            <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="field-icon">
              <circle cx="5.5" cy="10.5" r="3" />
              <path d="M7.7 8.3 13.5 2.5M11 5l1.8 1.8M9.5 6.5l1.3 1.3" />
            </svg>
            <input
              className="input"
              type="password"
              value={accessKey}
              onChange={(e) => saveKey(e.target.value)}
              placeholder="Needed to copy the code"
              autoComplete="off"
              spellCheck={false}
            />
          </span>
          {keyError ? (
            <span className="field-error">{keyError}</span>
          ) : (
            <span className="field-note">
              {permanent ? "✓ Key accepted." : "Ask the owner for a key. Preview works without one."}
            </span>
          )}
        </label>

        <div className="field setup-scheme">
          <span className="field-label" id="scheme-label">
            Colour scheme
          </span>
          <div className="segmented" role="group" aria-labelledby="scheme-label">
            {(
              [
                ["auto", "Auto"],
                ["dark", "Always dark"],
                ["light", "Always light"],
              ] as [Variant, string][]
            ).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={variant === v} onClick={() => setVariant(v)}>
                {label}
              </button>
            ))}
          </div>
          <span className="field-note">
            {variant === "auto" ? "Matches each visitor's GitHub theme." : "Same look for every visitor."}
          </span>
        </div>
        </div>
      </section>

      <main className="workspace">
        <div className="controls">
          <section className="panel" id="themes" aria-labelledby="themes-title">
            <div className="panel-head">
              <h2 className="panel-title" id="themes-title">
                Themes
              </h2>
              <span className="field-note">{themes.length} available</span>
            </div>
            <div className="gallery">
              {themes.map((t) => {
                const active = t.id === theme.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => pickTheme(t.id)}
                    aria-pressed={active}
                    className={`theme-card${active ? " active" : ""}`}
                  >
                    <div className="theme-thumb">
                      <img src={`/${t.id}/${SAMPLE}?mode=${siteMode}`} alt="" loading="lazy" />
                    </div>
                    {active && <span className="selected-badge">✓ Selected</span>}
                    <div className="theme-body">
                      <span className="theme-name">{t.name}</span>
                      <span className="theme-desc">{t.description}</span>
                      <span className="theme-tags">
                        {t.tags.map((tag) => (
                          <span key={tag} className="tag">
                            {tag}
                          </span>
                        ))}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel" aria-labelledby="blocks-title">
            <div className="panel-head">
              <h2 className="panel-title" id="blocks-title">
                Blocks
              </h2>
              <p className="panel-hint blocks-hint">
                {selected.length} of {allBlocks.length} shown. Each block is its own image.
              </p>
              <div className="link-buttons">
                <button
                  type="button"
                  className="link-button"
                  disabled={selected.length === allBlocks.length}
                  onClick={() => setSelected(allBlocks)}
                >
                  All
                </button>
                <span className="link-sep" aria-hidden />
                <button type="button" className="link-button" disabled={selected.length === 0} onClick={() => setSelected([])}>
                  None
                </button>
              </div>
            </div>
            <div className="toggles">
              {allBlocks.map((id) => {
                const on = selected.includes(id);
                return (
                  <label key={`${theme.id}-${id}`} className={`toggle${on ? " on" : ""}`}>
                    <input type="checkbox" checked={on} onChange={() => toggle(id)} />
                    <span className="tick" aria-hidden>
                      ✓
                    </span>
                    <span className="toggle-label">{theme.blocks[id].label}</span>
                  </label>
                );
              })}
            </div>
          </section>

        </div>

        <div className="output">
          <section className="panel" aria-labelledby="preview-title">
            <div className="panel-head">
              <h2 className="panel-title" id="preview-title">
                Live preview
              </h2>
              <div className="mode-switch" role="group" aria-label="Preview colour scheme">
                {(["light", "dark"] as Mode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={previewMode === m}
                    aria-label={`Preview in ${m} mode`}
                    title={`Preview in ${m} mode`}
                    disabled={variant !== "auto" && variant !== m}
                    onClick={() => setPreviewMode(m)}
                  >
                    <ModeIcon mode={m} />
                  </button>
                ))}
              </div>
            </div>

            {previewIsSample && (
              <div className="notice info" role="status">
                Showing sample data. Enter your GitHub username to see your own profile.
              </div>
            )}
            {problem && (
              <div className="notice error" role="alert">
                Couldn&apos;t load your skin: {problem}
              </div>
            )}

            <div className={`readme-frame ${previewMode}`}>
              <div className="readme-bar">
                <span className="file-icon" aria-hidden>
                  ☰
                </span>
                {userOk ? `${user} / README.md` : "README.md"}
              </div>
              <div className="readme-body">
                {!preview ? (
                  <p style={{ color: previewMode === "dark" ? "#8b949e" : "#59636e", margin: 0 }}>
                    Pick at least one block to preview.
                  </p>
                ) : checking ? (
                  <div className="skeleton" aria-label="Loading preview" />
                ) : problem ? null : (
                  // The exact README code, forced to this colour scheme, so the preview wraps exactly
                  // where GitHub would. Every value in it is escaped by buildSnippet.
                  <div className="readme-content" dangerouslySetInnerHTML={{ __html: buildSnippet(preview, previewMode) }} />
                )}
              </div>
            </div>
          </section>

          {theme.options.length > 0 && (
            <section className="panel" aria-labelledby="custom-title">
              <div className="panel-head">
                <h2 className="panel-title" id="custom-title">
                  Customize
                </h2>
              </div>
              <div className="fields">
                {theme.options.map((o) => (
                  <label key={`${theme.id}-${o.id}`} className={`field${theme.options.length === 1 ? " field-wide" : ""}`}>
                    <span className="field-label">{o.label}</span>
                    {o.choices ? (
                      <select
                        className="select"
                        value={opts[o.id] ?? o.default}
                        onChange={(e) => setOpts((cur) => ({ ...cur, [o.id]: e.target.value }))}
                      >
                        {o.choices.map((c) => (
                          <option key={c} value={c}>
                            {titleCase(c)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="input"
                        value={opts[o.id] ?? ""}
                        maxLength={60}
                        placeholder={o.default}
                        onChange={(e) => setOpts((cur) => ({ ...cur, [o.id]: e.target.value }))}
                      />
                    )}
                  </label>
                ))}
              </div>
            </section>
          )}

        </div>

          <section className="panel" id="install" aria-labelledby="code-title">
            <div className="panel-head">
              <h2 className="panel-title" id="code-title">
                README code
              </h2>
              {!ready && (
              <p className="panel-hint install-hint">
                {!userOk
                  ? "Enter your GitHub username to get code you can copy."
                  : selected.length === 0
                    ? "Pick at least one block to get the code."
                    : "Enter an access key to get code you can copy. Each link works only for this username and theme."}
              </p>
            )}
              <button type="button" className="btn btn-primary" onClick={copy} disabled={!ready}>
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                  <rect x="5.5" y="5.5" width="8" height="8" />
                  <path d="M10.5 3.5v-1h-8v8h1" />
                </svg>
                {copied ? "Copied" : "Copy code"}
              </button>
            </div>
            <div className="install-body">
              <pre className="code">
                {snippet.split("\n").map((line, n) => (
                  <span className="code-line" key={n}>
                    <span className="code-num" aria-hidden>
                      {n + 1}
                    </span>
                    <span>{highlight(line)}</span>
                  </span>
                ))}
              </pre>
              <ol className="steps">
              <li>
                Open the repository named after your username: <code>{userOk ? `${user}/${user}` : "username/username"}</code>.
                Create it if it doesn&apos;t exist.
              </li>
              <li>
                Paste the code into <code>README.md</code> exactly as copied, with no blank lines inside it.
              </li>
              <li>Commit. Your profile shows the skin, and it refreshes on its own.</li>
            </ol>
            </div>
          </section>
      </main>

      <footer className="footer">
        <span>Git Preety Skins · themes for GitHub profile READMEs</span>
        <span>Images are cached for about 30 minutes, so new activity can take a while to appear.</span>
      </footer>
    </>
  );
}
