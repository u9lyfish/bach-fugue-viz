/* All positions are in notated quarter beats. Ink is drawn from score events only.
   Pale geometric guides show the construction; the bright end of a stroke is sounding. */
const TAU = Math.PI * 2;
const palette = ['#f6a6aa', '#8eebcc', '#afbbff', '#f7cd80'];
const silk = '#e3e7c7';
const dusk = '#adcec9';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const color = i => palette[i % palette.length];
const entryCache = new WeakMap();
const rangeCache = new WeakMap();

function entriesFor(piece, bar) {
  let list = entryCache.get(piece);
  if (!list) {
    list = (piece.entries || []).map(e => {
      const start = (e.measure - 1) * bar + (e.offset || 0);
      return {...e, start, end: start + e.len};
    }).sort((a, b) => a.start - b.start);
    entryCache.set(piece, list);
  }
  return list;
}
function ranges(score) {
  if (!rangeCache.has(score)) {
    const pitches = score.voices.flatMap(v => v.map(n => n[2])).sort((a,b) => a-b);
    const low = pitches[Math.floor(pitches.length * .015)] ?? 48;
    const high = pitches[Math.floor(pitches.length * .985)] ?? 76;
    rangeCache.set(score, [low - 3, high + 3]);
  }
  return rangeCache.get(score);
}
function indexAt(notes, t) {
  let lo = 0, hi = notes.length;
  while (lo < hi) {
    const m = (lo + hi) >>> 1;
    if (notes[m][0] <= t + 1e-8) lo = m + 1;
    else hi = m;
  }
  return lo - 1;
}
function noteAt(notes, t) {
  const n = notes[indexAt(notes, t)];
  return n && t >= n[0] - 1e-7 && t < n[0] + n[1] - 1e-7 ? n : null;
}
function excerpt(notes, from, until) {
  let i = Math.max(0, indexAt(notes, from));
  const result = [];
  for (; i < notes.length && notes[i][0] <= until + 1e-8; i++) {
    if (notes[i][0] + notes[i][1] > from) result.push([notes[i], notes[i+1]]);
  }
  return result;
}
function canvasLine(s, points, tint, opacity, weight) {
  if (points.length < 2 || opacity <= .001) return;
  const c = s.c;
  c.globalAlpha = clamp(opacity);
  c.strokeStyle = tint;
  c.lineWidth = Math.max(.45, weight * s.u);
  c.beginPath(); c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.stroke();
}
function circle(s, x, y, r, tint, opacity, width = 1) {
  const c = s.c;
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  c.globalAlpha = opacity; c.strokeStyle = tint; c.lineWidth = width*s.u; c.stroke();
}
function point(s, x, y, r, tint, opacity) {
  if (opacity <= .001) return;
  const c = s.c;
  c.beginPath(); c.arc(x,y,Math.max(.4,r*s.u),0,TAU);
  c.globalAlpha = clamp(opacity); c.fillStyle = tint; c.fill();
}
function head(s, pos, tint, power = 1, attack = 0) {
  if (!pos || power < .01) return;
  const [x,y] = pos, c = s.c;
  const r = (12 + 6*attack)*s.u;
  const g = c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,tint+'ac'); g.addColorStop(.24,tint+'4d');
  g.addColorStop(1,tint+'00');
  c.globalAlpha = power; c.fillStyle = g; c.fillRect(x-r,y-r,2*r,2*r);
  point(s,x,y,3 + attack,tint,power);
  point(s,x,y,1.35 + attack*.35,'#ffffe8',.87*power);
}
function diamond(s,x,y,r,ink,alpha) {
  r *= s.u;
  canvasLine(s,[[x,y-r],[x+r,y],[x,y+r],[x-r,y],[x,y-r]],ink,alpha,1);
}
function axis(s, mid = s.cy) {
  const {c,L,R} = s;
  const gradient = c.createLinearGradient(L,mid,R,mid);
  gradient.addColorStop(0,silk+'00'); gradient.addColorStop(.13,silk+'36');
  gradient.addColorStop(.5,silk+'65'); gradient.addColorStop(.87,silk+'36');
  gradient.addColorStop(1,silk+'00');
  canvasLine(s,[[L,mid],[R,mid]],gradient,.87,.85);
  diamond(s,lerp(L,R,.063),mid,2.1,silk,.38);
  diamond(s,lerp(L,R,.937),mid,2.1,silk,.38);
}
function windowFor(t, span, start = 0, fraction = .84) {
  const lo = Math.max(start, t - fraction*span);
  return {lo, hi: lo+span, span};
}
function xAt(s, view, time) { return s.L + s.W*(time-view.lo)/view.span; }
function familyAt(s, voice, t) {
  return s.entries.find(e => e.voice === voice && t >= e.start - .002 && t < e.end - .002);
}
function phraseShape(notes, q, i) {
  const n = notes[i], next = notes[i+1];
  if (!n) return 60;
  if (!next || Math.abs(next[0] - (n[0]+n[1])) > .025) return n[2];
  const bridge = Math.min(n[1]*.5,.55);
  const a = (q - (n[0]+n[1]-bridge))/Math.max(.001,bridge);
  return lerp(n[2],next[2],smooth(a));
}
// A continuous notation contour with plateaus retaining each duration. No line spans a rest.
function thread(s, notes, from, to, project, options) {
  if (to < from - .001 || !notes.length) return;
  const opts = options;
  let i = Math.max(0,indexAt(notes,from));
  for (; i < notes.length && notes[i][0] < to+.0001; i++) {
    const n = notes[i], start = Math.max(from,n[0]), end = Math.min(to,n[0]+n[1]);
    if (end <= start+.001) continue;
    const style = opts.style(n);
    const bridge = n[0]+n[1]-Math.min(n[1]*.5,.55);
    const times = [start];
    const bend = clamp(bridge,start,end);
    if (bend > start) times.push(bend);
    for (let k=1; k<=5 && bend<end; k++) {
      const q = lerp(bend,end,k/5);
      if (q > times[times.length-1]+.00001) times.push(q);
    }
    if (times[times.length-1]<end) times.push(end);
    const points = times.map(q => project(q,phraseShape(notes,q,i)));
    if (style.glaze) canvasLine(s,points,style.tint,style.alpha*.10,style.width+3.1);
    canvasLine(s,points,style.tint,style.alpha,style.width);
    if (style.mark != null && start <= n[0]+.01) {
      const [x,y] = points[0];
      if (style.mark === 0) point(s,x,y,1.9,style.tint,style.alpha*.84);
      else if (style.mark === 1) {
        canvasLine(s,[[x-.7*s.u,y+2.6*s.u],[x+.7*s.u,y-2.6*s.u]],style.tint,style.alpha*.8,.9);
      } else if (style.mark === 2) diamond(s,x,y,2.25,style.tint,style.alpha*.83);
      else { point(s,x,y,2.2,style.tint,style.alpha*.7); point(s,x,y,.75,'#ffffff',style.alpha); }
    }
  }
  if (opts.tip) {
    const n = noteAt(notes,to);
    if (n) {
      const pp = project(to,phraseShape(notes,to,indexAt(notes,to)));
      head(s,pp,opts.tip.tint,opts.tip.alpha,Math.exp(-5*(to-n[0])));
    }
  }
}
function arcPoints(fn, start, end, resolution = 104) {
  const count = Math.max(2,Math.ceil(Math.abs(end-start)*resolution));
  return Array.from({length:count+1},(_,i) => fn(lerp(start,end,i/count)));
}
function orbitInk(s,v,start,end,curve,opts={}) {
  const notes=s.score.voices[v], t=s.t;
  if (end <= start || !notes) return;
  const duration=opts.period || (end-start), tail=opts.tail || duration;
  const from=Math.max(start,t-tail), until=Math.min(t,end);
  if (until<from) return;
  for (const [n] of excerpt(notes,from,until)) {
    const a=Math.max(from,n[0]), b=Math.min(until,n[0]+n[1]);
    if (b<=a+.0001) continue;
    const age=t-(a+b)/2;
    const alpha=(opts.alpha?? .93)*(.15+.85*clamp(1-age/tail));
    const width=opts.width ? opts.width(n) : 1.1 + 4.5*clamp((n[2]-40)/42)**1.85;
    const gap=Math.min((b-a)*.10,duration*.0024);
    const p0=(a-start)/duration, p1=(b-start-gap)/duration;
    const pts=arcPoints(curve,p0,p1);
    canvasLine(s,pts,color(v),alpha*.13,width+4);
    canvasLine(s,pts,color(v),alpha,width);
    if (a<=n[0]+.001) {
      const pt=curve((n[0]-start)/duration);
      point(s,...pt,.93,color(v),alpha*.85);
    }
  }
  if (t>=start && t<end) {
    const n=noteAt(notes,t);
    if (n) head(s,curve((t-start)/duration),color(v),opts.alpha?? .98,Math.exp(-(t-n[0])*5));
  }
}
function pulse(s) {
  const {score,t,cx,cy}=s, unit=Math.min(s.W*.47,s.H*.48);
  const meter=score.bar, barStart=Math.floor((t+1e-8)/meter)*meter;
  const pulsePeriod=meter*2, barIndex=Math.floor((t+1e-8)/pulsePeriod)*pulsePeriod;
  for (let v=score.voices.length-1; v>=0; v--) {
    const ns=score.voices[v], first=ns[0]?.[0] ?? Infinity;
    if (t<first-.001) continue;
    const radius=unit*(1-v*.142), curve=p=>[cx+radius*Math.sin(TAU*p),cy-radius*Math.cos(TAU*p)];
    circle(s,cx,cy,radius,dusk,.16,.75);
    for (let k=0;k<pulsePeriod;k++) {
      const p=k/pulsePeriod, [x,y]=curve(p), major=k%meter===0;
      const dx=Math.sin(TAU*p), dy=-Math.cos(TAU*p), l=(major?7:2.5)*s.u;
      canvasLine(s,[[x+dx*3*s.u,y+dy*3*s.u],[x+dx*(3*s.u+l),y+dy*(3*s.u+l)]],silk,major? .53:.23,.85);
    }
    const width=n=>2.3+4.9*clamp((n[2]-43)/38)**1.5;
    if (barIndex>=pulsePeriod) orbitInk(s,v,barIndex-pulsePeriod,barIndex,curve,{period:pulsePeriod,tail:pulsePeriod,width,alpha:.60});
    orbitInk(s,v,barIndex,barIndex+pulsePeriod,curve,{period:pulsePeriod,tail:pulsePeriod,width});
  }
  const beatGlow=Math.exp(-3.4*Math.max(0,t-barStart));
  circle(s,cx,cy,(1.9+beatGlow*1.6)*s.u,silk,.18+beatGlow*.19,.87);
}
function freeThreads(s, strength=.42) {
  // Secondary material flows below the shared musical figure, on open paths.
  const distance=s.entries.reduce((d,e)=>Math.min(d,Math.max(e.start-s.t,s.t-e.end,0)),Infinity);
  const central=smooth(distance/(s.score.bar*1.25));
  const span=s.score.bar*(3+1.5*central), view=windowFor(s.t,span);
  const [low,high]=ranges(s.score);
  s.score.voices.forEach((notes,v)=>{
    const map=(q,p)=>{
      const x=(q-view.lo)/span, taper=Math.sin(Math.PI*clamp(x))*.88+.12;
      const baseline=lerp(.38,.035,central)-.105*Math.sin(Math.PI*x);
      const depth=lerp(.24,.68,central);
      return [lerp(s.L,s.R,x),s.cy+s.H*(baseline-((p-low)/(high-low)-.5)*depth*taper)];
    };
    thread(s,notes,view.lo,s.t,map,{style:n=>{
      const active=familyAt(s,v,n[0]+.002);
      const age=clamp(1-(s.t-n[0])/span);
      return {tint:color(v),alpha:(active? .12:lerp(strength,.83,central))*(.30+.70*age),width:lerp(1.6,2.55,central),glaze:central>.5};
    },tip:familyAt(s,v,s.t)?null:{tint:color(v),alpha:.64}});
  });
}
function loops(s, scale) {
  const {cx,cy,t,entries}=s;
  freeThreads(s,.48);
  const ctrY=cy-s.H*.075;
  const base=Math.min(s.W*.32,s.H*.31);
  const rates=scale?[...new Set(entries.map(e=>e.rate||1))].sort((a,b)=>a-b):[1];
  const petals=scale && rates.length>1;
  const r=petals?Math.min(s.W*.25,s.H*.226):base;
  const pivot=[cx,ctrY];
  const curveFor=rate=>{
    if (!petals) return p=>[cx+r*Math.sin(TAU*p),ctrY-r*Math.cos(TAU*p)];
    const idx=rates.indexOf(rate), a=rates.length===2?[-Math.PI/6,-5*Math.PI/6][idx]:[-Math.PI/2,Math.PI/6,5*Math.PI/6][idx];
    const ux=Math.cos(a), uy=Math.sin(a);
    const xx=pivot[0]+r*ux, yy=pivot[1]+r*uy;
    return p=>[xx-r*(ux*Math.cos(TAU*p)-uy*Math.sin(TAU*p)),yy-r*(uy*Math.cos(TAU*p)+ux*Math.sin(TAU*p))];
  };
  rates.forEach(rate=>{
    const related=entries.filter(e=>!scale || (e.rate||1)===rate);
    const first=related[0]?.start??0;
    if (t<first-.02) return;
    const on=related.some(e=>e.start<=t && t<e.end+1);
    canvasLine(s,arcPoints(curveFor(rate),0,1),silk,on? .27:.115,1);
  });
  const point0=petals?pivot:curveFor(1)(0);
  diamond(s,...point0,3.8,silk,.53);
  for (const e of entries) {
    if (e.start>t+.001 || t-e.end>2.2) continue;
    const rate=scale?(e.rate||1):1, curve=curveFor(rate);
    const period=scale?16/rate:(e.len || 16);
    const fade=t<=e.end?1:1-smooth((t-e.end)/2.2);
    orbitInk(s,e.voice,e.start,e.end,curve,{period,tail:period*1.07,alpha:.98*fade});
  }
}
// Contrapunctus I, original score voice 1, beginning at D4. Pitch offsets in semitones.
const firstSubject=[[0,2,0],[2,2,7],[4,2,3],[6,2,0],[8,2,-1],[10,1,0],[11,1,2],[12,2.5,3],[14.5,.5,5],[15,.5,3],[15.5,.5,2],[16,1,0]];
function inversion(s) {
  const {cy,t,score}=s;
  axis(s);
  const span=s.W>.95*s.H?16:15, left=s.L+s.W*.095, width=s.W*.81;
  const unit=Math.min(s.H*.025,s.W*.025), y0=cy;
  const reference=q=>left+width*q/16;
  thread(s,firstSubject,0,16,(q,p)=>[reference(q),y0-p*unit],{
    style:()=>({tint:silk,alpha:.37,width:1.4})
  });
  const recent=s.entries.filter(e=>t>=e.start-.001 && t<e.end+3.3);
  const plot=(q,p,entry,initial)=>[reference(q-entry.start),y0-(p-initial)*unit];
  recent.forEach(e=>{
    const ns=score.voices[e.voice], initial=noteAt(ns,e.start+.002)?.[2];
    if (initial==null) return;
    const fade=1-smooth((t-e.end)/3.3);
    const stop=Math.min(t,e.end);
    thread(s,ns,e.start,stop,(q,p)=>plot(q,p,e,initial),{
      style:n=>({tint:color(e.voice),alpha:.78*fade+.12*fade*clamp(1-(t-n[0])/span),width:3.1,glaze:true}),
      tip:t<e.end?{tint:color(e.voice),alpha:1}:null
    });
  });
  // Unmarked counterpoint is set in a continuous open contour.
  freeThreads(s,.57);
}
function loom(s) {
  const {t,score}=s, span=score.bar*4.25;
  const view=windowFor(t,span), [low,high]=ranges(score);
  const at=(q,p)=>{
    const x=(q-view.lo)/span, waist=.40+.60*Math.sin(Math.PI*clamp(x));
    return [lerp(s.L,s.R,x),s.cy+s.H*(.09*Math.cos(TAU*(x*.5+.15))-((p-low)/(high-low)-.5)*.80*waist)];
  };
  // Hairlines follow the outer envelope of the loom and never describe a voice.
  for (const p of [low,high]) canvasLine(s,arcPoints(x=>at(view.lo+x*span,p),0,1,72),dusk,.13,.8);
  const annotated=s.entries.some(e=>t>=e.start && t<e.end);
  for (let v=score.voices.length-1;v>=0;v--) {
    thread(s,score.voices[v],view.lo,t,at,{style:n=>{
      const e=familyAt(s,v,n[0]+.003), age=clamp(1-(t-n[0])/span);
      return {tint:color(v),alpha:(e ? .98 : annotated ? .49 : .75)*(.20+.80*age),width:e?3.4:1.8,glaze:!!e,mark:e?.kind};
    },tip:{tint:color(v),alpha:familyAt(s,v,t)?1:.75}});
  }
  const highlighted=s.entries.filter(e=>e.start<=t && t<e.end);
  if (highlighted.length>=2) {
    const ys=highlighted.map(e=>noteAt(score.voices[e.voice],t)).filter(Boolean).map(n=>at(t,n[2])[1]).sort((a,b)=>a-b);
    if (ys.length>=2) canvasLine(s,[[xAt(s,view,t),ys[0]],[xAt(s,view,t),ys[ys.length-1]]],silk,.19,.78);
  }
}
function exchanges(s) {
  const {score,t,piece}=s, landmarks=piece.exchanges;
  const initial=landmarks[0], reversal=landmarks.find(e=>e.upperKind!==initial.upperKind);
  if (!reversal) { loom(s); return; }
  const earlier=landmarks.filter(e=>e.measure<reversal.measure && (e.measure-1)*score.bar<=t);
  const first=(earlier[earlier.length-1] || initial).measure, second=reversal.measure;
  const grouping=measure=>[0,1].map(kind=>s.entries.find(e=>e.measure===measure && e.kind===kind));
  const before=grouping(first), after=grouping(second);
  if (!before.every(Boolean) || !after.every(Boolean)) { loom(s); return; }

  // The left and right registers contain the actual notation of two separate
  // combinations. Intervening hairlines link each subject to its later entry.
  const halves=[[.055,.33],[.67,.945]], rows=[before,after], mid=s.cy-s.H*.16;
  const upper=e=>e.voice===Math.min(...(e.measure===first?before:after).map(r=>r.voice));
  const y=e=>mid + (upper(e)?-1:1)*s.H*.116;
  const pos=(which,e,q,p)=>{
    const [a,b]=halves[which], initial=noteAt(score.voices[e.voice],e.start+.003)?.[2]??p;
    const age=clamp((q-e.start)/e.len);
    return [s.L+s.W*lerp(a,b,age),y(e)-s.H*.072*Math.tanh((p-initial)/8.5)];
  };
  for (let kind=0;kind<2;kind++) {
    const a=before[kind], b=after[kind], ns=score.voices[a.voice];
    const last=phraseShape(ns,a.end-.001,Math.max(0,indexAt(ns,a.end-.001)));
    const start=pos(0,a,a.end,last);
    const end=[s.L+s.W*halves[1][0],y(b)];
    const crossing=p=>[lerp(start[0],end[0],p),lerp(start[1],end[1],smooth(p))];
    const arrived=t>=b.start, ink=kind===0?'#ead6a4':'#9ddcd2';
    canvasLine(s,arcPoints(crossing,0,1,44),ink,arrived? .43:.27,kind===0?1.4:1.02);
    if (kind===1) {
      canvasLine(s,arcPoints(p=>{const [x,yy]=crossing(p);return [x,yy+2.2*s.u*Math.sin(p*Math.PI)];},0,1,44),ink,.21,.8);
    }
  }
  rows.forEach((group,which)=>{
    group.forEach(e=>{
      const ns=score.voices[e.voice],at=(q,p)=>pos(which,e,q,p);
      const started=t>=e.start, sounding=started && t<e.end;
      const tint=e.kind===0?'#ead6a4':'#9ddcd2';
      thread(s,ns,e.start,e.end,at,{style:()=>({tint,alpha:started? .46:.28,width:1.75})});
      if (started) thread(s,ns,e.start,Math.min(t,e.end),at,{
        style:()=>({tint:color(e.voice),alpha:sounding? .99:.57,width:sounding?3.35:2.05,glaze:sounding}),
        tip:sounding?{tint:color(e.voice),alpha:1}:null
      });
      const ox=s.L+s.W*halves[which][0]-5*s.u, oy=y(e);
      if (e.kind===0) circle(s,ox,oy,2.55*s.u,tint,.77,.95);
      else diamond(s,ox,oy,3,tint,.77);
    });
  });
  // Keep the sounding ensemble continuous through and between the comparisons.
  loom({...s,cy:s.cy+s.H*.26,H:s.H*.42});
}
function matchedVoices(a,b,piece) {
  if (!b) return [];
  const order=piece.pairVoices;
  if (!order) return a.voices.map((_,i)=>a.voices.length-1-i);
  const starts=score=>score.voices.map(ns=>ns[0]?.[0]??Infinity);
  const startA=starts(a), startB=starts(b);
  const inv=order.map((_,i)=>order.indexOf(i));
  const cost=os=>os.reduce((sum,j,i)=>sum+Math.abs(startA[i]-startB[j]),0);
  return cost(order)<=cost(inv)?order:inv;
}
function mirror(s) {
  const {score,pair,t,cy}=s;
  if (!pair) { loom(s); return; }
  const n=score.voices.length, span=score.bar*5, view=windowFor(t,span);
  const match=matchedVoices(score,pair,s.piece), unit=s.H*.0113;
  axis(s);
  for (let v=n-1;v>=0;v--) {
    const a=score.voices[v], b=pair.voices[match[v]];
    if (!b?.length || !a?.length) continue;
    const dist=s.H*(.18+(n===1?0:(n-1-v)/(n-1)-.5)*.088);
    const activeMap=(q,p)=>[xAt(s,view,q),cy-dist-unit*(p-a[0][2])];
    const pairedMap=(q,p)=>[xAt(s,view,q),cy+dist-unit*(p-b[0][2])];
    const age=q=>.3+.7*clamp(1-(t-q)/span);
    thread(s,b,view.lo,t,pairedMap,{style:n=>({tint:color(v),alpha:age(n[0])*.48,width:1.65}),tip:{tint:color(v),alpha:.53}});
    thread(s,a,view.lo,t,activeMap,{style:n=>({tint:color(v),alpha:age(n[0])*.98,width:2.8,glaze:true}),tip:{tint:color(v),alpha:1}});
    const an=noteAt(a,t), bn=noteAt(b,t);
    if (an && bn) {
      const k=Math.exp(-5*Math.max(t-an[0],t-bn[0]));
      if (k>.03) {
        const up=activeMap(t,an[2]), down=pairedMap(t,bn[2]);
        canvasLine(s,[up,down],color(v),.18*k,.85);
        point(s,up[0],cy,1.6,color(v),.44*k);
      }
    }
  }
}
function canon(s, augmented) {
  const {score,t,piece,cy}=s, voices=score.voices;
  if (voices.length!==2) { loom(s); return; }
  const swap=piece.swap?(piece.swap-1)*score.bar:Infinity;
  const section=t>=swap?swap:0;
  const leader=section?1-piece.leader:piece.leader, follower=1-leader;
  const delay=piece.delay??Math.abs(voices[1][0][0]-voices[0][0][0]);
  const stretch=augmented?2:1, span=Math.max(delay*1.72,score.bar*6.5);
  const view=windowFor(t,span);
  const halfHeight=s.H*.172, unit=s.H*(augmented? .012:.0128);

  // The actual pitches and the same horizontal time scale apply to both parts.
  // Stable voice lanes retain the sound that carries on when the leader changes.
  const baseline=v=>cy+(v===0?-1:1)*halfHeight;
  const reference=(v,q)=>{
    const notes=voices[v], idx=indexAt(notes,q+.002);
    if (idx<0) return notes[0][2];
    if (notes[idx][0]+notes[idx][1]<q-.002 && notes[idx+1]) return notes[idx+1][2];
    return notes[idx][2];
  };
  const entryPitch=[];
  entryPitch[leader]=reference(leader,section); entryPitch[follower]=reference(follower,section+delay);
  // A gradual re-centering preserves the previous phrase when the roles turn.
  const priorPitch=voices.map(ns=>ns[0][2]);
  const pivot=(v,q)=>lerp(priorPitch[v],entryPitch[v],section?smooth((q-section)/(score.bar*1.3)):1);
  const height=d=>s.H*.19*Math.tanh(d*unit/(s.H*.19));
  const map=(v,q,p)=>[xAt(s,view,q),baseline(v)-height(p-pivot(v,q))];
  axis(s);

  // Once an imitation actually enters, a hairline connects two corresponding
  // attacks. Match both note times against the score before drawing each stitch.
  const from=Math.max(section+delay,view.lo);
  for (const [n] of excerpt(voices[follower],from,t)) {
    const when=n[0], originally=section+(when-section-delay)/stretch;
    if (when<from || originally<view.lo || originally>t || t-when>score.bar*1.7) continue;
    const i=indexAt(voices[leader],originally+.025), lead=voices[leader][i];
    if (!lead || Math.abs(lead[0]-originally)>.035) continue;
    const previous=voices[follower][indexAt(voices[follower],when)-1];
    // Choose phrase attacks and longer notes, avoiding a mesh behind the voices.
    if (previous && when>section+delay+.01 && n[1]<.9 && Math.abs(when/score.bar-Math.round(when/score.bar))>.02) continue;
    const p0=map(leader,originally,lead[2]), p1=map(follower,when,n[2]);
    const alpha=.28*(1-(t-when)/(score.bar*1.7));
    const c=s.c, mid=(p0[0]+p1[0])/2;
    c.beginPath(); c.moveTo(...p0); c.bezierCurveTo(p0[0],cy,mid,cy,p1[0],p1[1]);
    c.lineWidth=.85*s.u; c.strokeStyle=silk; c.globalAlpha=clamp(alpha); c.stroke();
  }
  for (const v of [follower,leader]) {
    const notes=voices[v];
    const at=(q,p)=>map(v,q,p);
    thread(s,notes,view.lo,t,at,{style:n=>{
      const age=clamp(1-(t-n[0])/span);
      return {tint:color(v),alpha:.18+.80*age,width:v===leader?2.45:3.2,glaze:true};
    },tip:{tint:color(v),alpha:1}});
  }
}

export function drawScene(ctx, frame) {
  const {w,h,score,pair,piece}=frame;
  if (!score?.voices?.length || !piece || w<1 || h<1) return;
  const u=clamp(Math.min(w,h)/600,.76,1.36);
  const H=Math.min(h*.68,w*1.04), W=Math.min(w*.86,h*1.39);
  const s={c:ctx,score,pair,piece,t:clamp(frame.t||0,0,score.duration),
    entries:entriesFor(piece,score.bar),cx:w*.5,cy:h*.455,L:(w-W)/2,R:(w+W)/2,W,H,u};
  ctx.save();
  ctx.lineCap='round'; ctx.lineJoin='round';
  switch (piece.mode) {
    case 'pulse': pulse(s); break;
    case 'inversion': inversion(s); break;
    case 'stretto': loops(s,false); break;
    case 'scale': loops(s,true); break;
    case 'weave': (piece.exchanges?.length ? exchanges : loom)(s); break;
    case 'mirror': mirror(s); break;
    case 'canon': canon(s,false); break;
    case 'augCanon': canon(s,true); break;
    default: loom(s);
  }
  ctx.restore();
}
