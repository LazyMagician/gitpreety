export default function Home() {
  return (
    <main style={{ fontFamily: "monospace", padding: 32, maxWidth: 720 }}>
      <h1>README skins</h1>
      <p>
        Add a skin to your GitHub profile README with an image link. Replace the placeholders with the
        skin slug you were given and your GitHub username:
      </p>
      <pre>{`![Skin](https://YOUR-SITE/SKIN-SLUG/GITHUB-USERNAME)`}</pre>
    </main>
  );
}
