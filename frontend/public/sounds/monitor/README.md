# Alarmmonitor-Gongs

`gong-stuttgart.wav` ist die Standardauswahl „Gong Stuttgart“. Die Datei wurde
für den Alarmmonitor bereitgestellt und wird unverändert lokal ausgeliefert.

`gong-hamburg.wav` ist als „Gong Hamburg“ auswählbar. Die bereitgestellte Datei
wird unverändert lokal ausgeliefert und ist keine Standardauswahl.

`feuerwehr-gong-soundxpro.mp3` bleibt als „Feuerwehr-Gong“ auswählbar und stammt
von SoundXPro:

- Titel: „Feuerwehr Gong“
- Quelle: https://soundxpro.com/sounds/feuerwehr-gong
- Auf der Quellseite als lizenzfrei und kommerziell nutzbar ausgewiesen

Die Datei wird lokal ausgeliefert, damit jeder Alarmmonitor denselben Klang verwendet
und die Wiedergabe nicht von der Erreichbarkeit der Quellseite abhängt.

`sprechaufforderung.wav` ist der kurze Zweiklang vor einer Sprechaufforderung,
selbst erzeugt (1060 und 1400 Hz).

## Sprachansage

`tts-konrad/` enthält vorab erzeugte Bausteine der ElevenLabs-Stimme
„Konrad Fichte“. Die enthaltenen Funkrufnamen entsprechen exakt den regulären
Fahrzeugen aus `4_LST/AUBMP.cfg`. Versteckte Sammel- und Aktions-Einheiten wie TD,
FuSTW oder FS_LST werden nicht als Wachfahrzeuge angesagt. Jeder Funkrufname wird
als vollständige Aufnahme gesprochen; der Browser setzt nur die fertigen
Fahrzeugnamen zur Ansage zusammen.
Zahlen stehen im Text als Wörter („zwei, T L F, eins“), sonst liest die
Stimme „1.“ als „erste“. Buchstabenkennungen verwenden die klassische deutsche Buchstabiertafel, also zum
Beispiel Anton, Berta und Cäsar.

Nach dem Gong beginnt die Stimme mit „Einsatz für“. Mehrere Fahrzeugnamen folgen
ohne Verbindungswort und mit ungefähr 0,5 Sekunden Pause aufeinander.

Fehlende Dateien erzeugt `scripts/generate-monitor-tts.py` über die ElevenLabs-API,
der Schlüssel kommt aus `ELEVENLABS_API_KEY`. Vorhandene Dateien bleiben, `--force`
erzeugt alle neu. Zur Laufzeit gibt es keine Verbindung zu einem Sprachdienst.

`tts-marvin/` ist eine eigene Aufnahme mit denselben Rufnamen und demselben
Intro, als m4a statt mp3. Welche Stimme läuft, wählt der Monitor in den
Alarmton-Einstellungen unter „Stimme“. Ohne eigene Wahl spricht Thorsten in
Elbstadt und Konrad in jeder anderen Mod.
Fehlt einer Stimme ein Rufname, bleibt nur das betroffene Fahrzeug stumm.

`tts-thorsten/` spricht die freie Stimme Thorsten-Voice (CC0,
https://github.com/thorstenMueller/Thorsten-Voice) über Piper, ohne Dienst und
ohne Schlüssel. Sie nennt die Fahrzeuge von Elbstadt nach OPTA, also
„vierundsechzig, zweiundachtzig, eins“ für 64/82-01. Deren Aufnahmen
heißen nach dem Rufnamen (`01_48_01.mp3`), weil die AUBMP dieselben IDs hat.
Neu erzeugen:

    pip install piper-tts
    python scripts/generate-monitor-tts.py --voice thorsten --model de_DE-thorsten-high.onnx

Das Modell liegt unter https://huggingface.co/rhasspy/piper-voices.

`tts-thorsten/call.mp3` sagt „Sprechaufforderung für“. Konrad und Marvin haben diese
Aufnahme nicht, dort folgt der Rufname direkt auf den Ton.

## Frühere Vorschläge

Die Dateien sind unter CC0 1.0 veröffentlicht und wurden unverändert von
Wikimedia Commons übernommen.

- `gong-kurz.ogg`: „Gong or bell vibrant (short)“, Stephan, 5,6 Sekunden,
  https://commons.wikimedia.org/wiki/File:Gong_or_bell_vibrant_(short).ogg
- `gong-weich.ogg`: „Meditation Gong“, Marble Toast, 15,8 Sekunden,
  https://commons.wikimedia.org/wiki/File:Meditation_Gong.ogg

Lizenz: https://creativecommons.org/publicdomain/zero/1.0/
