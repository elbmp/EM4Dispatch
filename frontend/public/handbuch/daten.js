// Karte, Tabellen, Suche und Ausrüstungsliste lesen alle hier. VERSION und DATUM bei jedem Release der Submod anpassen.
// Fahrzeug: [Rufname, Bild, Besatzung, Besonderheiten]. ", " trennt Einträge, Mengen stehen vorn ("4 Atemschutzgeräte").
const VERSION = '0.5.8', DATUM = '28. Dezember 2026';
const RTW = '2 Notfallsanitäter', NEF = '1 Notarzt, 1 Notfallsanitäter', RTH = '1 Pilot, 1 Notarzt, 1 Notfallsanitäter';
const HLF = '1 D-Dienst, 1 Maschinist, 4 Feuerwehrleute', LEITER = '1 Maschinist, 1 Feuerwehrmann';
const WAHL = 'Mit 4: D-Dienst + Maschinist + 2 Feuerwehrleute, Mit 2: Maschinist + 1 Feuerwehrmann';
const HLF_GERAET = '2000 l Wasser, 120 l Schaummittel, 4 Atemschutzgeräte, 2 CSA Form II, 2 Sack Bindemittel, 1 Satz Unterbaumaterial, 1 Spineboard';
const LEITER_GERAET = 'Kaminkehrerwerkzeug, 2 Atemschutzgeräte';
const ELW = 'Alarmstufe erhöhen, Rettungsmittelknappheit, Notarztbegleitung reduzieren';

// x und y: Lage auf dem Stadtplan in Prozent. springer: Fahrzeuge aus dem Pool, frei: Größe des Pools.
const WACHEN = [
  { id: '1', anker: 'wache-1', name: 'Feuer- und Rettungswache 1', ort: 'Innenstadt', bild: 'Wache-1-Innenstadt', x: 38.8, y: 80.1,
    text: ['Die Wache 1 liegt im Süden der Karte. Zum Löschzug gehören hier zwei HLF: Das erste fährt mit sechs Kräften, das zweite mit vier und hat die Tierrettungsbox dabei.',
      'Der KdoW ist mit dem B-Dienst besetzt. Er steht zu Beginn jeder Runde an der Wache oder an einem festen Ort in der Stadt, aber nie am selben wie der OrgL.'],
    poolText: 'GW-AS und GW-SAN teilen sich zwei Springer. Solange eins der beiden Fahrzeuge unterwegs ist, bleibt das andere stehen. Erst bei erhöhter Alarmstufe rücken beide aus.',
    frei: 2, springer: ['01/56-01', '01/96-01'], fz: [
    ['99/04-01', '1-KDOW-1', '1 B-Dienst', 'Alarmstufe erhöhen'],
    ['01/11-01', '1-ELW-1', '1 C-Dienst, 1 Feuerwehrmann', ELW],
    ['01/48-01', '1-HLF-1', HLF, 'Sprungpolster, ' + HLF_GERAET],
    ['01/48-02', '1-HLF-2', '1 D-Dienst, 1 Maschinist, 2 Feuerwehrleute', 'Tierrettungsbox, ' + HLF_GERAET],
    ['01/30-01', '1-DLK-1', LEITER, LEITER_GERAET],
    ['01/83-01', '1-RTW-1', RTW, '1 Spineboard'],
    ['01/56-01', '1-GW-AS-1', '2 Feuerwehrleute', '20 Atemschutzgeräte, 10 CSA Form III, 10 CSA Form II'],
    ['01/96-01', '1-GW-SAN-1', '2 Feuerwehrleute', 'Behandlungsplatz (BHP), 5 Spineboards']] },
  { id: '2', anker: 'wache-2', name: 'Feuer- und Rettungswache 2', ort: 'Bahnstadt', bild: 'Wache-2', x: 18.6, y: 19.8,
    text: ['Die Wache 2 steht in der Bahnstadt im Nordwesten. Sie ist für schwere technische Hilfe zuständig: Rüstwagen, Wechsellader mit Kran und der Abrollbehälter Rüst sind hier untergebracht. Das zweite Löschfahrzeug im Zug ist das TLF.',
      'Der Intensivtransportwagen 02/86-09 fährt nur bei erhöhter Alarmstufe. Er rückt mit einer Kraft aus und holt Notarzt und Notfallsanitäter unterwegs ab.'],
    poolText: 'RW, TLF und der zweite RTW teilen sich vier Springer. Der RW lässt sich vor der Alarmierung auf vier oder zwei Kräfte stellen. Sind keine vier frei, fährt er mit zwei.',
    frei: 4, springer: ['02/52-01', '02/26-01', '02/84-01'], fz: [
    ['02/11-01', '2-ELW-1', '1 C-Dienst, 1 Feuerwehrmann', ELW],
    ['02/48-01', '2-HLF-1', HLF, 'Sprungpolster, ' + HLF_GERAET],
    ['02/30-01', '2-DLK-1', LEITER, LEITER_GERAET],
    ['02/67-01', '2-WLF-K-1', '1 Maschinist', 'Kran, zu hoch für die <a href="#funktionen">Bahnunterführung</a>'],
    ['02/83-01', '2-RTW-1', RTW, '1 Spineboard'],
    ['02/86-09', '2-ITW-9', '1 Notarzt, 2 Notfallsanitäter', 'Infektionstransport, nur bei erhöhter Alarmstufe, 1 Spineboard'],
    ['02/52-01', '2-RW-1', WAHL, 'Rettungsplattform, 2 Sätze Unterbaumaterial, 4 Atemschutzgeräte, 4 CSA Form II, 4 Sack Bindemittel, 1 Spineboard'],
    ['02/26-01', '2-TLF-1', '1 Maschinist, 1 Feuerwehrmann', '5000 l Wasser, 400 l Schaummittel, 2 Atemschutzgeräte'],
    ['02/84-01', '2-RTW-5', RTW, '1 Spineboard']],
    ab: [['AB-Rüst', 'AB-Ruest', '', 'Rettungsplattform, Unterbaumaterial, Rüsthölzer, Eingleiswerkzeug, 1 Spineboard'],
      ['AB-Pumpe', 'AB-Pumpe', '', 'Wasser aus offenem Gewässer'],
      ['AB-Dekon-P', 'AB-Dekon-P', '', 'Dekontamination für Unverletzte']] },
  { id: '3', anker: 'wache-3', name: 'Feuer- und Rettungswache 3', ort: 'Hafen', bild: 'Wache-3', x: 62.9, y: 15.6,
    text: ['Die Wache 3 im Hafen ist ein Neubau. Beide RTW stehen in einer eigenen Halle und fahren seitlich auf den Förstermoor aus. Statt einer Drehleiter gibt es hier eine Teleskopmastbühne. Ihr Schwerpunkt sind Gefahrgut und Wasserrettung.',
      'Auf dem ELW fährt der U-Dienst. Er kann ausgetretene Gefahrstoffe erkunden. Mehrzweckboot und Feuerlöschboot liegen am Anleger im Hafen und werden vom Personal der Wache besetzt.'],
    poolText: 'Einen Springerpool hat die Wache nicht. Nur beim GW-W gibt es eine Wahl: mit Tauchern und D-Dienst zu viert oder ohne Taucher zu zweit.',
    springer: [], fz: [
    ['03/11-01', '3-ELW-1', '1 U-Dienst, 1 Feuerwehrmann', 'Erkundung Gefahrgut, ' + ELW],
    ['03/48-01', '3-HLF-1', HLF, HLF_GERAET],
    ['03/38-01', '3-TMF-1', LEITER, LEITER_GERAET + ', eigene Pumpe'],
    ['03/58-01', '3-GW-W-1', 'Mit Tauchern: D-Dienst + Maschinist + 2 Taucher, Ohne: 2 Feuerwehrleute', 'Tauchausrüstung, Schlauchboot'],
    ['03/66-01', '3-WLF-1', '1 Maschinist', ''],
    ['03/83-01', '3-RTW-1', RTW, '1 Spineboard'],
    ['03/83-02', '3-RTW-2', RTW, '1 Spineboard'],
    ['03/77-02', 'KLB-Bad-Greifszoll', 'höchstens 4', 'MZB Bad Greifszoll, 1 Patient, Gewässer-Ölsperre'],
    ['03/77-01', 'FLB-Oberschwaben', 'höchstens 9', 'FLB Oberschwaben, 9 Patienten']],
    ab: [['AB-Gefahrgut', 'AB-Gefahrgut', '', '2 CSA Form III, 2 CSA Form II, 10 Sack Bindemittel, Abdichtmaterial, Fässer'],
      ['AB-Mulde', 'AB-Mulde', '', 'Becken für ausgebrannte Elektroautos (kommt leer und fasst 6000 l), 42 Plätze für Holzkisten'],
      ['AB-Bindemittel', 'AB-Bindemittel', '', 'Bindemittel für Gewässer']] },
  { id: '4', anker: 'wache-4', name: 'Feuerwache 4', ort: 'Neustadt', bild: 'Wache-4-Neustadt', x: 92, y: 44.2,
    text: ['Die Feuerwache 4 liegt am östlichen Kartenrand in der Neustadt. Neben ELW, HLF und Drehleiter stehen hier das VLF und die Sonderfahrzeuge für Personensuche und Kampfmittelbeseitigung. Auch die Leitstelle Florian Elbstadt hat hier ihren Sitz.',
      'Der organisatorische Leiter Rettungsdienst (OrgL) gehört zur Wache, muss dort aber nicht sein: Zu Beginn jeder Runde steht das Fahrzeug an einem von sechs Orten, fünf davon in der Stadt. Was der OrgL kann, steht im Kapitel <a href="#orgl">Rettungsdienst und OrgL</a>.'],
    poolText: 'Vier Springer teilen sich VLF, GW-RH und KMB. Das VLF lässt sich vor der Alarmierung auf vier oder zwei Kräfte stellen. Mit zwei bleibt Personal für GW-RH oder KMB übrig. Sind keine vier Springer frei, fährt es mit zwei.',
    frei: 4, springer: ['04/49-01', '04/59-01', '04/59-02'], fz: [
    ['04/11-01', '4-ELW-1', '1 C-Dienst, 1 Feuerwehrmann', ELW],
    ['04/48-01', '4-HLF-1', HLF, 'Sprungpolster, ' + HLF_GERAET],
    ['04/30-01', '4-DLK-1', LEITER, LEITER_GERAET],
    ['04/66-01', '4-WLF-1', '1 Maschinist', ''],
    ['97/08-01', '4-ORGL-1', '1 OrgL', 'Sichtung, Patientenablage, Klinikzuweisung'],
    ['04/49-01', '4-VLF-1', WAHL, 'Tierrettungsbox, 750 l Wasser, 4 Atemschutzgeräte, 1 Spineboard'],
    ['04/59-01', '4-GW-RH-1', '2 Rettungshundeführer', '2 Rettungshunde für die Personensuche'],
    ['04/59-02', '4-KMBD-1', '1 Maschinist, 1 Entschärfer', 'Kampfmittelbeseitigung']],
    ab: [['AB-Wasser', 'AB-Wasser', '', '8000 l Wasser, 1000 l Schaummittel, 2 Atemschutzgeräte, Wasserwerfer'],
      ['AB-MANV', 'AB-MANV', '', 'Behandlungsplatz (BHP), 5 Spineboards'],
      ['AB-Dekon-V', 'AB-Dekon-V', '', 'Dekontamination für Verletzte'],
      ['AB-Ölsperre', 'AB-Oel', '', 'Gewässer-Ölsperre']] },
  { id: '64', anker: 'wache-64', name: 'Rettungswache 64', ort: 'ASB, Hansestraße', bild: 'Rettungswache-41-ASB', x: 72.8, y: 71.9,
    text: ['Die Rettungswache des Arbeiter-Samariter-Bundes liegt an der Elbe und gehört zum Bereich der Wache 4. Früher standen ihre Fahrzeuge als 4-RTW und 4-NEF an der Feuerwache. Die Besatzungen tragen die Kleidung des ASB.'], fz: [
    ['64/82-01', '41-NEF-1', NEF, ''],
    ['64/83-01', '41-RTW-1', RTW, '1 Spineboard'],
    ['64/83-02', '41-RTW-2', RTW, '1 Spineboard'],
    ['64/83-09', '41-RTW-9', RTW, 'nur bei erhöhter Alarmstufe, 1 Spineboard']] },
  { id: 'HK', anker: 'wache-hansen-klinik', name: 'Notarztwache Hansen Klinik', ort: 'Domenik Hansen Klinik', bild: 'Notarztwache-42', x: 83.4, y: 94.9,
    text: ['Die Domenik Hansen Klinik im Süden hieß in der Grundmod Hanseklinik. Dort stehen ein Notarzteinsatzfahrzeug und der Intensivtransportwagen. Weil die Besatzung aus dem Klinikbetrieb kommt, dauert das Ausrücken länger: 20 bis 40 Sekunden beim NEF und 75 bis 105 Sekunden beim ITW. Ohne Notarzt ist der ITW nach 30 bis 45 Sekunden unterwegs. Beide Fahrzeuge zählen zur Wache 4.'], fz: [
    ['04/82-02', '42-NEF-1', NEF, ''],
    ['04/87-01', '42-ITW-1', '2 bis 3, davon 2 Notfallsanitäter und auf Wunsch 1 Notarzt', 'Infektionstransport, 1 Spineboard']] },
  { id: 'UK', anker: 'wache-uniklinik', name: 'Notarztwache Uniklinik', ort: 'Universitätsklinikum', bild: 'Notarztwache-21-Uniklinik', x: 20.4, y: 9.3,
    text: ['Das NEF der Uniklinik steht in einer Garage unter dem Hubschrauberlandeplatz. Oben ist Christoph Elbstadt stationiert, eine H145 des ADAC, die in der Grundmod Christoph 82 hieß. Der Hubschrauber startet 90 bis 149 Sekunden nach dem Alarm, aber nur zwischen 8 und 18 Uhr.'], fz: [
    ['02/82-01', '21-NEF-1', NEF, ''],
    ['Christoph Elbstadt', 'Christoph-82', RTH, 'nur von 8 bis 18 Uhr, nicht bei Unwetter, 1 Spineboard']] },
  { id: 'VAW', anker: 'werkfeuerwehr', name: 'Betriebsfeuerwehr VAW', ort: 'VAW, Hafen', bild: 'Werkfeuerwehr-VAW', x: 79.4, y: 12.8,
    text: ['Das Werk VAW im Hafen hat eine eigene Feuerwehr. Die Leute arbeiten im Betrieb. Beim Alarm heult eine Sirene, sie laufen zur Halle, ziehen sich um und steigen ein. Der PKW rückt nach 45 bis 75 Sekunden aus, das KLF nach 55 bis 90 Sekunden.',
      'Wie viele Leute auf dem KLF mitfahren, ist jedes Mal anders. Im Mehrspieler gehört die Betriebsfeuerwehr zur Wache 3.'], fz: [
    ['93/19-01', 'VA99-PKW-1', '1 U-Dienst', 'Erkundung Gefahrgut'],
    ['93/41-01', 'VA99-KLF-1', '2 bis 5, davon 1 Maschinist', '500 l Wasser, 2 Atemschutzgeräte']] },
  { anker: 'extern', name: 'Kräfte von außerhalb', ort: 'außerhalb der Karte',
    text: ['Reichen die eigenen Kräfte nicht, kommen die Freiwilligen Feuerwehren 11 und 31, die Rettungswachen 6 und 7 und Christoph 112 dazu. Die Rettungswachen hießen in der Grundmod 72 und 74, der Hubschrauber Christoph 84. Die beiden RTW der Wache 7 fahren jetzt für die Johanniter und tragen deren Nummer 49. Das NEF der Wache 7 braucht eine Minute länger als sie.',
      'Ohne Leitstelle fordert ein aufgebauter ELW diese Kräfte nach. Mit Leitstelle alarmiert sie der Disponent.'], fz: [
    ['11/48-01', '11-HLF-1', HLF, HLF_GERAET],
    ['11/26-01', '11-TLF-1', '1 Maschinist, 1 Feuerwehrmann', '5000 l Wasser, 400 l Schaummittel, 2 Atemschutzgeräte'],
    ['31/48-01', '31-HLF-1', HLF, HLF_GERAET],
    ['31/68-01', '31-GWL-1', '1 Maschinist, 3 Feuerwehrleute', 'Wasser aus offenem Gewässer, 10 Sack Bindemittel'],
    ['06/82-01', '6-NEF-1', NEF, ''],
    ['06/83-01', '6-RTW-1', RTW, '1 Spineboard'],
    ['06/83-02', '6-RTW-2', RTW, '1 Spineboard'],
    ['07/82-01', '7-NEF-1', NEF, ''],
    ['49/83-01', '7-RTW-1', RTW, 'Johanniter, 1 Spineboard'],
    ['49/83-02', '7-RTW-2', RTW, 'Johanniter, 1 Spineboard'],
    ['Christoph 112', 'Christoph-84', RTH, 'nicht bei Unwetter, 1 Spineboard']] },
  { anker: 'polizei', name: 'Polizei und Stadtwerke', ort: 'auf der Karte',
    text: ['Die Polizei hat sechs Funkstreifenwagen. Neu ist, dass sie die Leitstelle anrufen statt einen Sprechwunsch zu senden (siehe <a href="#funktionen">Weitere Spielfunktionen</a>).',
      'Die Stadtwerke haben außer den beiden Notdienstfahrzeugen jetzt einen Pritschenwagen mit Ladekran vom Bauhof. Er kann Holzkisten aufnehmen und abtransportieren.'], fz: [
    ['FuStW 1', 'Funkstreifenwagen-1', '2 Polizisten', ''],
    ['FuStW 2', 'Funkstreifenwagen-2', '2 Polizisten', ''],
    ['FuStW 3', 'Funkstreifenwagen-3', '2 Polizisten', ''],
    ['FuStW 4', 'Funkstreifenwagen-4', '2 Polizisten', ''],
    ['FuStW 5', 'Funkstreifenwagen-5', '2 Polizisten', ''],
    ['FuStW 6', 'Funkstreifenwagen-6', '2 Polizisten', ''],
    ['Notdienst 1', 'Stadtwerke-Notdienst-1', '1 Techniker', ''],
    ['Notdienst 2', 'Stadtwerke-Notdienst-2', '1 Techniker', ''],
    ['Bauhof-Kran', 'Stadtwerke-Kranwagen', '1 Techniker', 'Kran, 10 Plätze für Holzkisten']] },
];

// Knöpfe unter "Ausrüstung finden", so geschrieben wie bei den Besonderheiten, ohne die Zahl davor.
const MATERIAL = ['Atemschutzgeräte', 'CSA Form II', 'CSA Form III', 'l Wasser', 'l Schaummittel', 'Sack Bindemittel', 'Sprungpolster', 'Tierrettungsbox', 'Rettungsplattform',
  'Unterbaumaterial', 'Eingleiswerkzeug', 'Kaminkehrerwerkzeug', 'Behandlungsplatz (BHP)', 'Spineboards', 'Kran', 'Wasser aus offenem Gewässer', 'Gewässer-Ölsperre', 'Infektionstransport'];
