# Änderungen an der Leitstelle

Der Hub und die Startseite von Elbstadt zeigen diese Abschnitte, ausgeliefert über
`adapter.php/v1/changelog`. Neue Einträge kommen nach oben, mit dem Tag, an dem sie live
gehen, und einem kurzen Titel in der Überschrift.

## 2027-01-02 Rückmeldungen, Einsatzleitung und Kliniken neu, BMAs als Kacheln

### Neu

- Rückmeldungen: Fertige Texte wie „Feuer aus“ gehen mit einem Klick raus. Dazu lässt sich wählen, von welchem Fahrzeug die Meldung kommt.
- Eigene Rückmeldungen lassen sich ändern, löschen und oben anheften.
- Der Einsatzleiter FW und RD wird direkt im Einsatz aus den Fahrzeugen vor Ort gewählt.

### Geändert

- Rückmeldungen: Enter sendet, Umschalt+Enter beginnt eine neue Zeile. Jede Meldung steht in einer Zeile, Meldungen des Systems sind zusammengefasst, und die Liste lässt sich auf eigene Meldungen oder Funk eingrenzen.
- Klinik zuweisen: Die Kliniken stehen nach Entfernung, volle am Ende. Die nächste mit freiem Bett ist grün hinterlegt, Balken zeigen die freien Betten.
- Neuer Ton für den dringenden Sprechwunsch (Status 0).

- BMAs und Sprechwünsche stehen als Knöpfe in ein bis drei Spalten, je nach Breite des Fensters.
- Ein Klick auf eine BMA ohne Alarm zeigt die Anlage auf der Karte.
- Die Heatmap in der Statistik ist größer und liegt auf der dunklen Karte. Jeder Einsatz ist als Punkt zu sehen, hell wird es erst bei mehreren Einsätzen am selben Ort.

### Behoben

- In der Heatmap lagen die Einsätze bei Karten mit Rahmen neben ihrem richtigen Ort.

## 2027-01-02 Funk in mehreren Fenstern

### Behoben

- Sprechwünsche und andere Funkmeldungen erscheinen wieder in jedem offenen Fenster, nicht erst nach dem Neuladen. Die
  Anzeige „Funk gestört“ blieb stehen, obwohl die Verbindung in Ordnung war.

## 2027-01-02 Klinik für die Hubschrauber

### Neu
- Elbstadt: Christoph Elbstadt bekommt seine Klinik jetzt wie ein RTW von der Leitstelle und belegt dort ein Bett. Das geht mit der nächsten Version der Mod.
- Elbstadt: Christoph 112 fliegt immer nach Lichtenau und merkt sich sein Bett dort selbst vor. Das Ziel steht am Fahrzeug.

## 2027-01-02 UKELB, Hansenstift und Kunsthalle

### Neu
- Elbstadt: Mit der nächsten Version der Mod haben das UKELB und das Hansenstift eine Brandmeldeanlage. Löst sie aus, erscheint sie bei den anderen Anlagen in der BMA-Tabelle.
- Elbstadt: Das gilt auch für die neue Kunsthalle. Ihre Einsätze „Person unter Skulptur“ und „Deckenteil eingestürzt“ zählen als technische Hilfe.

### Geändert
- Elbstadt: Die Leitstelle kennt die neuen Namen UKELB (bisher Uniklinik) und Hansenstift (bisher D. Hansen Klinik), mit Richtung und Platz in der Klinikliste.
- Elbstadt: Die Betriebsfeuerwehr gehört jetzt zu den Vereinigten Hafenwerken. Sie heißt „Betriebsfeuerwehr VHW“, auch auf den Karten.
- Elbstadt: Neue Fahrzeugbilder für 11-48-01 und 11-25-01 im Design der Freiwilligen Feuerwehr Münsterach, für die Betriebsfeuerwehr und für 02-87-09, 03-66-01, 04-66-01 und 31-48-01.

## 2027-01-01 Alarmstufen in der Statistik, Fenster im Elbstadt-Look

### Neu
- Elbstadt: Die Statistik der Sitzung zeigt unter der Fahrzeugauslastung, welchen Anteil der Spieldauer Alarmstufe, Rettungsmittelknappheit und Notarztreduzierung galten. Die Zeiten stehen auch im PNG-Export.

### Geändert
- Elbstadt: Bei Fahrzeugen der Wachen 6, 7, 11 und 31 zählt die Anfahrt bis zum Kartenrand mit, dahinter steht zum Beispiel „+ 2 min Anfahrt“.
- Elbstadt: Einsatzakte, Statistik, Alarmierung, Klinikzuweisung und alle weiteren Fenster, Menüs und Hinweise haben jetzt das Aussehen von Elbstadt, hell und dunkel. Das gilt auch für das exportierte Bild der Statistik.

## 2027-01-01 Einsatznummern, Status 6 und Entfernungen

### Geändert
- Elbstadt: Einsätze tragen jetzt die kurze Nummer aus dem Spiel. Sie beginnt mit jeder Runde bei 1 und läuft über den Tageswechsel weiter. Ein Einsatz der Leitstelle heißt „neu“, bis das Spiel ihn übernommen hat.
- Elbstadt: Setzt du ein Fahrzeug unterwegs auf Status 6, etwa zum Auffüllen, ist es auf der Wache von selbst wieder in Dienst. Setzt du die 6 erst auf der Wache, bleibt sie, bis du sie aufhebst.

### Behoben
- Elbstadt: Für Fahrzeuge der Wachen 6, 7, 11 und 31 rechnet die Entfernung ab der Stelle, an der sie auf die Karte fahren. Vorher stand bei allen dieselbe Strecke.

## 2027-01-01 Rufnamen

### Geändert
- Elbstadt: Rufnamen stehen jetzt mit Bindestrich, also 64-83-01 statt 64/83-01. Die Suche findet beide Schreibweisen.
- Elbstadt: Auf der Karte heißt der Hafen jetzt auch an den Portalen und an der Verwaltung Elbport.

## 2026-12-31 Karte, Kliniken und Wetter

### Neu
- Elbstadt: Beim RW der Wache 2 und beim GW-W der Wache 3 ist die volle Besatzung gesperrt, solange die Springer oder Taucher mit einem anderen Fahrzeug unterwegs sind. Ein Hinweis nennt das Fahrzeug. Ist RW oder GW-W selbst unterwegs, bleibt die Besatzung, wie sie ist.
- Elbstadt: Neue Einsätze ohne Fahrzeug leuchten in der Liste orange, bis du sie öffnest oder ein Fahrzeug zuteilst.
- Elbstadt: Bei Unwetter steht neben der Spielzeit ein Hinweis. Die Hubschrauber fliegen dann nicht.
- Elbstadt: Ab der nächsten Version der Mod setzt du im Fahrzeugmenü die Status 1, 2, 3, 4 und 6. Lehnt das Spiel ab, steht der Grund dabei, etwa „Patient an Bord“.
- Elbstadt: Die Stadtwerke stehen als „TD“ in der Schnellwahl neben Polizei, Bestatter und Abschlepper.

### Behoben
- Elbstadt: Zu den Kliniken Berg und Lichtenau außerhalb der Karte zeigt die Klinikzuweisung den Weg über die Straße statt der Luftlinie.
- Elbstadt: Die Suche nach ITW zeigt keine Einsatzleitwagen mehr an.
- Ist das Springen der Karte abgeschaltet, bleibt sie auch stehen, wenn du einen Sprechwunsch öffnest oder bestätigst.
- Elbstadt: Fahrzeuge, die zur Klinik Berg oder nach Lichtenau von der Karte gefahren sind, stehen im Status 8 nicht mehr am Kartenrand.
- Die Straßen heißen in den Einsätzen und auf dem Stadtplan jetzt gleich: Auenwerder und Bahnhofstraße.

## 2026-12-30 Kampfmittelbeseitigung und Stadtplan

### Neu
- Elbstadt: Die Kampfmittelbeseitigung gehört ab der nächsten Version der Mod zur Polizei. Du alarmierst sie wie die Stadtwerke über die Suche, mit dem ganzen Namen oder mit KMB. Einen Status meldet sie nicht.
- Elbstadt: Verlegungen heißen ab der nächsten Version der Mod Notfallverlegung oder Intensivverlegung. Bei der Intensivverlegung muss ein Notarzt mit.
- Elbstadt: VLF 01-49-01 und KdoW 99-01-01 haben ihr Bild. Die Stimme Thorsten sagt beide an.
- Elbstadt: Busbahnhof, Tankstelle und die Betriebsfeuerwehr stehen auf dem Stadtplan.

### Behoben
- Elbstadt: Auch die Stadtpläne und Einsatzpläne zeigen jetzt die heutige Wache 2, die Nummern 41 und 42 und die D. Hansen Klinik.

## 2026-12-29 Rufnamen und Fahrzeugsuche

### Neu
- Elbstadt: Die Fahrzeuge sind nach ihren neuen Rufnamen gruppiert. Die Notarztwachen, der KdoW und der OrgL stehen bei ihrer neuen Nummer.
- Die Fahrzeugsuche kennt auch die Fahrzeugart. "HLF" oder "Drehleiter" findet alle passenden Fahrzeuge.
- In den Anzeigeeinstellungen lässt sich abschalten, dass die Karte beim Öffnen eines Einsatzes dorthin springt.
- Der Alarmmonitor meldet eine Sprechaufforderung mit einem kurzen Ton.
- Elbstadt: Die Stimme Thorsten sagt auch die Nummern an, die mit der nächsten Version kommen: TLF 25, KLF 49, B-Dienst 99-03-01 und RTW 02-85-01.
- Elbstadt: Neues Fahrzeugmenü. Ist ein Einsatz offen, merkt ein Klick auf das Fahrzeug es vor, ein zweiter nimmt es zurück. Alles Weitere steht im Menü der rechten Maustaste.
- Elbstadt: Fahrzeuge in Status 3 und 4 lassen sich auf einen anderen Einsatz ziehen. Über die rechte Maustaste öffnet sich dafür ein Fenster mit Suche, der nächste Einsatz steht oben.
- Elbstadt: Externe Wachen stehen je Bereich in einer Gruppe. Der GW-RH steht bei der Feuerwehr.
- Die Leitstelle ist auch über lst.elbmp.de erreichbar und zeigt dort gleich das Zeichen von Elbstadt.
- Oben links steht in Elbstadt "Elbstadt112". Bei allen anderen Mods heißt die Leitstelle jetzt "EM4Dispatch", mit dem Zeichen des Hubs.

### Handbuch
- Das Handbuch steht jetzt auf elbmp.de/handbuch. Alte Links führen automatisch dorthin.
- Neue Seite "Brandmeldeanlagen": Ablauf, alle 13 Anlagen auf dem Stadtplan und Lagekarten mit den Meldern.
- Das Handbuch sieht jetzt aus wie die Startseite. Auf schmalen Bildschirmen liegen die Seiten in einem Menü.
- Die Suche findet auch Neuigkeiten zu Elbstadt, Hub und Leitstelle. Sie öffnet sich mit Strg+K und schlägt schon vor dem Tippen etwas vor.
- Neu beschrieben sind der Landeplatz für den Hubschrauber, der Schaumangriff und das Verladen von Kisten.

## 2026-12-28 Rufnamen der Feuerwehr

### Neu
- Elbstadt: Die Feuerwehr hat Rufnamen nach OPTA. Weil die Nummer allein nichts über das Fahrzeug sagt, steht der Typ daneben, zum Beispiel "HLF".

### Behoben
- Eigene Layouts gehen nicht mehr verloren, wenn zwei Fenster der Leitstelle offen sind.

## 2026-12-27 Elbstadt und neue Ansagen

### Neu
- Der Submod heißt jetzt Elbstadt. Name, Zeichen und Begrüßung der Leitstelle richten sich danach, AUBMP bleibt wie bisher.
- Der Rettungsdienst von Elbstadt hat Rufnamen nach OPTA, mit dem Fahrzeugtyp dahinter.
- Alarmmonitor: In Elbstadt sagt Thorsten die Fahrzeuge an.

### Verbessert
- Desktop-Meldungen kommen, sobald die Seite nicht im Vordergrund ist. Vorher musste sie ganz verdeckt sein.

### Behoben
- Die Ansagen mit der Stimme Konrad sind wieder zu hören.

## 2026-12-22 ITW ohne Notarzt

### Neu
- Der ITW der Wache 42 lässt sich mit oder ohne Notarzt alarmieren.
- Beim Alarmieren ist vorausgewählt, was das Spiel meldet: die Besatzung des ITW und der Behälter auf dem Wechsellader.
- Das Handbuch zum Submod ist online.

### Verbessert
- Updates der Leitstelle unterbrechen laufende Sitzungen nicht mehr.

## 2026-12-17 Anrufe von Streifenwagen

### Neu
- Ruft ein Streifenwagen an, blinkt der Eintrag blau und trägt den Hinweis "Anruf". Ein Sprechwunsch blinkt weiter rot.

## 2026-12-13 Karte von AUBMP

### Behoben
- Sitzungen mit AUBMP zeigen wieder die Karte von AUBMP statt der des Submods.

## 2026-12-11 Funkprotokoll

### Neu
- Meldungen ohne Status haben im FMS-Protokoll ein eigenes Zeichen, zum Beispiel für Bahn, Schiff oder eine Alarmstufe.

### Behoben
- Nach einem Update lädt sich eine offene Leitstelle einmal selbst neu, wenn ihr Dateien fehlen.

## 2026-12-10 Schneller alarmieren

### Neu
- Suche mit Anzahl: "2 hlf 1 dlk" merkt die nächsten zwei HLF und eine DLK vor und sagt, was fehlt.
- Freie Fahrzeuge lassen sich aus der Liste in den Einsatz ziehen.
- Tasten: F2 springt in die Suche, F3 alarmiert, F4 springt ins Feld für die Rückmeldung.

### Verbessert
- Suchergebnisse sind nach Fahrstrecke zum Einsatz sortiert.
- Die Fahrzeugliste zeigt, wie lange ein Status schon gilt. Die obere Leiste zeigt, wie viele Sprechwünsche warten.
