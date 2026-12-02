// The five House Arcana. All helpers are pure; gameplay and targeting previews
// share the same path solver, so the drawn ricochet is the one you actually take.
const entry = (id, name, arcana, tag, description, color) =>
  Object.freeze({ id, name, arcana, tag, description, color, art: 'assets/' + id + '.webp' });
export const CARDS = Object.freeze([
  entry('ricochet', 'Ricochet Dash', 'I', 'Trajectory', 'Bank off a wall. Your dash travels farther.', '#5ee7dc'),
  entry('lightning', 'Lightning Chain', 'II', 'On contact', 'Jump a live arc to the next nearby target.', '#95b8ff'),
  entry('shockwave', 'Shockwave Slam', 'III', 'Impact', 'Burst at your landing point. Catch nearby bots.', '#ffc066'),
  entry('ghost', 'Ghost Decoy', 'IV', 'Misdirection', 'Leave a ghost at takeoff to draw bot fire.', '#a99cff'),
  entry('twin', 'Twin Blade', 'V', 'Blade width', 'Two flanking blades carve a wider dash lane.', '#ff8299')
]);
const ids = new Set(CARDS.map(c => c.id));
const lv = (levels,id) => Math.max(0, Math.min(999, Math.floor(Number(levels?.[id]) || 0)));
const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
const EPS = 1e-7;
export function addUpgrade(levels={}, id) {
  if (!ids.has(id)) throw new Error('Unknown arcana: ' + id);
  return {...levels, [id]: lv(levels,id)+1};
}
export function drawCards(levels={}, rng=Math.random) {
  // Favor a fresh build without preventing combinations from appearing again.
  const deck = CARDS.slice(), draft=[];
  while (draft.length<3) {
    const weights=deck.map(c=>1/(1+.25*lv(levels,c.id)));
    let t=Math.max(0, Math.min(1, rng())) * weights.reduce((a,b)=>a+b,0);
    let i=0;
    while(i<weights.length-1 && t>=weights[i]) {t-=weights[i];i++;}
    draft.push(deck.splice(i,1)[0]);
  }
  return draft;
}
export function dashMods(levels={}) {
  const r=lv(levels,'ricochet'), l=lv(levels,'lightning'), s=lv(levels,'shockwave'), g=lv(levels,'ghost'), t=lv(levels,'twin');
  return {bounces:r ? Math.min(6,r):0, distanceScale:r ? 1.22+.08*Math.log2(r):1,
    chainHops:l ? Math.min(10,l):0, chainRange:l ? 128+20*Math.log2(l):0,
    slamRadius:s ? 58+18*Math.log2(s):0, decoySeconds:g ? 1.55+.55*Math.log2(g):0,
    twinOffset:t ? 19+7*Math.log2(t):0};
}
export function dashPath(start, dir, length, bounds, levels={}) {
  const {x: left,y:top,w,h}=bounds;
  const right=left+w,bottom=top+h, norm=Math.hypot(dir.x,dir.y);
  let x=clamp(start.x,left,right), y=clamp(start.y,top,bottom);
  const points=[{x,y}];
  if (!(norm>EPS) || !(length>EPS) || !(w>0 && h>0)) return points;
  const mods=dashMods(levels);
  let dx=dir.x/norm,dy=dir.y/norm, remain=length*mods.distanceScale, bounce=mods.bounces;
  // Includes the final segment and handles a player firing directly out from a wall.
  for (let i=0;i<=mods.bounces+1 && remain>EPS;i++) {
    const tx=dx>EPS?(right-x)/dx:dx< -EPS?(left-x)/dx:Infinity;
    const ty=dy>EPS?(bottom-y)/dy:dy< -EPS?(top-y)/dy:Infinity;
    const wall=Math.max(0,Math.min(tx,ty)), step=Math.min(remain,wall);
    x=clamp(x+dx*step,left,right); y=clamp(y+dy*step,top,bottom);
    if(step>EPS) points.push({x,y});
    remain-=step;
    if(remain<=EPS || bounce<=0) break;
    if(Math.abs(tx-wall)<=EPS) dx=-dx;
    if(Math.abs(ty-wall)<=EPS) dy=-dy;
    bounce--;
  }
  return points;
}
export function chainTargets(origin,enemies,hops,range) {
  if (!(hops>0 && range>0)) return [];
  const hits=[], seen=new Set([origin]);
  let last=origin;
  for(let i=0;i<hops;i++) {
    let best=null, bestD=range*range;
    for(const e of enemies) {
      if(e.alive===false || seen.has(e) || (origin.id!=null && e.id===origin.id)) continue;
      const dsq=(last.x-e.x)**2+(last.y-e.y)**2;
      if(dsq<bestD || (dsq===bestD && !best)) {best=e; bestD=dsq;}
    }
    if(!best) break;
    hits.push(best); seen.add(best); last=best;
  }
  return hits;
}
