# Veldwerk

Webapp voor landmeters: werkdag en uren per werkorder (met locatie-pin en reistijd), metingen met status, veldnotities met foto's, takenlijst en een export mogelijkheid van al deze gegevens.

Alle gegevens blijven op je eigen telefoon (in de browseropslag). Maak regelmatig een back-up via Instellingen → Back-up. In de Android-app kan dat automatisch naar je eigen Pi met Clippy; het adres en de sleutel komen van Clippy en staan niet in deze code.


## Op je telefoon zetten

- **Android (Chrome):** open de link, menu ⋮ → *App installeren* of *Toevoegen aan startscherm*.
- **iPhone (Safari):** open de link, Deel → *Zet op beginscherm*. Gebruik de app daarna altijd via het icoon op je beginscherm.

Sta locatie toe als daarom gevraagd wordt.

## Bestanden

- `index.html`: de app
- `lib.js`: ZIP, Excel en het schrijven van GPS-gegevens in foto's (zonder externe libraries)
- `herstel.js`: veilig terugzetten van een back-up (eerst apart zetten en controleren, dan wisselen)
- `app2.js` t/m `app6.js`: kwaliteitsdienst, meetlocaties, back-up, zoeken en tekenen
- `sw.js`, `manifest.webmanifest` en de iconen: installeren en offline werken

## Nieuwe versie

Verhoog `VERSION` in `sw.js` bij elke wijziging, zodat telefoons de nieuwe versie ophalen.
