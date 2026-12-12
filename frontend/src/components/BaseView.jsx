import Header from "./Header";

// ---------------------------------------------------------------------------
// BaseView – Ein gemeinsames Shell-Layout für alle App-Ansichten.
//
// Verwendet Header einmalig und stellt einen konsistenten main-Bereich bereit.
// Eliminiert die duplizierte Header- und Wrapper-JSX, die zuvor in jedem
// View-Render-Funktion in App.jsx inline stand.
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
    <div className="min-h-screen relative bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)] overflow-hidden">
      {/* Floating ambient orbs – nur im Dark Mode sichtbar */}
      <div className="chemvibe-orb chemvibe-orb--rose" aria-hidden="true" />
      <div className="chemvibe-orb chemvibe-orb--indigo" aria-hidden="true" />
      <div className="chemvibe-orb chemvibe-orb--amber" aria-hidden="true" />
      <div className="chemvibe-orb chemvibe-orb--emerald" aria-hidden="true" />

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
