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

Neue Fotos in den passenden Ordner unter `public/images/<Kategorie>/` legen
(z. B. `public/images/Weihnachten/`) und danach optimieren:

```sh
npm run images
```

Das Skript wandelt alle Bilder in WebP um (max. 1920 px, EXIF-Drehung wird
übernommen) und verschiebt die unveränderten Originale nach `originals/`.
Dieser Ordner ist per `.gitignore` ausgeschlossen und wird nicht deployt,
die Fotos bleiben also lokal im Projekt erhalten.

- `npm run images -- --dry-run` – nur anzeigen, was passieren würde
- `npm run images -- --max=1600 --quality=80` – Größe/Qualität anpassen
- Erneutes Ausführen ist ungefährlich: bereits optimierte Bilder werden übersprungen.

## Nächste Schritte

- Weitere Seiten unter `src/pages/` anlegen (z. B. `about.astro` → `/about`)
- Komponenten in `src/components/` erstellen und in Seiten einbinden
- [Astro-Dokumentation](https://docs.astro.build) für Guides und API
