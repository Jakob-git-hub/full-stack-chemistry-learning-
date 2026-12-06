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
  maxWidth = "max-w-6xl",
  py = "py-6 sm:py-8",
}) {
  return (
    <div className="min-h-screen bg-[var(--chemvibe-bg)] text-[var(--chemvibe-ink)]">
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
      <main className={`${maxWidth} mx-auto px-4 sm:px-6 ${py}`}>
        {children}
      </main>
    </div>
  );
}
