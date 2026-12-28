import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useUserProfile } from "../context/UserProfileContext";

// ---------------------------------------------------------------------------
// SVG-Icons (ersetzen Emojis)
// ---------------------------------------------------------------------------
const IconUser = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21v-2a4 4 0 00-4-4H9a4 4 0 00-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const IconLogout = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

const IconFire = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M8.33 9.18a6 6 0 0110.68 0c0 4.46-5.11 7.22-5.34 7.89-.21.63-.85 2.22-2.17 2.22-1.32 0-1.96-1.59-2.17-2.22-.23-.67-5.34-3.43-5.34-7.89z" />
  </svg>
);

const IconHeart = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
  </svg>
);

const IconLightning = ({ className = "" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M13 10V3L4 14h7v7l9-11h-7z" />
  </svg>
);

// ---------------------------------------------------------------------------
// User Menu Component (Header)
// ---------------------------------------------------------------------------
export default function UserMenu({ onProfile }) {
  const { user, logout } = useAuth();
  const { profile } = useUserProfile();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const xp = profile?.xp || 0;
  const level = profile?.level || 1;
  const streak = profile?.streak || 0;
  const hearts = profile?.hearts ?? 3;

  return (
    <div className="relative" ref={menuRef}>
      {/* User Button */}
      <button
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="true"
        aria-expanded={open}
        className="btn-press flex items-center gap-3 px-4 py-2.5 rounded-2xl glass border border-[var(--chemvibe-border)] hover:bg-[var(--chemvibe-glass-strong)] transition-colors"
      >
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[var(--chemvibe-rose)] to-[var(--chemvibe-amber)] flex items-center justify-center text-white font-bold text-sm shadow-md">
          {user.name?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase() || "U"}
        </div>
        <div className="hidden sm:block text-left">
          <p className="text-sm font-semibold text-[var(--chemvibe-ink)]">{user.name}</p>
          <p className="text-xs text-[var(--chemvibe-muted)] flex items-center gap-1">
            Level {level} <IconLightning className="w-3 h-3" /> {xp} XP
          </p>
        </div>
        <svg className="w-4 h-4 text-[var(--chemvibe-muted)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown */}
      {open && (
      <div
        id="user-dropdown"
          className="absolute right-0 mt-3 w-60 rounded-2xl glass-strong border border-[var(--chemvibe-border)] py-3 z-50 shadow-[var(--chemvibe-shadow)]"
        >
          <div className="px-4 py-3 border-b border-[var(--chemvibe-border)]">
            <p className="font-semibold text-[var(--chemvibe-ink)]">{user.name}</p>
            <p className="text-xs text-[var(--chemvibe-muted)] truncate">{user.email}</p>
          </div>

          <div className="px-4 py-3 border-b border-[var(--chemvibe-border)]">
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-[var(--chemvibe-muted-soft)]">Level</span>
              <span className="font-bold text-[var(--chemvibe-indigo)]">{level}</span>
            </div>
            <div className="h-2 bg-[var(--chemvibe-bg-secondary)] rounded-full overflow-hidden border border-[var(--chemvibe-border)]">
              <div
                className="h-full bg-gradient-to-r from-[var(--chemvibe-indigo)] to-[var(--chemvibe-rose)] transition-all"
                style={{ width: `${(xp % 100)}%` }}
              />
            </div>
            <p className="text-xs text-[var(--chemvibe-muted-soft)] mt-1 text-right">{xp % 100} / 100 XP</p>
          </div>

          <div className="px-4 py-3 border-b border-[var(--chemvibe-border)] grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-[var(--chemvibe-amber-soft)]">
              <IconFire className="text-xl text-[var(--chemvibe-amber)]" />
              <p className="font-bold text-[var(--chemvibe-amber)]">{streak}</p>
              <p className="text-xs text-[var(--chemvibe-muted-soft)]">Streak</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--chemvibe-rose-soft)]">
              <IconHeart className="text-xl text-[var(--chemvibe-rose)]" />
              <p className="font-bold text-[var(--chemvibe-rose)]">{hearts}</p>
              <p className="text-xs text-[var(--chemvibe-muted-soft)]">Leben</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--chemvibe-indigo-soft)]">
              <IconLightning className="text-xl text-[var(--chemvibe-indigo)]" />
              <p className="font-bold text-[var(--chemvibe-indigo)]">{xp}</p>
              <p className="text-xs text-[var(--chemvibe-muted-soft)]">XP</p>
            </div>
          </div>

          {onProfile && (
            <button
              onClick={() => {
                setOpen(false);
                onProfile();
              }}
              className="w-full px-4 py-2 text-left text-[var(--chemvibe-ink)] font-medium hover:bg-[var(--chemvibe-bg-secondary)] rounded-xl mx-2 mt-2 flex items-center gap-2 transition-colors"
            >
              <IconUser className="w-4 h-4" />
              Profil
            </button>
          )}

          <button
            onClick={() => {
              setOpen(false);
              logout();
            }}
            className="w-full px-4 py-2 text-left text-[var(--chemvibe-rose)] font-medium hover:bg-[var(--chemvibe-rose-soft)] rounded-xl mx-2 mt-2 transition-colors flex items-center gap-2"
          >
            <IconLogout className="w-4 h-4" />
            Abmelden
          </button>
      </div>
      )}
    </div>
  );
}