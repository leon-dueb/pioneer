# App icon

Two layers of the B6 Gipfelbuch mark for the app icon. Each is a 1024 × 1024 SVG on a transparent canvas, all aligned to the same position, drawn in flat white so the fill is set where they are used.

- `pioneer-icon-layer1-ridge.svg`: the ridge (back layer). It stops at the summit's flank, so nothing shows through the glass.
- `pioneer-icon-layer2-summit.svg`: the summit with its flag (front layer), one outline so the pole meets the peak without a seam.

The app icon drops the double rule of the logo: it reads as stripes at icon size.

`npm run build:icon` (`scripts/build-icon.mjs`, needs a Mac with Xcode 26 or later) assembles them into the Icon Composer document `build/icon.icon`:

- Background: a Gletscherblau gradient, `signal` lifted 18 % towards white at the top (#578aee) to 18 % towards black at the bottom (#295cc0).
- Summit: white, glass, translucency 30 %. Ridge: white at 50 % opacity, glass, translucency 50 %. Neutral shadows.
- No baked highlights or shadows; macOS adds them and derives the Dark, Clear and Tinted appearances.

electron-builder compiles `build/icon.icon` with Xcode's `actool` (Xcode 26 or later on the build machine): macOS 26 and later render it as Liquid Glass, and older macOS gets the icns that `actool` derives from it. The other icons (`build/icon.png`, `resources/icon.png`, `build/icon.ico`, and `build/icon.icns` as a stand-alone fallback) are renders of its Default appearance made with Icon Composer's `ictool`. To change the icon, edit these layers or the colours in the script and run `npm run build:icon`. You can open `build/icon.icon` in Icon Composer to try ideas, but the script overwrites it.
