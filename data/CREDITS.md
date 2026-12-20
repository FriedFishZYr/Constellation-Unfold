# Constellation Unfold · Catalog credits

This independent extension uses the following sources. The compiled catalog is a snapshot prepared on 19 December 2026. Star positions and scale are approximate.

## Figures and names

- **Stellarium team, [Western sky culture](https://stellarium.sfo2.cdn.digitaloceanspaces.com/stellarium-web/libswe-1.17.0-57ca8cf6b4/skycultures/western/index.json)**. The [source notice](https://stellarium.sfo2.cdn.digitaloceanspaces.com/stellarium-web/libswe-1.17.0-57ca8cf6b4/skycultures/western/description.md) identifies the text and data as CC BY-SA. We extracted the 88 Western figures from the website's data pack, split paths into indexed segment pairs and retained thin-line flags. We normalized the spelling of Boötes and the code TrA. No illustrations or site screenshots are included.
- **Stellarium team, [Modern sky culture](https://github.com/Stellarium/stellarium/blob/master/skycultures/modern/index.json)**. The [source notice](https://github.com/Stellarium/stellarium/blob/master/skycultures/modern/description.md) specifies CC BY-SA 4.0 for the text and data. The names file contains 242 relevant HIP entries whose English names cite the IAU naming list, reference 12 in the source snapshot. Other labels use HIP identifiers. The [pinned Git blob](https://api.github.com/repos/Stellarium/stellarium/git/blobs/b78f2779588ec2a9c5fd5bd047b787c7e5170ff3) contains the full original index as base64 in the content field. Only star names come from the Modern index. All figure geometry comes from Western.
- The adapted figure and name data in this release are shared under [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/). This notice applies to the adapted data. Third-party components retain their respective notices.

## Astrometry

The source is **F. van Leeuwen (2007), Hipparcos, the New Reduction**, A&A 474, 653. We used the corrected [VizieR catalog I/311, hip2.dat](https://vizier.cfa.harvard.edu/ftp/cats/I/311/ReadMe), dated 16 September 2008. This work used the [VizieR catalogue access tool](https://doi.org/10.26093/cds/vizier) at CDS, Strasbourg, France.

We joined all 691 unique HIP numbers. Four HIP identifiers appear in two figures, giving 695 figure memberships. The Big Dipper is a separate view of seven stars already present in Ursa Major. The 674 line segments cover the 88 Western figures and exclude that duplicate view.

- Coordinates are ICRS directions in degrees at approximate epoch J2000.0, propagated from 1991.25 by proper motion. The magnitude field uses the Hipparcos Hp passband for illustrative marker sizes.
- Parallaxes and their formal uncertainties are in milliarcseconds. For positive measurements with parallax divided by uncertainty at least five, the approximate distance in light-years is 3261.56 divided by parallax. The threshold is a display choice. It does not rule out systematics or multiplicity. In particular, the new reduction gives HIP 65378 (Mizar) a parallax of 38.01 ± 1.71 mas.
- Fourteen stars in eleven figures fall below this threshold. The bundled catalog leaves their distance values empty. A position along a line of sight for layout alone cannot establish a physical separation.

### Merak (HIP 53910)

The Hipparcos-2 entry for Merak gives a parallax of **40.90 ± 0.16 mas**. The v1.0.0 check verified the catalog file against the importer's pinned checksum and reproduced the bundled distance. Dividing 3261.56 by 40.90 gives 79.744743 ly, displayed as **79.7 ly**.

Stellarium Web displayed **84.38 ly** during manual validation. Rounding alone cannot explain the difference. The site's source for this value is unconfirmed. The extension retains the Hipparcos-2 estimate.

## Reproduction

The source bundle includes the generated catalog and names file. Normal use requires no catalog download. To rebuild the data, run `python3 tools/import-catalog.py` from the source root using Python 3.9 or newer. The importer verifies both upstream file hashes before use. To work offline, put the original Web Western index under the filename western.json and the original hip2.dat.gz in a separate input directory and add `--source-dir INPUT_DIRECTORY`. To re-extract the bundled names as well, supply the exact Modern file with `--modern-index MODERN_INDEX_PATH`.
