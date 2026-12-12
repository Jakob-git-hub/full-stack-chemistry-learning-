import Header from "./Header";

// ---------------------------------------------------------------------------
// BaseView – Ein gemeinsames Shell-Layout für alle App-Ansichten.
//
// Konzept: "Das Labor-Tagebuch" – warm creme Papier, Labor-Tinten-Akzente,
// schwebende Glasapparate (Orbs) und ein konsistenter Header. Stellt den
// main-Bereich bereit und eliminiert duplizierte Wrapper-JSX.
// ---------------------------------------------------------------------------
export default function BaseView({
  children,
  view,
  user,
  isAdmin,
  onMenuItem,
  onLogin,
  onProfile,
  preloaderDone,
}) {
  return (
    <div className="min-h-screen relative text-[var(--chemvibe-ink)]">
      {/* Labor-Tagebuch Raster (Papier-Textur) */}
      <div className="chemvibe-grid" aria-hidden="true" />
      {/* Schwebende Glasapparate (Orbs) – immer sichtbar, Dark Mode leuchtet mehr */}
      <div className="chemvibe-orb chemvibe-orb--flask" aria-hidden="true" />
      <div className="chemvibe-orb chemvibe-orb--beaker" aria-hidden="true" />
      <div className="chemvibe-orb chemvibe-orb--vial" aria-hidden="true" />
      <div className="chemvibe-orb chemvibe-orb--testtube" aria-hidden="true" />

      {!preloaderDone ? null : (
        <Header
          view={view}
          user={user}
          isAdmin={isAdmin}
          onMenuItem={onMenuItem}
          onLogin={onLogin}
          onProfile={onProfile}
        />
      )}
      <main>{children}</main>
    </div>
  );
}
