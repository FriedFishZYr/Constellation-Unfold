// Generated from Stellarium Western and Hipparcos-2. See data/CREDITS.md.
import catalog from '../data/western.json' with {type:'json'};

export const byHIP = new Map(catalog.stars.map(star=>[star.hip,star]));
export const figures = catalog.figures.map(({hips,...entry})=>({
  ...entry, stars:hips.map(id=>byHIP.get(id))
}));
