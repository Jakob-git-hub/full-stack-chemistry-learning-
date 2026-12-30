# Tagesaufgabe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Täglich eine Ankreuzfrage aus einer geschafften Lektion, mit 10 XP und Streak.

**Architecture:** Das Frontend wählt die Frage (`utils/daily.js`), das Backend prüft die Antwort gegen die gespeicherte
Lektion und schreibt XP, Streak und `daily` ins Profil. Eine zweite Antwort am selben Tag ändert nichts.

**Tech Stack:** FastAPI, React, Appwrite.

**Spec:** docs/superpowers/specs/2026-12-30-tagesaufgabe-design.md

## Global Constraints

- UI-Texte und Kommentare deutsch; Baukasten-Tokens, hell und dunkel; Demo-Modus läuft weiter.
- XP bestimmt nur das Backend. Das Appwrite-Feld `daily` (Text, optional) muss vor dem Deploy bestehen.

## Review Focus

- Doppelt gesendet oder zweiter Tab: zählt einmal, die App zeigt die gespeicherte Antwort.
- Lektion am selben Tag wiederholt, dann Tagesaufgabe: Der Tag zählt genau einmal.
- Netzfehler: Auswahl bleibt, Meldung, erneut versuchen.
- Kaputtes oder fehlendes `daily`: gilt als leer.
- Beantwortete Lektion inzwischen gelöscht: Die Karte fehlt, statt abzustürzen.

### Task 1: Backend `POST /daily`

**Files:** `backend/main.py`, `backend/test_main.py`, `APPWRITE_SETUP.md`

**Interfaces:** Body `{lesson_id: str, section: int | null, option_id: str}`, Antwort: Profil-Dokument.
`daily` = JSON `{date, lessonId, section, optionId, correct, xp, seen: {"<lessonId>:<section|->": date}}`.

- [ ] Tests: richtig (+10 XP, Streak), falsch (0 XP, Streak), zweimal am Tag, Lektion nicht geschafft (400), keine Ankreuzfrage (400), Wiederholung zählt für den Streak
- [ ] `_next_streak(profile, today) -> int`, `_completed_lessons(profile) -> list[dict]`, Endpunkt; `daily` in `FRESH_PROGRESS`

### Task 2: Auswahl und Speichern im Frontend

**Files:** `frontend/src/utils/daily.js`, `services/profileApi.js`, `services/profileData.js`, `context/UserProfileContext.jsx`

**Interfaces:** `dailyTask({ lessons, completed, daily }, now) -> { lesson, section, challenge, answer } | null`,
`answerDaily(userId, { lessonId, section, optionId })`, `profile.daily`

- [ ] Tests: älteste Lektion zuerst, Wechsel zwischen Lektionen, heutige Antwort, nichts geschafft, gelöschte Lektion

### Task 3: Karte

**Files:** `components/DailyTask.jsx`, `lesson/Choices.jsx` (`solution`), `LearningPath.jsx`, `App.jsx`, `legal/Privacy.jsx`

- [ ] Tests: Antwort abschicken, Erklärung danach, Fehler mit zweitem Versuch
- [ ] Im Browser ansehen: hell, dunkel, Telefon
