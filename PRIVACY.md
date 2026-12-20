# Privacy in Constellation Unfold

Constellation Unfold runs locally in your browser on [Stellarium Web](https://stellarium.com/sky/). It has no account, analytics or tracking. It loads no remote code and makes no network requests of its own.

## When does it read the sky?

| Your action | What the extension reads |
| --- | --- |
| Browse **3D Atlas** or open **View in 3D** | The extension uses its built-in catalog. It reads no sky image. |
| Select an object in Stellarium | It reads the name and identifiers on the object card to offer the relevant 3D buttons. |
| Choose **Unfold in 3D**, **Unfold Big Dipper** or **Try again** | It reads one frame from the sky canvas to locate the stars. |
| Click the extension’s toolbar icon on Stellarium Web | It captures the visible tab once to match the Big Dipper. It masks detected object cards before locating stars. |

The toolbar shortcut uses `activeTab`, the extension’s only declared permission. The extension processes each frame in memory and never saves or uploads the image. **Replay** reuses the matched positions for the current figure without taking another image.

When you click the toolbar icon, Constellation Unfold checks the active tab’s URL to confirm that you are on Stellarium Web before it captures a frame. It does not save a record of the URLs you visit.

## What changes in Stellarium?

Selecting a star in the 3D viewer highlights it there. **Show in Stellarium** asks the site to select it too. If direct selection fails, the extension can enter the star’s HIP number in Stellarium’s empty search field. The site handles the search and may recenter the sky.

Choosing a link in **Data & credits** opens the named external source.

## What does the extension remember?

The atlas keeps your search, sorting and scroll position while the viewer is open. Window size and position last until the page reloads. The extension saves no search history or settings between visits.

The standalone preview works offline with a sample sky and a simulated object card. Constellation Unfold is independent of Stellarium.

Constellation Unfold’s use and transfer of information obtained through Google APIs complies with the Chrome Web Store User Data Policy, including its [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use).
