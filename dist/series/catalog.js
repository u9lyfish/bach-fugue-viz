// The miniatures are diagrams of contrapuntal operations. Score-timed drawing lives in draw.js.
const ink = ["#9bebd0", "#f0c983", "#e7a5a9", "#b3bffd"];
const full = Math.PI * 2;

function drawMiniature(canvas, piece) {
  canvas.width = 540;
  canvas.height = 228;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.scale(3, 3);
  g.translate(90, 38);
  g.lineCap = "round";
  g.lineJoin = "round";

  function line(f, color, width = 1, opacity = 1, from = 0, to = 1) {
    g.save();
    g.beginPath();
    for (let i = 0; i <= 144; i++) {
      const t = from + (to - from) * i / 144;
      const [x,y] = f(t);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = color;
    g.globalAlpha = opacity;
    g.lineWidth = width;
    g.stroke();
    g.restore();
  }

  function bead([x,y], color, radius = 1.65) {
    g.save();
    g.fillStyle = color;
    g.shadowColor = color;
    g.shadowBlur = 7;
    g.beginPath();
    g.arc(x, y, radius, 0, full);
    g.fill();
    g.restore();
  }

  function ellipse(x, y, a, b, tilt = 0) {
    return t => {
      const p = a * Math.sin(full*t);
      const q = -b * Math.cos(full*t);
      return [x + p*Math.cos(tilt) - q*Math.sin(tilt), y + p*Math.sin(tilt) + q*Math.cos(tilt)];
    };
  }

  const id = String(piece.id);
  if (id === "1" || piece.mode === "pulse") {
    const curve = ellipse(0,0,26,26);
    line(curve,ink[0],.65,.42);
    if (id === "1") {
      const levels = [.8,2.1,1.35,.8,.65,.85,1.5,1.2];
      levels.forEach((v,i) => line(curve,ink[0],v,.96,i/8 + .001,(i+1)/8));
      bead(curve(0),ink[0]);
    } else {
      const tracks = [ellipse(0,0,26,26),ellipse(0,0,19,19)];
      tracks.forEach((f,j) => {
        for (let i = 0; i < 12; i++) {
          const turn = (i+j*.5)/12;
          line(f,ink[j],1.4,.84,turn,turn+.047);
          bead(f(turn+.065),ink[j],.63);
        }
      });
    }
    return;
  }

  const rise = t => Math.sin(full*t-.6)*.64 + Math.sin(full*t*2+.4)*.26 + Math.sin(full*t*3-1.6)*.1;
  const axis = () => line(t => [-68+136*t,0],ink[0],.5,.28);

  if (piece.mode === "inversion" || piece.mode === "mirror") {
    const mirror = piece.mode === "mirror";
    const count = id === "13" ? 3 : id === "12" || id === "4" ? 2 : 1;
    axis();
    for (let v=0; v<count; v++) {
      const wave = t => {
        const z = t + v * (mirror ? .11 : .24);
        return (mirror ? 11 : 13) + 10*rise(z) + 5*v + (id === "4" ? 3*Math.sin(z*full*2) : 0);
      };
      for (const sign of [-1,1]) {
        const f = t => [-55+110*t,sign*wave(t)];
        const color = ink[sign < 0 ? v%4 : (mirror ? v%4 : 2)];
        line(f,color,v === 0 ? 1.4 : .85,sign < 0 ? .98 : mirror ? .59 : .72);
        if (!v) bead(f(.75),color,1.3);
      }
    }
    return;
  }

  if (piece.mode === "stretto" || piece.mode === "scale") {
    if (piece.mode === "stretto") {
      for (let v=0; v<4; v++) {
        const f = ellipse(-25+16.7*v,0,21,24);
        line(f,ink[v],.5,.3);
        line(f,ink[v],1.4,.88,.15+v*.08,.92+v*.08);
        bead(f(.92+v*.08),ink[v],1.35);
      }
    } else {
      const sizes = id === "6" ? [53,27] : [58,36,19];
      sizes.forEach((a,i) => {
        const f = ellipse(0,0,a,a*.43,-.27);
        line(f,ink[i],.8,.5);
        line(f,ink[i],1.6,.9,.03,.40+i*.15);
        bead(f(.40+i*.15),ink[i]);
      });
    }
    return;
  }

  if (piece.mode === "canon" || piece.mode === "augCanon") {
    const aug = piece.mode === "augCanon";
    const secondary = id === "c8" ? 10 : id === "c10" ? 13 : 17;
    const wave = t => .75*Math.sin(t*full*1.35-.8) + .25*Math.sin(t*full*2.7+.3);
    const top = t => [-66+110*t,-secondary+10*wave(t)];
    const low = t => [-46+110*t,secondary+(aug ? -10 : 10)*wave(t*(aug ? .5 : 1))];
    for (const [j,f] of [top,low].entries()) {
      line(f,ink[j],1.45,.92);
      for (const i of [.16,.40,.73]) bead(f(aug && j ? Math.min(.98,i*1.25) : i),ink[j],1.2);
    }
    return;
  }

  const n = id === "8" || id === "11" || id === "14" ? 3 : 2;
  for (let v=0; v<n; v++) {
    const phase = v/n;
    const twist = id === "10" ? 1.05 : id === "9" ? .75 : id === "11" ? 1.45 : .95;
    const f = t => {
      const a = full*(twist*t + phase);
      const envelope = id === "8" ? .45+.55*t : id === "14" ? .4+.6*t : .84+.16*Math.sin(Math.PI*t);
      return [-62+124*t, (19*Math.sin(a)+4*Math.sin(2*a+.5))*envelope];
    };
    const stop = id === "14" ? [.97,.88,.79][v] : 1;
    line(f,ink[v],1.4,.92,0,stop);
    bead(f(id === "14" ? stop : .26+.16*v),ink[v],1.4);
  }
}

function element(tag, className, value) {
  const node = document.createElement(tag);
  node.className = className;
  if (value) node.textContent = value;
  return node;
}

export function buildCatalog(container, pieces) {
  if (container.dataset.ready) return;
  const page = element("div","folio");
  const heading = element("header","folio-head");
  const title = element("h1","folio-name","赋格的艺术");
  title.id = "folio-name";
  heading.append(title, element("span","folio-author","J. S. Bach · BWV 1080"));
  page.append(heading);
  const nav = element("nav","folio-list");
  nav.setAttribute("aria-label","选择作品");
  const first = {id:"1",name:"Contrapunctus I",label:"主题环",mode:"theme"};
  for (const piece of [first,...pieces.filter(p=>String(p.id)!=="1")]) {
    const link = element("a","folio-work");
    link.href = String(piece.id) === "1" ? "../" : "#" + piece.id;
    link.dataset.work = piece.id;
    const glyph = element("canvas","folio-glyph");
    glyph.setAttribute("aria-hidden","true");
    drawMiniature(glyph,piece);
    const caption = element("span","folio-caption");
    const name = element("span","folio-work-name",piece.name);
    name.lang = "la";
    caption.append(name);
    if (piece.label && piece.label !== piece.name) caption.append(element("span","folio-operation",piece.label));
    link.append(glyph,caption);
    nav.append(link);
  }
  page.append(nav);
  container.replaceChildren(page);
  container.setAttribute("aria-labelledby",title.id);
  container.dataset.ready = "true";
}
