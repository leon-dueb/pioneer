# AppIcon

The app icon: the Gipfelbuch summit and flag as Liquid Glass (macOS 26) on a Gletscherblau ground. The card is a CSS approximation; the real icon is the Icon Composer document `build/icon.icon` that `npm run build:icon` assembles from the layer SVGs in Assets → App icon.

- Layers, back to front: ridge (glass, white at 50 %), summit with flag (glass, white). Background: Gletscherblau gradient #578aee → #295cc0, derived from `signal`.
- No double rule: the logo keeps it, the icon drops it because it reads as stripes at icon size.
- Provide flat fills only. macOS adds the glass, highlights, shadows and the Dark, Clear and Tinted appearances.
- macOS before 26 gets an icns that Xcode's `actool` derives from the document when electron-builder packs the app. Windows and Linux get a render of the Default appearance made by Icon Composer's `ictool`.
