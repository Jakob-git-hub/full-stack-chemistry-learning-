import Header from "./Header";

// ---------------------------------------------------------------------------
// BaseView – gemeinsames Shell-Layout (Kopfzeile + main) für alle App-Ansichten.
// ---------------------------------------------------------------------------
export default function BaseView({ children, ...headerProps }) {
  return (
    <div className="min-h-screen relative text-[var(--chemvibe-ink)]">
      <Header {...headerProps} />
      <main>{children}</main>
    </div>
  );
}
