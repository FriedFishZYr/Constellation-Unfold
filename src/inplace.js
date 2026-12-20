// Figures that may open from measured positions on the current sky.
// This is an evidence list, not geometry: each figure here was matched on the
// live site on 19 December 2026 with its star identities confirmed by the site
// in the v0.5.0 survey. Shapes, anchors and limits all come from
// the catalog through src/match.js. Every other figure with five or more stars
// was tried and safely refused, so it keeps only its standard view.
// The Big Dipper has its own solver and is not listed.
import {figures} from './catalog.js';
import {minVertices} from './match.js';
const verified=['And','Aql','Ara','Aur','Boo','Cap','Cas','Cen','Cep','Cnc','Col','CrB','Crt','Cyg','Del','Gem','Gru','Her','Hyi','Lac','Leo','Lep','Lib','Lyr','Mon','Pav','Phe','PsA','Sct','Sge','Sgr','UMi','Vel','Vol'];
const eligible=new Set(figures.filter(f=>f.stars.length>=minVertices).map(f=>f.id));
export const inPlace=new Set(verified.filter(id=>eligible.has(id)));
