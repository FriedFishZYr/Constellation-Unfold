# Building and testing Constellation Unfold

For installation and a first tour of the sky, see the [extension guide](../README.md#install-locally).

## Local build

Use Node.js 24 or 26 and npm. From the directory containing `package.json`, run

```sh
npm ci
npm run build
npm test
```

The build creates the unpacked Manifest V3 extension in `extension/` and the standalone `Constellation-Unfold-1.0.0-Preview.html` in the project root. Git excludes generated scripts, notices and the preview. The manifest and icons are part of the source. After editing source files, rebuild before running tests, then reload the extension and the sky tab.

## v1.0.0 browser checks

All 69 automated tests passed, including the check for bundled notices. The packaging update left the extension scripts unchanged. Earlier manual checks on live Stellarium Web found no functional failures in the following paths on macOS.

| Browser | Observed behavior |
| --- | --- |
| Edge and Chrome | Toolbar capture matched the visible Big Dipper. Away from the Dipper, the viewer opened in Reference view. In Edge, the instructions prompted the tester to center Megrez and show all seven stars. |
| Edge | Unfold on Megrez matched the sky, including in site fullscreen. Orion opened with 19 stars. Rotation, the slider, star selection, scale switching, Window and Immersive modes worked. Show in Stellarium selected Merak. Night mode applied to the atlas and viewer. The panel remained usable at 175% zoom. |
| Edge with Reduce Motion | Orion opened directly at 48°. Reset angle replaced Replay and returned the view to 48° after manual adjustment to 90°. |
| Chrome | Show in Stellarium selected Dubhe. Searching for Betelgeuse returned Orion with the star selected. The panel remained usable at 150% zoom. |

These checks cover the listed desktop paths. Physical touch devices and screen readers remain untested for this release.

**Catalog observation.** [Merak (HIP 53910)](../data/CREDITS.md#merak-hip-53910) displayed 79.7 ly in the extension and 84.38 ly on the site. The Hipparcos-2 parallax reproduces the extension’s distance. The source of Stellarium Web’s value is unconfirmed.

## What changed since v0.9.0

The atlas remembers searches, sorting and scroll position while you explore. Compact views keep the compressed scale visible and show one message for an uncertain distance. The viewer cancels stale star lookups. The toolbar worker loads only the seven star directions needed for the Big Dipper.

## Source and verification

- `src/` contains ES modules for the overlay, sky capture, pattern matching, 3D projection and Canvas 2D rendering. Edit these sources instead of generated scripts.
- `tools/build.mjs` bundles the viewer, worker and page bridge with esbuild. The toolbar worker receives only the seven directions it needs. The full source catalog remains in `data/`.
- `npm test` runs local geometry, matching, rendering, DOM, bridge and worker tests. `tests/fixtures/edge.json` provides measured coordinates used by tests and the preview.
- `node tools/benchmark.mjs` times the detector on a fixed 4K sample and reports bundle sizes. It excludes browser capture, pattern matching and rendering.

## Optional browser checks

The Playwright check loads the unpacked extension in a disposable Chromium profile with intercepted page requests and a simulated host. It checks the atlas, page bridge, seven-star alignment and all uncertain stars at desktop and narrow widths.

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
node tools/check-browser.mjs
```

The offline checks cannot verify the live site's current markup or camera. For a live check in a separate profile, try a standard view, an in-place match and a Show in Stellarium action. The optional Electron drivers in `tools/verify.cjs` and `tools/survey.cjs` require a graphical environment, network access and the English site.

In the standalone preview, open Orion and compare Earth and Side. Select Alnilam to check the uncertain-distance display. To exercise the seven-star match, close the atlas, rotate the sample sky and choose **Unfold in 3D** on Megrez. The preview uses seven measured positions on an illustrative background.

## Bundled notices

The build copies the [project MIT license](../LICENSE) to `extension/LICENSE.txt` alongside `THREE-LICENSE.txt`, the [catalog credits](../data/CREDITS.md) and the [privacy notice](../PRIVACY.md). The standalone preview embeds both licenses and the catalog credits in an HTML comment. Keep all four notices in the extension ZIP, with `manifest.json` at the archive root.
