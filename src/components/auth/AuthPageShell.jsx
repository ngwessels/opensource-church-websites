/**
 * Shared chrome for staff, OAuth, and donor auth pages.
 * Uses parish branding when available so the four sites stay consistent.
 *
 * @param {object} props
 * @param {{ name?: string | null, tagline?: string | null, logoUrl?: string | null }} [props.branding]
 * @param {string} [props.eyebrow]
 * @param {string} [props.footer]
 * @param {import("react").ReactNode} props.children
 */
export function AuthPageShell({
  branding,
  eyebrow = "Parish website",
  footer = "Secure access for parish staff and invited users.",
  children,
}) {
  const parishName = branding?.name || "Parish website";
  const tagline = branding?.tagline;
  const logoUrl = branding?.logoUrl;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[oklch(0.97_0.012_85)] text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_oklch(0.93_0.03_85)_0%,_transparent_55%),radial-gradient(ellipse_at_bottom_right,_oklch(0.94_0.025_200)_0%,_transparent_50%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-primary"
      />

      <header className="relative z-10 px-4 pt-8 sm:px-6 sm:pt-10">
        <div className="mx-auto flex w-full max-w-md flex-col items-center text-center">
          {logoUrl ? (
            // Parish logos are remote Firebase URLs and vary by site.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt=""
              className="mb-3 h-14 w-14 rounded-full object-cover ring-1 ring-foreground/10 sm:h-16 sm:w-16"
            />
          ) : (
            <div
              aria-hidden="true"
              className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/15 sm:h-16 sm:w-16"
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
                <path d="M11 3h2v6h6v2h-6v10h-2V11H5V9h6V3z" />
              </svg>
            </div>
          )}
          <p className="text-[0.7rem] font-semibold tracking-[0.18em] text-primary uppercase">
            {eyebrow}
          </p>
          <p
            className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[1.7rem]"
            style={{ fontFamily: "var(--font-theme-display), ui-serif, Georgia, serif" }}
          >
            {parishName}
          </p>
          {tagline ? (
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">{tagline}</p>
          ) : null}
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-start justify-center px-4 py-8 sm:items-center sm:px-6 sm:py-10">
        <div className="w-full max-w-md rounded-2xl bg-card p-6 shadow-[0_18px_50px_-24px_rgba(40,32,20,0.45)] ring-1 ring-foreground/10 sm:p-8">
          {children}
        </div>
      </main>

      <footer className="relative z-10 px-4 pb-6 text-center text-xs text-muted-foreground sm:pb-8">
        {footer}
      </footer>
    </div>
  );
}
