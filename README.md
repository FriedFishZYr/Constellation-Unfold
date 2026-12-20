<img align="right" src="extension/icons/icon-128.png" width="76" height="76" alt="">

# Constellation Unfold

**See how far apart the stars in a constellation really are.** Constellation Unfold is a browser extension that adds a 3D atlas to [Stellarium Web](https://stellarium.com/sky/). Turn any of the 88 Western constellations sideways and select a star to see its distance from Earth.

**v1.0.0** · Chrome 116+ and Edge on desktop · [Install locally](#install-locally) · [Try Orion](#try-orion) · [Privacy](PRIVACY.md)

![Orion rotated 48 degrees in the 3D viewer. Rigel and Saiph are highlighted in amber, with their distances from Earth and their separation shown below.](docs/orion.png)

*One line connects Rigel and Saiph in Orion. The two stars are an estimated **241.5 light-years apart**.*

## Install locally

This version runs as an unpacked browser extension. If you already have a built `extension/` folder containing `manifest.json` and `content.js`, skip to step 2.

1. **Build from source.** With Node.js 24 or 26 and npm installed, open a terminal in the folder containing `package.json` and run

   ```sh
   npm ci
   npm run build
   ```

2. **Load the extension.** Open `chrome://extensions` in Chrome or `edge://extensions` in Edge. Enable **Developer mode**, choose **Load unpacked** and select the `extension/` folder. Disable any older copy.
3. **Open [Stellarium Web](https://stellarium.com/sky/)** or reload the sky if it’s already open. Look for **3D Atlas** near the upper right. On a narrow screen, look for the cube icon.

**Want to try it before installing?** After step 1, open `Constellation-Unfold-1.0.0-Preview.html` in your browser. The preview works offline with a sample sky and a simulated Stellarium star card.

## Try Orion

1. Open **3D Atlas**, type **Betelgeuse** and press **Enter**. Orion opens with Betelgeuse selected among its 19 stars.
2. Choose **Earth** to see the familiar outline. Drag the model or move the slider toward **Side** to see which stars lie farther away.
3. Select **Rigel** in the star menu. The amber line connects it to Saiph. Compare Rigel’s distance **From Earth** with its **Separation from Saiph**.
4. Choose **Show in Stellarium** to open Rigel’s star card. In a compact window, look for **Show in sky**. If Stellarium needs to search for the star, it may recenter the view.

You can also start with a star you’ve already selected in Stellarium. Choose **View in 3D** on a supported star card to open its constellation beside the sky at any zoom.

## Unfold the Big Dipper from your sky

Center **Megrez** in Stellarium and fit all seven stars on screen. Choose **Unfold in 3D** on Megrez’s card or **Unfold Big Dipper** in the atlas. When you see **Matched to your sky**, the model starts from the stars’ positions on your screen.

The **toolbar icon** is a shortcut for the seven-star Big Dipper. Use it with the atlas and viewer closed. To explore the full 18-star Ursa Major figure instead, search for **Big Dipper** in the atlas and press **Enter**.

**Seeing Reference view?** The extension couldn’t match all seven stars. Adjust the sky and choose **Try again** if it appears. If you started from the toolbar, close the viewer, center Megrez and click the toolbar icon again.

<details>
<summary>Which other constellations can I unfold from the sky?</summary>

Choose **Unfold in 3D** on a star card for any of these 34 constellations. Fit the entire figure on screen before you start.

Andromeda, Aquila, Ara, Auriga, Boötes, Cancer, Capricornus, Cassiopeia, Centaurus, Cepheus, Columba, Corona Borealis, Crater, Cygnus, Delphinus, Gemini, Grus, Hercules, Hydrus, Lacerta, Leo, Lepus, Libra, Lyra, Monoceros, Pavo, Phoenix, Piscis Austrinus, Sagitta, Sagittarius, Scutum, Ursa Minor, Vela, Volans.

All 88 constellations are available in the atlas, even when they’re outside your current view.

</details>

## Explore the model

| Goal | Controls |
| --- | --- |
| Find a constellation or star | Search by name, abbreviation or catalog number. Try **Boötes**, **TrA** or **HIP 24436**. Press **↓** to focus the first result. |
| Compare the model with the sky | Choose **Window** to keep both visible or **Immersive** to fill the page. |
| Bring distant stars into view | Switch a full constellation from **True scale** to **Compressed**. The distance estimates stay the same. In a compact window, select **Compressed** to restore true scale. |
| Watch the turn again | Choose **Replay**. With reduced motion enabled, **Reset angle** returns immediately to the opening angle. |
| Move or resize the window | Drag the top edge or a corner. With the top bar focused, use arrow keys to move, **Shift** + arrows to resize and **Home** to reset. |
| Return to the sky | Press **Esc** to close one layer at a time. |

## How to read the distances

The dashed outline shows how the pattern would look if every star were equally far away. The lines from that outline to the stars show depth. The amber line follows the constellation drawing. It tells you which two stars you’re comparing, even if they’re hundreds of light-years (ly) apart.

A hollow star has an uncertain distance. Its depth is illustrative, so the viewer leaves out measurements that depend on it. Try **Alnilam** in Orion.

The extension uses Hipparcos-2 estimates. [Merak](data/CREDITS.md#merak-hip-53910) appears at **79.7 ly** here and showed **84.38 ly** in Stellarium Web during testing. The extension’s value agrees with its catalog. The source of the site’s value remains unconfirmed.

## Privacy and compatibility

You can browse the atlas without capturing the sky. When you request a match, the extension processes one frame in your browser. It has no analytics and saves no screenshots. [See what the extension can access](PRIVACY.md).

Constellation Unfold is independent of Stellarium. Its controls are in English and leave the site’s language unchanged.

In Chrome and Edge on macOS, v1.0.0 passed manual checks for toolbar matching, Reference view and star selection in Stellarium. Edge checks also covered site fullscreen, night mode and reduced motion. [See the v1.0.0 test results](docs/DEVELOPMENT.md#v100-browser-checks).

[Catalog sources and credits](data/CREDITS.md) · [Build, test and development guide](docs/DEVELOPMENT.md)

## License

The project's original code is licensed under the [MIT License](LICENSE). Third-party catalog data has separate terms, including CC BY-SA; see [catalog sources and credits](data/CREDITS.md).
