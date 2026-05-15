import { useEffect, useMemo, useState } from "react";
import "./App.css";

type Profile = {
  authenticated: boolean;
  email?: string;
  name?: string;
  picture?: string;
  slug?: string | null;
  token?: string | null;
};

const TOKEN_PLACEHOLDER = "YOUR_HOSTR_API_TOKEN";

function commandFor(token: string) {
  return `mkdir -p ~/.claude/skills/hostr && \\
curl -fsSL -H "Authorization: Bearer ${token}" \\
  https://hostr.flingit.run/SKILL.md \\
  -o ~/.claude/skills/hostr/SKILL.md`;
}

function validSlug(slug: string) {
  return /^[A-Za-z0-9_-]{3,}$/.test(slug);
}

function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [slug, setSlug] = useState("");
  const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null);
  const [slugMessage, setSlugMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const token = profile?.token || TOKEN_PLACEHOLDER;
  const installCommand = useMemo(() => commandFor(token), [token]);
  const needsSlug = profile?.authenticated && !profile.token;

  useEffect(() => {
    fetch("/api/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: Profile) => setProfile(data))
      .catch(() => setError("Could not load your sign-in status."));
  }, []);

  useEffect(() => {
    if (!needsSlug) return;

    const trimmed = slug.trim();
    setSlugAvailable(null);
    setSlugMessage("");

    if (!trimmed) return;
    if (!validSlug(trimmed)) {
      setSlugAvailable(false);
      setSlugMessage("Use 3+ letters, numbers, dashes, or underscores.");
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      fetch(`/api/slugs/${encodeURIComponent(trimmed)}`, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (res) => {
          const data = (await res.json()) as { available?: boolean; error?: string };
          if (!res.ok) throw new Error(data.error || "Could not check slug.");
          setSlugAvailable(Boolean(data.available));
          setSlugMessage(data.available ? "That slug is yours for the taking." : "That slug is already taken.");
        })
        .catch((err: Error) => {
          if (err.name === "AbortError") return;
          setSlugAvailable(false);
          setSlugMessage(err.message);
        });
    }, 250);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [needsSlug, slug]);

  async function copyCommand() {
    await navigator.clipboard.writeText(installCommand);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }

  async function createToken(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const res = await fetch("/api/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: slug.trim() }),
      });
      const data = (await res.json()) as { slug?: string; token?: string; error?: string };
      if (!res.ok || !data.token) throw new Error(data.error || "Could not create token.");
      setProfile((current) => ({
        ...(current || { authenticated: true }),
        slug: data.slug,
        token: data.token,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create token.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="sparkles" />
      <main className="app" aria-labelledby="hero-title">
        <div className="orb" aria-hidden="true">
          🚀
        </div>
        <h1 id="hero-title">Grab your publishing spell.</h1>
        <p className="lede">
          Sign in with Google using your <strong>@heyglide.com</strong> account to
          get a hostr token, then install your personalized <strong>SKILL.md</strong>.
        </p>

        {(!profile || profile.authenticated) && (
          <section className="auth-panel" aria-live="polite">
            {!profile && !error && <span>Checking the token vault…</span>}

            {profile?.authenticated && (
              <div className="signed-in">
                {profile.picture && <img src={profile.picture} alt="" />}
                <span>Signed in as {profile.email}</span>
                <a href="/api/auth/signout">Sign out</a>
              </div>
            )}

            {needsSlug && (
              <form className="slug-form" onSubmit={createToken}>
                <label htmlFor="slug">Choose your publishing slug</label>
                <div className="slug-row">
                  <input
                    id="slug"
                    value={slug}
                    onChange={(event) => setSlug(event.target.value)}
                    placeholder="your-slug"
                    pattern="[A-Za-z0-9_-]{3,}"
                    minLength={3}
                    required
                  />
                  <button type="submit" disabled={!slugAvailable || submitting}>
                    {submitting ? "Summoning…" : "Create token"}
                  </button>
                </div>
                <p className={slugAvailable ? "slug-ok" : "slug-bad"}>
                  {slugMessage || "Letters, numbers, dashes, underscores. Minimum 3."}
                </p>
              </form>
            )}
          </section>
        )}

        <div className="command-card">
          <button
            className="copy-button"
            type="button"
            onClick={copyCommand}
            aria-label="Copy install command"
            title="Copy install command"
          >
            {copied ? "✓" : "📋"}
          </button>
          <pre>
            <code>{installCommand}</code>
          </pre>
        </div>
        {profile?.authenticated === false && (
          <div className="bottom-actions">
            <a className="token-button" href="/api/auth/signin/google?redirect=/">
              Get my token!
            </a>
          </div>
        )}
        {error && <p className="error-message">{error}</p>}
      </main>
      <a
        className="made-with-fling"
        href="https://flingit.io"
        target="_blank"
        rel="noopener noreferrer"
      >
        ⚡ Made with Fling
      </a>
    </>
  );
}

export default App;
