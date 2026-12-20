import {byHIP} from './catalog.js';

// Keep the Dipper's detector order independent of the complete Ursa Major path.
const hipHD = [[54061,95689],[53910,95418],[58001,103287],[59774,106591],
               [62956,112185],[65378,116656],[67301,120315]];
export const stars = hipHD.map(([hip,hd])=>({...byHIP.get(hip),hd}));

export function identify(title,aliases){
  const normalize=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
  const name=normalize(title);
  // A newly mounted header can precede the new aliases on SPA updates.
  const byName=stars.findIndex(s=>[s.en.toLowerCase(),s.en.toLowerCase()+' a',s.en.toLowerCase()+' b'].includes(name));
  const ids=aliases.map(a=>normalize(a).replaceAll(' ',''));
  const hips=ids.filter(a=>/^hip\d+$/.test(a));
  const match=stars.findIndex(s=>hips.includes('hip'+s.hip));
  if(match!==-1) return byName<0||match===byName?match:-1;
  const hd=stars.findIndex(s=>ids.some(a=>['hd'+s.hd,'hd'+s.hd+'a','hd'+s.hd+'b'].includes(a)));
  if(hd>=0&&byName===hd)return hd;
  if(hips.length)return -1;
  if(byName>=0 && /^(mizar|dubhe) [ab]$/.test(name))return byName;
  return -1;
}
