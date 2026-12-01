# ChemVibe

Eine interaktive Plattform zum Lernen organischer Chemie.

## Struktur

- `frontend/` – React-/Vite-Frontend
- `backend/` – FastAPI-Dienst für Lektionen
- `chem_spider/` – Scrapy-Spider für Chemiequellen
- `tech-stack.md` – Architektur und Coding-Richtlinien

## Lokale Einrichtung

1. Erzeuge fehlende lokale Env-Dateien aus den Vorlagen:

   ```sh
   bash scripts/setup-env.sh
   ```

   Das Skript überschreibt keine vorhandenen Env-Dateien. Trage echte Zugangsdaten nur in lokale `.env`-Dateien ein; committe sie nicht.
2. Starte das Frontend:

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

3. Für das Backend fülle `backend/.env` aus, installiere `backend/requirements.txt` und starte `uvicorn main:app --reload` aus `backend/`.
4. Für den Spider fülle `chem_spider/.env` aus und installiere `spider-requirements.txt`.

Ohne Appwrite-Konfiguration startet das Frontend im Demo-Modus und speichert den Lernfortschritt lokal.