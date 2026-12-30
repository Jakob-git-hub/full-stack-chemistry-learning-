import { useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useUserProfile } from "../context/UserProfileContext";
import { tintBrowser, useTheme } from "../utils/theme";
import { MAX_HEARTS } from "../utils/hearts";
import { plural } from "../utils/labels";
import { streakOf } from "../utils/streak";
import Groove from "./kit/Groove";
import Icon from "./kit/Icon";
import Logo from "./kit/Logo";
import Popover, { MenuRow } from "./kit/Popover";
import Swap from "./kit/Swap";
import { UnitBall } from "./kit/Paint";

/** Streak und Herzen, in der Kopfzeile und in der Lektion gleich. */
export function Stats({ streak = 0, hearts = MAX_HEARTS }) {
  return (
    <div className="figures flex items-center gap-2.5 font-[650] min-[360px]:gap-4">
      {streak > 0 && (
        <span className="flex items-center gap-1.5">
          <Icon name="flame" />
          <span aria-hidden="true">{streak}</span>
          <span className="sr-only">{plural(streak, "Tag", "Tage")} in Folge gelernt</span>
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <Icon name="heart" filled={hearts > 0} />
        <span aria-hidden="true">{hearts}</span>
        <span className="sr-only">
          {hearts} von {MAX_HEARTS} Herzen
        </span>
      </span>
    </div>
  );
}

function ThemeToggle({ className = "" }) {
  const [theme, setTheme] = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className={`btn-quiet ${className}`}
      aria-label={dark ? "Hellmodus aktivieren" : "Dunkelmodus aktivieren"}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      <Swap id={theme}>
        <Icon name={dark ? "sun" : "moon"} />
      </Swap>
    </button>
  );
}

/** Das eigene Elementsymbol: die ersten zwei Buchstaben des Namens auf einer Kugel. */
function Avatar({ user, size = 40 }) {
  const source = (user.name || user.email || "Du").trim();
  const symbol = source[0].toUpperCase() + (source[1] ?? "").toLowerCase();
  return (
    <svg width={size} height={size} viewBox="-1.04 -1.04 2.08 2.08" aria-hidden="true" className="block shrink-0">
      <UnitBall token="n" />
      <text y=".3" textAnchor="middle" fontSize=".84" fontWeight="800" fill="var(--on-dark)">
        {symbol}
      </text>
    </svg>
  );
}

function AccountMenu({ user, isAdmin, onNavigate }) {
  const { logout } = useAuth();
  const { profile } = useUserProfile();
  const xp = profile?.xp ?? 0;
  const go = (close, target) => () => {
    close();
    onNavigate(target);
  };
  return (
    <Popover
      className="w-72"
      trigger={(props) => (
        <button {...props} aria-label="Account öffnen" className="grid h-11 w-11 place-items-center rounded-full">
          <Avatar user={user} />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-3 pb-4 pt-2">
            <p className="name truncate">{user.name}</p>
            <p className="truncate text-caption text-mute">{user.email}</p>
            <div className="mt-4 flex items-baseline justify-between text-caption">
              <span className="font-[650]">Level {profile?.level ?? 1}</span>
              <span className="figures text-mute">{100 - (xp % 100)} XP bis Level {(profile?.level ?? 1) + 1}</span>
            </div>
            <Groove value={(xp % 100) / 100} minimum={0.04} label="Fortschritt im Level" className="mt-2" />
          </div>
          <MenuRow icon={<Icon name="user" />} onClick={go(close, "profile")}>Profil</MenuRow>
          <MenuRow icon={<Icon name="settings" />} onClick={go(close, "settings")}>Einstellungen</MenuRow>
          {isAdmin && <MenuRow icon={<Icon name="edit" />} onClick={go(close, "admin")}>Admin-Bereich</MenuRow>}
          <div className="mx-3 my-2 h-px bg-ink/10" />
          <MenuRow icon={<Icon name="logout" />} onClick={() => { close(); logout(); }}>Abmelden</MenuRow>
        </>
      )}
    </Popover>
  );
}

const MOBILE = [
  { target: "skilltree", label: "Lernpfad", icon: "bond" },
  { target: "history", label: "Verlauf", icon: "history" },
  { target: "badges", label: "Erfolge", icon: "award" },
  { target: "settings", label: "Einstellungen", icon: "settings" },
  { target: "profile", label: "Profil", icon: "user" },
];

function MobileMenu({ user, isAdmin, onNavigate, onLogin, onLookup }) {
  const { logout } = useAuth();
  const [theme, setTheme] = useTheme();
  const dark = theme === "dark";
  return (
    <Popover
      className="w-[min(20rem,calc(100vw-2.5rem))]"
      trigger={(props, open) => (
        <button {...props} aria-label={open ? "Menü schließen" : "Menü öffnen"} className="btn-quiet -mr-2.5">
          <Swap id={open ? "close" : "menu"}>
            <Icon name={open ? "close" : "menu"} size={24} />
          </Swap>
        </button>
      )}
    >
      {(close) => (
        <nav aria-label="Mobile-Navigation">
          {MOBILE.map(({ target, label, icon }) => (
            <MenuRow key={target} icon={<Icon name={icon} />} onClick={() => { close(); onNavigate(target); }}>
              {label}
            </MenuRow>
          ))}
          {onLookup && (
            <MenuRow icon={<Icon name="book" />} onClick={() => { close({ restoreFocus: true }); onLookup(); }}>
              Nachschlagen
            </MenuRow>
          )}
          <MenuRow icon={<Icon name={dark ? "sun" : "moon"} />} onClick={() => setTheme(dark ? "light" : "dark")}>
            {dark ? "Helles Design" : "Dunkles Design"}
          </MenuRow>
          {isAdmin && (
            <MenuRow icon={<Icon name="edit" />} onClick={() => { close(); onNavigate("admin"); }}>
              Admin-Bereich
            </MenuRow>
          )}
          <div className="mx-3 my-2 h-px bg-ink/10" />
          {user ? (
            <MenuRow icon={<Icon name="logout" />} onClick={() => { close(); logout(); }}>Abmelden</MenuRow>
          ) : (
            <MenuRow icon={<Icon name="arrow-right" />} onClick={() => { close(); onLogin(); }}>Anmelden</MenuRow>
          )}
        </nav>
      )}
    </Popover>
  );
}

const PLACES = [
  { target: "skilltree", label: "Lernpfad" },
  { target: "profile", label: "Profil" },
];

export default function Header({ view, user, isAdmin, show = false, onNavigate, onLogin, onLookup }) {
  useEffect(() => {
    tintBrowser(Boolean(show));
    return () => tintBrowser(false);
  }, [show]);
  const { profile } = useUserProfile();
  return (
    <header className={`relative z-20 mx-auto flex h-[var(--bar)] max-w-page items-center gap-2 px-5 min-[360px]:gap-5 sm:px-8 ${show ? "show" : ""}`}>
      <button
        type="button"
        onClick={() => onNavigate("skilltree")}
        aria-label="ChemVibe, zum Lernpfad"
        className="-ml-1 mr-auto flex min-h-[44px] items-center rounded-control px-1"
      >
        <Logo />
      </button>

      <nav aria-label="Hauptnavigation" className="hidden items-center gap-1 md:flex">
        {PLACES.map(({ target, label }) => (
          <button
            key={target}
            type="button"
            onClick={() => onNavigate(target)}
            aria-current={view === target ? "page" : undefined}
            className="btn-quiet relative px-4 after:absolute after:inset-x-4 after:bottom-1.5 after:h-[3px] after:rounded-full aria-[current=page]:after:bg-ink"
          >
            {label}
          </button>
        ))}
        {onLookup && (
          <button type="button" className="btn-quiet px-4" aria-haspopup="dialog" onClick={onLookup}>
            Nachschlagen
          </button>
        )}
      </nav>

      {profile && !show && <Stats streak={streakOf(profile)} hearts={profile.hearts} />}

      <div className="hidden items-center gap-2 md:flex">
        <ThemeToggle />
        {user ? (
          <AccountMenu user={user} isAdmin={isAdmin} onNavigate={onNavigate} />
        ) : (
          <button type="button" className="btn btn-foam" onClick={onLogin}>
            Anmelden
          </button>
        )}
      </div>
      <div className="md:hidden">
        <MobileMenu user={user} isAdmin={isAdmin} onNavigate={onNavigate} onLogin={onLogin} onLookup={onLookup} />
      </div>
    </header>
  );
}
