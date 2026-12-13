# AppIcon

The app icon: the Gipfelbuch mark in three layers on a graphite tile. The shipped icons, the macOS `build/icon.icns` included, are flat renders that `npm run build:icon` makes from the layer SVGs in Assets → App icon. The card also sketches how the layers would look as Liquid Glass (macOS 26) if they are taken into Apple's Icon Composer.

- Layers, back to front: double rule (flat, `ink` ~70 %), summit (glass, `signal`), flag (glass, `signal`). Background: neutral graphite gradient #262626 → #0f0f0f.
- Provide flat fills only. Icon Composer adds the glass, highlights, shadows and the Default, Dark, Clear and Tinted appearances.
- Shipped icons: the flat Default appearance. macOS gets the tile on Apple's icon grid (824 of 1024 px), Windows and Linux the full 1024 tile.
