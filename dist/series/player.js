import { pieces } from "./pieces.js";
import { drawScene } from "./draw.js";
import { buildCatalog } from "./catalog.js";
import { Sound } from "./sound.js";

const $ = id => document.getElementById(id);
const catalog = $("catalog"), stage = $("stage"), surface = $("surface"), canvas = $("score-art");
const flip = $("reflection"), start = $("begin"), focus = $("focus-phrase");
const ctx = canvas.getContext("2d");
const scores = new Map();
let work, mainScore, mirrorScore, reversed = false, position = 0, loading = false;
let pointIndex = 0;
let frame = 0, generation = 0, action = 0, playing = false, pending = false;
let w = 0, h = 0;

const sound = new Sound(() => {
  position = activeScore()?.duration || 0;
  playing = false;
  update();
}, () => {
  position = sound.time;
  pending = playing = false;
  $("feedback").textContent = "音频播放中断。点画面继续。";
  update();
}, () => {
  position = sound.time;
  pending = playing = false;
  update();
});
buildCatalog(catalog,pieces);

function readScore(id) {
  if (!scores.has(id)) {
    const fetchScore = fetch("./scores/" + encodeURIComponent(id) + ".json").then(r => {
      if (!r.ok) throw new Error("Score HTTP " + r.status);
      return r.json();
    }).catch(error => { scores.delete(id); throw error; });
    scores.set(id, fetchScore);
  }
  return scores.get(id);
}
function activeScore() { return reversed ? mirrorScore : mainScore; }
function excerpt() {
  const score = activeScore();
  if (!score || !work.anchor) return 0;
  return Math.min(score.duration, (work.anchor[0]-1)*score.bar + work.anchor[1]);
}
function listeningPoints() {
  const score = activeScore();
  if (!score) return [];
  return [...new Set([excerpt(), ...(work.moments || []).map(([measure,offset]) =>
    Math.min(score.duration, (measure-1)*score.bar + offset)
  )])];
}
function resize() {
  if (stage.hidden) return;
  w = stage.clientWidth;
  h = stage.clientHeight;
  const scale = Math.min(window.devicePixelRatio || 1,2);
  canvas.width = Math.round(w*scale);
  canvas.height = Math.round(h*scale);
  ctx.setTransform(scale,0,0,scale,0,0);
  draw();
}
function draw() {
  ctx.clearRect(0,0,w,h);
  const score = activeScore();
  if (stage.hidden || !score || !w || !h) return;
  ctx.save();
  drawScene(ctx,{w,h,t:position,score,pair:reversed ? mainScore : mirrorScore,piece:work,playing,preview:!playing,reversed});
  ctx.restore();
}
function animate() {
  if (!playing) return;
  const score = activeScore();
  position = Math.min(score.duration,Math.max(0,sound.time));
  draw();
  if (playing) frame = requestAnimationFrame(animate);
}
function update() {
  cancelAnimationFrame(frame);
  surface.dataset.state = loading || pending ? "loading" : playing ? "playing" : "paused";
  stage.dataset.running = String(playing);
  surface.setAttribute("aria-label", playing ? "暂停" : position >= (activeScore()?.duration ?? Infinity) ? "重新播放" : "播放");
  surface.disabled = loading;
  start.disabled = focus.disabled = flip.disabled = loading;
  const points = listeningPoints();
  focus.hidden = points.length < 2 && excerpt() <= 0;
  focus.title = points.length > 1 ? "下一个对位片段" : "跳到对位示例";
  focus.setAttribute("aria-label",focus.title);
  flip.hidden = !mirrorScore;
  flip.setAttribute("aria-pressed",String(reversed));
  flip.title = reversed ? "切换到原形版本" : "切换到镜像版本";
  flip.setAttribute("aria-label",flip.title);
  if (playing) animate(); else draw();
}
function stop() {
  ++action;
  if (playing) position = sound.time;
  sound.pause();
  pending = playing = false;
  update();
}
async function run() {
  const score = activeScore();
  if (!score || loading || pending) return;
  if (position >= score.duration-.001) { position = 0; pointIndex = -1; }
  const current = ++action;
  pending = true;
  $("feedback").textContent = "";
  update();
  try {
    const started = await sound.play(position);
    if (action !== current || !started) return;
    playing = true;
  } catch {
    if (action !== current) return;
    $("feedback").textContent = "音频暂时无法播放。点画面重试。";
  } finally {
    if (action === current) { pending = false; update(); }
  }
}
function jump(at) {
  if (!activeScore()) return;
  const resume = playing || pending;
  stop();
  position = at;
  if (resume) run(); else update();
}
surface.addEventListener("click",() => {
  if (!activeScore() && work && !loading) { route(); return; }
  if (playing || pending) stop(); else run();
});
start.addEventListener("click",() => { pointIndex = -1; jump(0); });
focus.addEventListener("click",() => {
  const points = listeningPoints();
  if (!points.length) return;
  pointIndex = (pointIndex + 1) % points.length;
  jump(points[pointIndex]);
});
flip.addEventListener("click",() => {
  if (!mirrorScore) return;
  const resume = playing || pending;
  stop();
  reversed = !reversed;
  position = Math.min(position, activeScore().duration);
  sound.load(reversed ? work.pair : work.id, activeScore());
  if (resume) run(); else update();
});
async function route() {
  const id = location.hash.slice(1);
  const selected = pieces.find(p => p.id === id);
  const current = ++generation;
  const previous = work;
  stop();
  work = selected;
  mainScore = mirrorScore = null;
  reversed = false;
  position = 0;
  $("feedback").textContent = "";
  stage.hidden = !work;
  catalog.hidden = !!work;
  if (!work) {
    document.title = "赋格的艺术 · 作品选择";
    loading = false;
    if (previous) catalog.querySelector('[data-work="' + previous.id + '"]')?.focus({preventScroll:true});
    return;
  }
  window.scrollTo(0,0);
  stage.dataset.mode = work.mode;
  document.title = work.name + " · " + work.label;
  canvas.setAttribute("aria-label",work.name + "，" + work.label);
  loading = true;
  update();
  resize();
  try {
    const [main,other] = await Promise.all([readScore(work.id),work.pair ? readScore(work.pair) : null]);
    if (current !== generation) return;
    mainScore = main;
    mirrorScore = other;
    sound.load(work.id,mainScore);
    position = excerpt();
    pointIndex = 0;
  } catch {
    if (current === generation) $("feedback").textContent = "曲谱载入失败。点画面重试。";
  } finally {
    if (current === generation) { loading = false; update(); }
  }
}
document.addEventListener("keydown",event => {
  if (stage.hidden || event.defaultPrevented || event.repeat) return;
  if (event.key === "Escape") location.hash = "works";
  if (event.code === "Space" && !event.target.closest("button,a")) {
    event.preventDefault(); surface.click();
  }
});
window.addEventListener("hashchange",route);
window.addEventListener("resize",resize);
window.addEventListener("pagehide",stop);
document.addEventListener("visibilitychange",() => { if (document.hidden && (playing || pending)) stop(); });
route();
