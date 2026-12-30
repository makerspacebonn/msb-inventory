# Personenbezogene Daten im MSB Inventar

Stand: 16. Dezember 2026 (zuerst 8. November 2026). Grundlage für die Datenschutzerklärung des MakerSpace Bonn e.V. (DSGVO): welche personenbezogenen Daten die Inventar-App speichert, wozu, wer sie sieht und wie lange sie bleiben. Abschnitt 5 nennt, was der Verein noch entscheiden oder ergänzen muss; Abschnitt 6 ist ein Textvorschlag zum Übernehmen.

**Betrieb:** Die App läuft unter zeug.makerspacebonn.de auf einem privat betriebenen Server bei DigitalOcean im Rechenzentrum in Frankfurt am Main (Region FRA1, bestätigt 30.11.2026). Der Betrieb erfolgt im Auftrag des Vereins; dafür gibt es einen Auftragsverarbeitungsvertrag zwischen Verein und Betreiber. Die Daten gehören dem Verein. DigitalOcean ist ein US-Unternehmen; ein Zugriff aus den USA ist nicht ausgeschlossen. Grundlage dafür sind das EU-US Data Privacy Framework bzw. Standardvertragsklauseln (wie im Auftragsverarbeitungsvertrag beschrieben).

Diese Übersicht beschreibt die App und die Protokolle des Servers, auf dem sie läuft (Abschnitt 4).

## 1. Übersicht

| Daten | Wozu | Wer sieht sie | Wie lange |
|---|---|---|---|
| Konto: Name, E-Mail-Adresse, Link zum Profilbild, Rolle (Benutzer/Admin), Zeitpunkt der Anlage | Anmelden, Rechte, Anzeige, wer etwas geändert hat | Admins; der Name erscheint im Änderungsprotokoll | Bis ein Admin das Konto löscht (siehe 5.1) |
| Anmeldesitzungen: IP-Adresse, Browser-Kennung, Ablaufzeit | Angemeldet bleiben, Missbrauch erkennen | Admins | Laufen 7 Tage nach der letzten Nutzung ab und werden 30 Tage danach automatisch gelöscht |
| Verknüpfung mit dem Login-Dienst (Kanidm): Konto-Kennung, Zugangs- und Identitäts-Token | Anmeldung über den Login-Dienst des Vereins | Admins die Konto-Kennung; Token nur in der Datenbank | Solange das Konto besteht |
| Passwort (nur für Konten mit Passwort statt Login-Dienst) | Anmeldung | Niemand: nur als Hash gespeichert | Solange das Konto besteht |
| Änderungsprotokoll: wer wann welches Item oder welche Location angelegt, geändert oder gelöscht hat, mit den Werten davor und danach | Nachvollziehen und Rückgängigmachen von Änderungen | Angemeldete Mitglieder | Unbegrenzt |
| Statistik „Änderungen pro Person“ | Überblick, wer sich am Inventar beteiligt | Angemeldete Mitglieder | Berechnet aus dem Änderungsprotokoll, keine eigenen Daten |
| Fotos von Items und Locations | Gegenstände und Orte wiedererkennen | Alle, die die App aufrufen | Bis sie in der App ersetzt oder gelöscht werden; auch danach bleiben die Dateien erhalten, damit Änderungen rückgängig gemacht werden können |
| Etikettenbogen: die zum Drucken gesammelten Items und Locations, ob gerade gesammelt wird, das nächste freie Etikett je Bogenart (seit 27.11.2026) | Etiketten auf einem Gerät sammeln (z.B. Handy) und auf einem anderen drucken | Die Person selbst; Admins auf der Seite des Kontos | Bis sie die Liste leert; wird mit dem Konto gelöscht. Nicht in Backups |
| Ausleihen von Mitgliedern (seit 13.12.2026): wer welches Item von wann bis wann ausleiht oder ausleihen will, wann es zurückkam; bei mehreren zusammen auf Wunsch wofür (Freitext, z.B. „Sommerfest“) | Wissen, wo ein Item ist und wann es wieder da ist | Wann ein Item weg ist: alle; wer es hat: die Person selbst und alle mit dem Recht, Ausleihen zu verwalten (Admins und von ihnen Benannte) | Unbegrenzt als Verlauf; wird mit dem Konto gelöscht |
| Ausleihen an Externe (seit 13.12.2026): Name und Telefon oder E-Mail der Person oder Organisation ohne Konto, wer die Ausleihe eingetragen hat | Gegenstände zurückbekommen | Alle mit dem Recht, Ausleihen zu verwalten | Unbegrenzt als Verlauf; es gibt noch kein Löschen in der App (siehe 5.7) |
| Erinnerungs-E-Mails (seit 13.12.2026): welche Erinnerung wann verschickt wurde, als Kennung aus Art und Nummer der Ausleihe, ohne Namen oder Adressen | Jede Erinnerung nur einmal schicken | Niemand in der App | 60 Tage, dann löscht die App sie. Nicht in Backups |
| Backups: Konten, Änderungsprotokoll, Inventar, Statistik und alle Fotos als ZIP-Datei | Wiederherstellung nach Datenverlust | Admins | 90 Tage, dann löscht die App sie; die neuesten drei bleiben, bis es neuere gibt |
| Kennungen gelöschter Konten: die zufällige Kennung und der Zeitpunkt der Löschung, ohne Name und E-Mail-Adresse | Damit ein gelöschtes Konto beim Wiederherstellen eines Backups gelöscht bleibt | Niemand in der App; in Backups enthalten | Unbegrenzt |

Fotos zeigen Gegenstände und Orte. Personen sind darauf nicht beabsichtigt, können aber zufällig zu sehen sein.

## 2. Weitergabe an andere

- **Google (Gemini):** Für die KI-Beschreibung eines Items und für die Suche per Foto wird das Foto an Google gesendet und dort ausgewertet. Mitgeschickt werden nur das Foto und die Liste der Kategorien und häufigen Schlagworte, keine Angaben zu Personen. Die Fotos der Suche per Foto werden von der App nicht gespeichert. Die App nutzt einen bezahlten API-Zugang; nach den Bedingungen für bezahlte Zugänge verwendet Google die Eingaben nicht zur Verbesserung eigener Dienste und verarbeitet sie als Auftragsverarbeiter; der [Vertrag dazu](https://business.safety.google/processorterms/) ist Teil der [Bedingungen](https://ai.google.dev/gemini-api/terms) (Fassung vom 23.03.2026, geprüft 08.12.2026). Zur Erkennung von Missbrauch protokolliert Google Eingaben und Antworten für begrenzte Zeit, möglicherweise in jedem Land, in dem Google Standorte hat. Google ist ein US-Unternehmen; die Verarbeitung kann außerhalb der EU stattfinden, Grundlage sind das EU-US Data Privacy Framework bzw. Standardvertragsklauseln.
  Seit 08.12.2026 lässt sich einstellen, welche KI-Modelle die App nutzt (`AI_MODELS`, siehe [AI.md](AI.md)). Antwortet eines nicht, geht dasselbe Foto an das nächste in der Liste. Dieser Abschnitt und der Textvorschlag gelten, solange nur Gemini eingestellt ist; mit anderen Modellen müssen alle eingestellten Anbieter hier genannt werden.
- **Login-Dienst des Vereins (Kanidm):** Bei der Anmeldung übermittelt er Name, E-Mail-Adresse, Profilbild und Gruppen an die App. Die Gruppen entscheiden, ob jemand Admin ist; sie werden nicht gespeichert, nur die Rolle.
- **E-Mail-Server des Vereins (seit 13.12.2026, nur wenn eingerichtet):** Erinnerungen an Rückgaben gehen per E-Mail an die Person, die ausgeliehen hat (am Tag vor dem Ende und jeden Tag, solange es überfällig ist), bei Externen nur, wenn sie eine E-Mail-Adresse angegeben haben. Alle mit dem Recht, Ausleihen zu verwalten, bekommen an Tagen mit Überfälligem eine Übersicht mit Item, Name der Person und Fälligkeit. Die E-Mails enthalten den Namen des Items und einen Link darauf.
- **Discord (seit 16.12.2026, nur wenn ein Admin einen Webhook eingetragen hat):** Jede Ausleihe wird ab ihrem Beginn in einem Discord-Kanal des Vereins gepostet: Name und Foto des Items mit Link (das Foto wird mit dem Post zu Discord hochgeladen), Zeitraum, bei mehreren zusammen wofür, und „an Externe“, wenn sie an jemanden ohne Konto ging. Nie, wer ausleiht. Bei der Rückgabe wird der Post gelöscht und ein kurzer Post „Wieder da“ gesendet, den die App nach 7 Tagen löscht. Angekündigte Ausleihen werden erst gepostet, wenn sie beginnen. Discord ist ein US-Unternehmen; wer den Kanal sehen kann, regelt der Verein in Discord.
- **Etikettendrucker:** Druckaufträge enthalten Name und QR-Code eines Items oder einer Location, keine Angaben zu Personen.

## 3. Cookies und Speicher im Browser

- **Anmelde-Cookies** (`better-auth.session_token` und, für 5 Minuten zwischengespeichert, `better-auth.session_data` mit Name und E-Mail-Adresse): nur nach der Anmeldung, technisch nötig, um angemeldet zu bleiben. Signiert, damit sie nicht gefälscht werden können.
- **„Kurz mithelfen“ ausgeblendet** (`msb-home-help-hidden`, seit 16.12.2026): nur nach Klick auf „Ausblenden“ auf der Startseite, merkt sich das für 7 Tage auf diesem Gerät. Enthält keine Angaben zu Personen.
- **Lokaler Speicher des Browsers:** zuletzt benutzte Locations, Bogenart und Druckerkorrektur für den Etikettendruck (je Drucker verschieden, daher pro Gerät) sowie die zum Ausleihen gesammelten Items (nur ihre Nummern, seit 13.12.2026). Bleibt auf dem Gerät, enthält keine Angaben zu Personen. Die Auswahl der Etiketten selbst liegt seit 27.11.2026 auf dem Server (siehe Etikettenbogen in Abschnitt 1).
- **Kamera beim Zurückgeben per Scan (seit 13.12.2026):** nur nach Erlaubnis im Browser; das Kamerabild wird nur im Browser nach Etiketten durchsucht, nicht gespeichert und nicht verschickt. Zum Server geht nur, welche Items zurückkommen.
- **Gesehene Anleitungen** (`msb-guides-seen`, seit 28.12.2026): erst wenn ein Anleitungsvideo angesehen oder die Box auf der Startseite ausgeblendet wurde, merkt sich für ein Jahr auf diesem Gerät, welche Videos die Startseite nicht mehr anbietet. Enthält keine Angaben zu Personen.
- Keine Tracking- oder Werbe-Cookies, keine Analyse-Dienste, keine eingebundenen Inhalte anderer Anbieter (Schriften, Skripte, Karten).
- Einzige Ausnahme: Das Profilbild angemeldeter Mitglieder lädt der Browser von der Adresse, die der Login-Dienst angibt (normalerweise der Login-Dienst des Vereins selbst).

## 4. Bewusst nicht gespeichert

- **Aufrufe von Item-Seiten** werden nur als Anzahl pro Item und Tag gezählt. Damit jemand pro Stunde nur einmal zählt, merkt sich der Server eine Stunde lang im Arbeitsspeicher, wer ein Item gesehen hat: bei Angemeldeten die Konto-Kennung, sonst einen Hash aus IP-Adresse und Browser, der jeden Tag und bei jedem Neustart anders ist. Nichts davon wird in der Datenbank gespeichert; die IP-Adresse selbst wird nirgends abgelegt.
- **Suchen** werden nur als Anzahl pro Tag gezählt, ohne Suchbegriff und ohne Person.
- **Schutz vor Missbrauch:** Damit niemand die Statistik verfälschen, hohe KI-Kosten verursachen oder den Speicher füllen kann, merkt sich der Server im Arbeitsspeicher die Zeitpunkte von gezählten Suchen und Aufrufen (bis etwa zwei Stunden) sowie von KI-Anfragen und hochgeladenen Fotos (bis etwa zwei Tage). Zugeordnet sind sie bei Angemeldeten der Konto-Kennung, sonst einem Hash wie bei den Aufrufen. Nichts davon wird in der Datenbank gespeichert, und ein Neustart löscht es.
- **Datenbankabfragen** werden nicht protokolliert (nur wenn es zur Fehlersuche ausdrücklich eingeschaltet wird, und dann ohne Werte). Bis November 2026 wurden alle Abfragen mit ihren Werten protokolliert; diese Protokolle sind gelöscht, siehe 5.4.

**Was die Protokolle auf dem Server enthalten** (seit Version 0.5.17, aufbewahrt für etwa 14 Tage):
- **Zugriffe (Proxy):** Der Proxy vor der App protokolliert jeden Zugriff mit Zeitpunkt, IP-Adresse, aufgerufener Adresse (bei Suchen mit dem Suchbegriff) und Browser, auch ohne Anmeldung.
- **Datenbank:** Bei Fehlern kann sie einzelne Werte protokollieren, selten auch Kontodaten.
- **Anfragen (App):** Zeitpunkt, aufgerufene Seite oder Funktion, Ergebnis und Dauer, mit einer zufälligen Kennung pro Anfrage. Nicht dabei sind die Person, die IP-Adresse, Suchbegriffe und Konto-Kennungen.
- **Unerwartete Fehler (App):** Die Person bekommt die Kennung der Anfrage als Fehler-ID angezeigt; im Protokoll steht, was wo fehlgeschlagen ist. Werte aus Datenbankabfragen, E-Mail-Adressen und Zugangsdaten werden vor dem Schreiben entfernt.
- **Bis Version 0.5.16** standen bei jeder Anmeldung die Gruppen der Person im Protokoll und bei Datenbankfehlern auch Werte aus der Abfrage, z.B. Namen von Items, selten Kontodaten. Diese Protokolle sind gelöscht, siehe 5.4.

## 5. Offene Punkte für den Verein

In Klammern: der passende Eintrag im [Backlog](./Backlog.md).

1. **Konten löschen (PRIV-002):** ~~Die App hat keine Funktion, ein Konto zu löschen.~~ Gelöst 08.12.2026: Unter „Konten“ im Menü sehen Admins, was die App über eine Person speichert (Auskunft, Art. 15 DSGVO), und können das Konto löschen (Art. 17 DSGVO). Sitzungen, Login-Verknüpfungen und Etikettenbogen werden mit gelöscht. Änderungen am Inventar bleiben im Änderungsprotokoll, als „Gelöschter Benutzer“ und mit der zufälligen Kennung des Kontos. Nicht erfasst sind vorhandene Backups (siehe 5.5), Protokolle des Servers (siehe 5.4) und der Zugang beim Login-Dienst des Vereins; wer sich damit wieder anmeldet, bekommt ein neues Konto. Offen für den Verein: wer Anfragen annimmt und bearbeitet.
2. **Abgelaufene Sitzungen (PRIV-003):** ~~Sie bleiben mit IP-Adresse und Browser in der Datenbank.~~ Gelöst 08.12.2026: Die App löscht sie 30 Tage nach dem Ablauf, beim Start und danach einmal am Tag. Backups enthalten keine Sitzungen.
3. **Google Gemini (PRIV-004):** ~~Prüfen, mit welchem Konto und zu welchen Bedingungen die App Gemini nutzt.~~ Geklärt 30.11.2026: bezahlter API-Zugang, Google nutzt die Eingaben nicht zur Verbesserung eigener Dienste. Ergänzt 08.12.2026: Der Vertrag zur Auftragsverarbeitung ist Teil der Bedingungen, ein eigener Abschluss ist nicht nötig. Der Auftragsverarbeitungsvertrag zwischen Verein und Betreiber nennt Google als Unterauftragnehmer (bestätigt 08.12.2026). Die mögliche Übermittlung in die USA (Google, DigitalOcean) ist in Abschnitt 2, im Abschnitt „Betrieb“ und im Textvorschlag genannt.
4. **Server-Protokolle (PRIV-005):** ~~Klären, wie lange der Server die Ausgaben der App und Zugriffsprotokolle aufbewahrt.~~ Gelöst 09.12.2026: Protokolle der App, der Datenbank und des Proxys werden nach etwa 14 Tagen automatisch gelöscht. Die älteren Protokolle wurden bei der Umstellung gelöscht.
5. **Backups (PRIV-006):** ~~Festlegen, wie lange Backups aufbewahrt werden.~~ Gelöst 09.12.2026 (ab Version 0.5.18): Die App löscht Backups nach 90 Tagen; die neuesten drei bleiben immer, damit es etwas zum Wiederherstellen gibt. Gelöschte Konten kommen beim Wiederherstellen nicht zurück. Nicht erfasst sind heruntergeladene Kopien und Dateien, die jemand von Hand in den Backup-Ordner gelegt hat: Darum muss sich kümmern, wer sie angelegt hat.
6. **Rechtsgrundlage und Aufbewahrung des Änderungsprotokolls (PRIV-007):** Festlegen, auf welcher Grundlage die Namen im Änderungsprotokoll gespeichert und Mitgliedern gezeigt werden (z.B. berechtigtes Interesse an einem nachvollziehbaren Inventar), und ob Einträge nach einer bestimmten Zeit gelöscht werden.
7. **Ausleihen und Externe (PRIV-008):** Ausleihen bleiben als Verlauf ohne Frist; bei Externen auch Name und Kontakt. Offen für den Verein: wie lange der Verlauf bleiben soll und wann Name und Kontakt von Externen gelöscht werden (z.B. einige Monate nach der Rückgabe).

## 6. Textvorschlag für die Datenschutzerklärung

> **Inventar-App**
>
> Für die Verwaltung unseres Inventars betreiben wir eine eigene Web-App unter zeug.makerspacebonn.de. Sie läuft in unserem Auftrag auf einem Server bei DigitalOcean in Frankfurt am Main; mit dem Betreiber besteht ein Auftragsverarbeitungsvertrag. DigitalOcean ist ein US-Unternehmen, ein Zugriff aus den USA ist daher nicht ausgeschlossen (Grundlage: EU-US Data Privacy Framework bzw. Standardvertragsklauseln). Für die Statistik werden Aufrufe und Suchen nur als Anzahl gezählt, ohne IP-Adresse oder Suchbegriff zu speichern.
>
> Mitglieder melden sich über unseren Login-Dienst an. Dabei speichern wir Name, E-Mail-Adresse, Profilbild und die Rolle in der App, außerdem die IP-Adresse und den verwendeten Browser, bis 30 Tage nach dem Ablauf der Anmeldung. Wenn Mitglieder Gegenstände oder Orte anlegen, ändern oder löschen, speichern wir, wer die Änderung wann vorgenommen hat, damit Änderungen nachvollzogen und rückgängig gemacht werden können. Diese Angaben sehen angemeldete Mitglieder.
>
> Fotos von Gegenständen können zur automatischen Beschreibung und für die Suche per Foto an Google (Gemini) übermittelt werden. Dabei werden keine Angaben zu Personen übermittelt. Wir nutzen einen bezahlten Zugang, bei dem Google die Fotos in unserem Auftrag verarbeitet und nicht zur Verbesserung eigener Dienste verwendet; zum Schutz vor Missbrauch speichert Google sie für begrenzte Zeit. Die Verarbeitung kann auch außerhalb der EU erfolgen, z.B. in den USA (Grundlage: EU-US Data Privacy Framework bzw. Standardvertragsklauseln).
>
> Ausleihen werden in unserem Discord-Kanal gepostet, mit Gegenstand, Foto und Zeitraum, aber ohne Namen der ausleihenden Person. Nach der Rückgabe wird der Post gelöscht; der Hinweis auf die Rückgabe nach 7 Tagen.
>
> Bei jedem Zugriff, auch ohne Anmeldung, protokolliert der Server Zeitpunkt, IP-Adresse, aufgerufene Adresse (bei Suchen mit dem Suchbegriff) und Browser. Bei Fehlern können die Protokolle in Einzelfällen auch Inhalte aus dem Inventar oder Kontodaten enthalten. Sie dienen nur dem sicheren Betrieb und der Fehlerbehebung und werden nach etwa 14 Tagen gelöscht.
>
> Die App setzt nur technisch notwendige Cookies für die Anmeldung und zwei, die sich ausgeblendete Hinweise und gesehene Anleitungen merken; keine Tracking-Cookies. Zur Sicherung erstellen wir Backups, die auch die genannten Kontodaten enthalten. Sie werden nach 90 Tagen gelöscht, bis auf die jeweils neuesten drei.
>
> *[Speicherdauer, Rechtsgrundlage und Ansprechpartner ergänzen, siehe Abschnitt 5.]*
