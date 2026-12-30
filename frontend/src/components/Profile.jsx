import { useState } from "react";
import { useUserProfile } from "../context/UserProfileContext";
import { sendMolecule } from "../utils/motion";
import AchievementBadge from "./AchievementBadge";
import LessonHistory from "./LessonHistory";
import LoadingScreen from "./LoadingScreen";
import CutOut from "./kit/CutOut";
import Icon from "./kit/Icon";
import Tabs from "./kit/Tabs";
import Overview from "./profile/Overview";
import Settings from "./profile/Settings";

const TABS = [
  { id: "overview", label: "Übersicht" },
  { id: "history", label: "Verlauf" },
  { id: "badges", label: "Erfolge" },
  { id: "settings", label: "Einstellungen" },
];

/** Ohne Account gibt es nichts zu zeigen, nur den Weg dorthin. */
function SignedOut({ onLogin, onRegister }) {
  return (
    <div className="mx-auto grid max-w-page items-center gap-8 px-5 pb-12 sm:px-8 md:min-h-[32rem] md:grid-cols-[minmax(0,6fr)_minmax(0,7fr)]">
      <div className="order-last md:order-none">
        <h1 className="display [--display:clamp(2.25rem,5vw,4rem)]">Hier sammelst du, was du baust</h1>
        <p className="mt-4 max-w-[38ch] text-lead text-mute">Mit einem Account bleiben deine Moleküle, XP und dein Streak gespeichert.</p>
        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" className="btn btn-lg btn-core w-full sm:w-auto" onClick={onRegister}>
            Account erstellen
            <Icon name="arrow-right" />
          </button>
          <button type="button" className="btn-quiet w-full sm:w-auto" onClick={onLogin}>
            Anmelden
          </button>
        </div>
      </div>
      <CutOut shape="flask" width={560} height={420} maxScale={1.15} depth={14} className="mx-auto max-w-[24rem] md:max-w-none" />
    </div>
  );
}

export default function Profile({ allLessons = [], user = null, initialTab, onRetryLesson, onBack, onLogin, onRegister, onLogout, onAccountDeleted }) {
  const { profile, loading, getAchievements, getDailyGoalProgress, updateSettings, resetProgress } = useUserProfile();
  const [tab, setTab] = useState(initialTab || "overview");

  if (loading) return <LoadingScreen message="Lade Profil …" />;
  if (!profile) return <SignedOut onLogin={onLogin} onRegister={onRegister} />;

  const start = (lesson, event) => {
    sendMolecule(event);
    onRetryLesson?.(lesson);
  };
  const achievements = tab === "badges" ? getAchievements() : [];

  return (
    <div className="mx-auto max-w-page px-5 pb-20 pt-2 sm:px-8">
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Profil" panelId="profile-panel" />
      <div role="tabpanel" id="profile-panel" aria-labelledby={`profile-panel-${tab}`} className="mt-10 md:mt-12">
        {tab === "overview" && (
          <Overview
            profile={profile}
            name={user?.name || profile.userId}
            lessons={allLessons}
            dailyGoal={getDailyGoalProgress()}
            onStart={start}
            onLearn={onBack}
            onHistory={() => setTab("history")}
          />
        )}
        {tab === "history" && <LessonHistory allLessons={allLessons} onRetry={onRetryLesson} />}
        {tab === "badges" && (
          <>
            <h1 className="display [--display:clamp(2.25rem,4vw,3rem)]">
              {achievements.filter((badge) => badge.unlocked).length} von {achievements.length} Erfolgen
            </h1>
            <ul className="mt-10 grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-3 md:gap-x-10 xl:grid-cols-5">
              {achievements.map((achievement) => (
                <AchievementBadge key={achievement.id} achievement={achievement} />
              ))}
            </ul>
          </>
        )}
        {tab === "settings" && (
          <Settings
            profile={profile}
            user={user}
            updateSettings={updateSettings}
            resetProgress={resetProgress}
            onLogin={onLogin}
            onLogout={onLogout}
            onAccountDeleted={onAccountDeleted}
          />
        )}
      </div>
    </div>
  );
}
