import { OPERATOR } from "../../data/operator";
import { Email, Gap, List, Operator, Section } from "./parts";

// Beschreibt, was die App wirklich tut. Wer Speicherorte, Dienste oder Felder im
// Profil ändert, ändert auch diesen Text und das Datum.
const UPDATED = "30. Dezember 2026";

export default function Privacy() {
  return (
    <>
      <h1 className="display [--display:clamp(2rem,6vw,3rem)] hyphens-auto">Datenschutzerklärung</h1>
      <p className="mt-3 text-mute">Stand: {UPDATED}</p>

      <Section title="Das Wichtigste">
        <List>
          <li>Du kannst ChemVibe ohne Account ausprobieren. Dann speichern wir keinen Lernstand.</li>
          <li>Mit einem Account speichern wir deinen Namen, deine E-Mail-Adresse und deinen Lernfortschritt.</li>
          <li>Wir zeigen keine Werbung und verkaufen keine Daten.</li>
          <li>Die Besuchsstatistik kommt ohne Cookies aus.</li>
        </List>
      </Section>

      <Section title="Wer verantwortlich ist">
        <Operator />
        <p>E-Mail: <Email /></p>
      </Section>

      <Section title="Wenn du die Seite aufrufst">
        <p>
          Dein Browser sendet bei jedem Aufruf technische Daten an unsere Dienstleister: IP-Adresse, Zeitpunkt, aufgerufene Adresse sowie Browser und
          Betriebssystem. Ohne sie lässt sich die Seite nicht ausliefern. Protokolle dieser Aufrufe werden höchstens sieben Tage aufbewahrt. Sie helfen
          uns, Fehler zu finden und Angriffe abzuwehren.
        </p>
        <p>Unser Server merkt sich IP-Adressen außerdem kurz im Arbeitsspeicher, um zu viele Anfragen auf einmal zu bremsen.</p>
        <p>Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren und stabilen Betrieb (Art. 6 Abs. 1 Buchst. f DSGVO).</p>
      </Section>

      <Section title="Wenn du einen Account hast">
        <p>Wir speichern:</p>
        <List>
          <li>Name, E-Mail-Adresse und Passwort. Das Passwort liegt nur als Hash vor, wir können es nicht lesen.</li>
          <li>den Zeitpunkt der Registrierung und deine Anmeldungen mit IP-Adresse, Land, Browser und Gerät</li>
          <li>deinen Lernstand: XP, Level, Streak, Herzen und Tagesziel</li>
          <li>abgeschlossene Lektionen mit Zeitpunkt, Ergebnis und Dauer</li>
          <li>welche Tagesaufgaben du wann bekommen hast und deine letzte Antwort darauf</li>
          <li>welche Übungsfragen du an welchem Tag beantwortet hast und ob deine letzte Antwort darauf richtig war</li>
          <li>deine Olympiade-Aufgaben: Antworten, Punkte und wann du begonnen und abgegeben hast</li>
          <li>deine Einstellungen, zum Beispiel für den Ton</li>
        </List>
        <p>
          Wir brauchen diese Daten, um dir den Account bereitzustellen (Art. 6 Abs. 1 Buchst. b DSGVO). Du musst keinen Account anlegen. Ohne Name, E-Mail-Adresse
          und Passwort geht es aber nicht, und veröffentlichte Zusatzlektionen siehst du nur angemeldet. Als Name reicht ein Spitzname.
        </p>
        <p>Wenn du dein Passwort zurücksetzt, schicken wir dir dafür eine E-Mail mit einem Link, der eine Stunde gilt.</p>
        <p>Wenn du unter 16 bist, frag bitte deine Eltern, bevor du einen Account anlegst.</p>
      </Section>

      <Section title="Was in deinem Browser liegt">
        <p>ChemVibe legt in deinem Browser nur ab, was die App für ihre Funktionen braucht:</p>
        <List>
          <li>ob du das helle oder dunkle Design nutzt</li>
          <li>eine angefangene Lektion, damit du weiterlernen kannst</li>
          <li>abgeschlossene Lektionen, die ohne Verbindung nicht gespeichert werden konnten, zusammen mit deiner Account-Kennung, bis sie nachgetragen sind</li>
          <li>beim Anmelden und Registrieren die eingetippte E-Mail-Adresse und den Namen, nie das Passwort, bis du angemeldet bist oder den Tab schließt</li>
          <li>Antworten auf Olympiade-Aufgaben, bis sie bei uns gespeichert sind</li>
          <li>ob du schon einmal ein Modell gedreht hast, damit der Hinweis dazu nicht wiederkommt</li>
          <li>nach dem Anmelden eine Sitzungskennung von Appwrite, als Cookie oder im lokalen Speicher, damit du angemeldet bleibst</li>
        </List>
        <p>
          Dafür ist keine Einwilligung nötig (§ 25 Abs. 2 Nr. 2 TDDDG). Du kannst alles in den Einstellungen deines Browsers löschen.
        </p>
      </Section>

      <Section title="Besuchsstatistik">
        <p>
          Mit Appwrite Analytics zählen wir, wie die Seite genutzt wird. Erfasst werden die aufgerufene Seite, die Seite, von der du kommst, angeklickte
          Links nach außen, Scrolltiefe und Verweildauer. Dazu kommen Browser, Betriebssystem, Geräteart, Fenstergröße und der ungefähre Ort (Land,
          Region, Stadt).
        </p>
        <p>
          Dafür wird nichts in deinem Browser gespeichert. Der Ort wird aus deiner IP-Adresse abgeleitet, die IP-Adresse selbst wird nicht mit der
          Statistik gespeichert. Aus ihr und deiner Browserkennung entsteht eine Prüfsumme, die sich jeden Tag ändert. So lässt sich niemand über mehrere
          Tage wiedererkennen, und wir verknüpfen die Statistik nicht mit deinem Account. Nach 180 Tagen werden die Daten gelöscht.
        </p>
        <p>
          Rechtsgrundlage ist unser berechtigtes Interesse, ChemVibe zu verbessern (Art. 6 Abs. 1 Buchst. f DSGVO). Du kannst widersprechen: Schalte in
          deinem Browser „Do Not Track“ ein, dann wird nichts gezählt. Oder schreib uns.
        </p>
      </Section>

      <Section title="Wer uns dabei hilft">
        <List>
          <li>
            <strong>Appwrite</strong> (Appwrite Code Ltd., Israel) liefert die Seite aus und verwaltet Accounts, Datenbank, E-Mails und Statistik. Unser
            Projekt liegt in Frankfurt am Main. Einzelne Unterauftragnehmer, etwa für die Auslieferung der Seite und für E-Mails, sitzen in den USA. Mehr
            dazu in der <a className="link" href="https://appwrite.io/privacy" rel="noreferrer">Datenschutzerklärung von Appwrite</a>.
          </li>
          <li>
            <strong>Heroku</strong> (Heroku, Inc., ein Unternehmen von Salesforce, USA) betreibt den Server, der deinen Lernfortschritt berechnet und
            speichert. Mehr dazu in der{" "}
            <a className="link" href="https://www.salesforce.com/company/privacy/" rel="noreferrer">Datenschutzerklärung von Salesforce</a>.
          </li>
        </List>
        <p>
          Dabei können Daten außerhalb der EU verarbeitet werden. Für Israel gibt es einen Angemessenheitsbeschluss der EU-Kommission, Heroku ist nach dem
          EU-US Data Privacy Framework zertifiziert. Im Übrigen gelten die Standardvertragsklauseln der EU-Kommission.
        </p>
      </Section>

      <Section title="Wie lange wir Daten behalten">
        <p>
          Deine Accountdaten behalten wir, solange du den Account hast. Du kannst ihn jederzeit im Profil unter „Einstellungen“ mit „Account löschen“
          und deinem Passwort löschen. Dein Account und dein gesamter Lernstand werden dann sofort aus unserer Datenbank gelöscht. Das lässt sich nicht
          rückgängig machen.
        </p>
        <p>
          In dem Browser, in dem du den Account löschst, leeren wir auch den lokalen Speicher. Auf anderen Geräten bleiben zum Beispiel das gewählte
          Design, eine angefangene Lektion und nicht gesendete Antworten liegen, bis du sie dort löschst. Technische Protokolle und mögliche Sicherungskopien unserer Dienstleister
          werden erst nach deren Fristen gelöscht. Die Besuchsstatistik ist nicht mit deinem Account verknüpft und bleibt bis zu 180 Tage bestehen.
        </p>
        <p>Möchtest du nur neu anfangen, kannst du dort auch allein deinen Fortschritt löschen.</p>
      </Section>

      <Section title="Deine Rechte">
        <p>Du kannst jederzeit:</p>
        <List>
          <li>erfahren, welche Daten wir über dich haben (Art. 15 DSGVO)</li>
          <li>falsche Daten berichtigen lassen (Art. 16 DSGVO)</li>
          <li>deine Daten löschen oder ihre Verarbeitung einschränken lassen (Art. 17 und 18 DSGVO)</li>
          <li>deine Daten in einem gängigen Format bekommen (Art. 20 DSGVO), deinen Lernstand auch direkt über „Profil exportieren“</li>
        </List>
        <p>
          <strong>Widerspruch:</strong> Verarbeiten wir Daten wegen eines berechtigten Interesses, kannst du dem aus Gründen widersprechen, die sich aus
          deiner besonderen Situation ergeben (Art. 21 DSGVO).
        </p>
        <p>Eine E-Mail genügt: <Email /></p>
        <p>
          Du kannst dich auch bei einer Datenschutz-Aufsichtsbehörde beschweren. Für uns zuständig ist: {OPERATOR.authority ?? <Gap>Aufsichtsbehörde</Gap>}
        </p>
        <p>Wir treffen keine automatisierten Entscheidungen über dich und erstellen keine Profile zu Werbezwecken.</p>
      </Section>
    </>
  );
}
