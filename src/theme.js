// Shared look. Each value prefers the host page's own design token and falls
// back to the value observed on Stellarium Web on 19 December 2026, so the
// offline preview and a future token rename both keep a coherent appearance.
// Custom properties inherit through a shadow host even after all:initial.
export const tokens=`--bg:var(--sw-background,#0b0e13);--surface:var(--sw-surface,#12161c);--glass:var(--sw-glass,rgba(18,22,28,.78));--card:var(--sw-card,rgba(28,34,43,.6));--text:var(--sw-text,#f4f6fa);--text2:var(--sw-text-2,#9aa3b2);--accent:var(--sw-accent,#88b0f5);--fill:var(--sw-accent-fill,#1d2b44);--on-fill:var(--sw-on-accent-fill,#cfe0ff);--link:var(--sw-link,#9dc1ff);--gold:#fcd197;--hair:rgba(255,255,255,.08);--hover:rgba(255,255,255,.06);--lift:0 4px 16px rgba(0,0,0,.28);--font:var(--sw-font,"Roboto Flex",Roboto,"Helvetica Neue",Arial,sans-serif)`;

// Canvas text cannot read a custom property, so the stack is repeated here.
export const canvasFont='"Roboto Flex",Roboto,"Helvetica Neue",Arial,sans-serif';

// The host's overlays and night-mode filter start at z-index 1000. Staying
// just below lets its dialogs cover us and its red filter tint us, as they
// do for the site's own controls.
export const layer={launcher:900,overlay:999};

const NS='http://www.w3.org/2000/svg';
const paths={
  cube:'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  close:'M6 6l12 12M18 6L6 18',
  search:'M10.5 4.5a6 6 0 1 0 0 12a6 6 0 0 0 0-12zM15 15l4.5 4.5',
  replay:'M5.5 12a6.5 6.5 0 1 0 2-4.7M5 4.5V8h3.5',
  expand:'M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6',
  // A frame around a small figure: the sky as it is on screen.
  sky:'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8.5 14.5l3-4.5 4 2.5',
  // A page with its side panel: the site's own object card.
  panel:'M4.5 5.5h15v13h-15zM10 5.5v13M6.6 9h1.4M6.6 12h1.4'
};
export function icon(name,size=20){
  const svg=document.createElementNS(NS,'svg'),path=document.createElementNS(NS,'path');
  const attrs={viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'icon'};
  for(const [key,val] of Object.entries(attrs))svg.setAttribute(key,val);
  path.setAttribute('d',paths[name]);svg.append(path);
  return svg;
}
