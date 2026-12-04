# Häkelei

Eine Website gebaut mit [Astro](https://astro.build).

## Projektstruktur

- `src/pages/` – Seiten (jede `.astro`-Datei wird zu einer Route)
- `src/layouts/` – Wiederverwendbare Layouts
- `src/components/` – UI-Komponenten (optional anlegen)
- `public/` – Statische Dateien (Bilder, Fonts, etc.)

## Befehle

| Befehl              | Aktion                                      |
|---------------------|---------------------------------------------|
| `npm install`       | Abhängigkeiten installieren                 |
| `npm run dev`       | Dev-Server starten (z. B. http://localhost:4321) |
| `npm run build`     | Produktions-Build erstellen                 |
| `npm run preview`   | Lokale Vorschau des Builds                  |

## Bilder

Neue Fotos in den passenden Ordner unter `originals/<Kategorie>/` legen
(z. B. `originals/Weihnachten/`) und dann `originals/Bilder-aktualisieren.cmd`
doppelklicken (oder `npm run images:sync`). Das Skript erzeugt daraus
WebP-Dateien unter `public/images/<Kategorie>/` (max. 1920 px, EXIF-Drehung
wird übernommen). Videos werden unverändert kopiert, die Originale bleiben
unangetastet und es wird nichts gelöscht.

- `npm run images:sync -- --dry-run` – nur anzeigen, was passieren würde
- `npm run images:sync -- --force` – alles neu konvertieren
- `npm run images` – einmaliger Import: optimiert Fotos, die direkt in
  `public/images/` liegen, und verschiebt die Originale nach `originals/`.
- Erneutes Ausführen ist ungefährlich: unveränderte Dateien werden übersprungen.

## Nächste Schritte

- Weitere Seiten unter `src/pages/` anlegen (z. B. `about.astro` → `/about`)
- Komponenten in `src/components/` erstellen und in Seiten einbinden
- [Astro-Dokumentation](https://docs.astro.build) für Guides und API
