export default function LoadingScreen({ message }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-screen items-center justify-center bg-[var(--chemvibe-bg)] px-4 text-center"
    >
      <div className="flex flex-col items-center gap-3">
        <div
          aria-hidden="true"
          className="w-12 h-12 border-4 border-[var(--chemvibe-indigo-soft)] border-t-[var(--chemvibe-indigo)] rounded-full animate-[orb-pulse_1.5s_linear_infinite]"
        />
        <p className="text-[var(--chemvibe-ink-secondary)] font-medium">
          {message}
        </p>
      </div>
    </div>
  );
}
