import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const box = document.getElementById('map');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
box.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b2233');
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;
controls.minDistance = 10;
controls.maxDistance = 40;
controls.maxPolarAngle = 1.45;
scene.add(new THREE.HemisphereLight('#cfe8ff', '#35506b', 1.6));
const sun = new THREE.DirectionalLight('#fff2d0', 2);
sun.position.set(6, 10, 4);
scene.add(sun);

const mat = color => new THREE.MeshStandardMaterial({ color, flatShading: true });
const colors = { sand: mat('#e3c988'), grass: mat('#6fae4f'), rock: mat('#8d8a83') };
const leaf = mat('#2f6b3a'), stone = mat('#e8e2d0');
const cone = new THREE.ConeGeometry(0.22, 0.6, 6);

// Island of hexagon tiles, 9 across. The same shape every time.
const R = 4, tiles = [];
for (let q = -R; q <= R; q++) {
  for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) {
    const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    const noise = Math.abs(Math.sin(q * 12.9 + r * 78.2) * 43758.5) % 1;
    const height = 0.35 + (R - ring) * 0.38 + noise * 0.35;
    const type = height < 0.8 ? 'sand' : height > 1.7 ? 'rock' : 'grass';
    const tile = new THREE.Group();
    const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, height, 6), colors[type]);
    hex.position.y = height / 2;
    tile.add(hex);
    if (q === 0 && r === 0) {
      const temple = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.9, 4), stone);
      temple.position.y = height + 0.45;
      tile.add(temple);
    } else if (type === 'grass' && noise > 0.45) {
      for (const [x, z] of [[-0.3, 0.1], [0.25, -0.25], [0.2, 0.35]]) {
        const tree = new THREE.Mesh(cone, leaf);
        tree.position.set(x, height + 0.3, z);
        tile.add(tree);
      }
    }
    tile.position.set(Math.sqrt(3) * (q + r / 2), 0, 1.5 * r);
    scene.add(tile);
    const note = q === 0 && r === 0 ? 'The Great Temple, heart of Mu.'
      : type === 'rock' ? 'Highlands: stone for sea walls.'
      : type === 'sand' ? 'Beach: the first to flood.'
      : tile.children.length > 1 ? 'Forest: wood and wild food.' : 'Fields: good for farming.';
    tile.userData = { height, note, type };
    tiles.push(tile);
  }
}

const sea = new THREE.Mesh(
  new THREE.CircleGeometry(40, 64),
  new THREE.MeshStandardMaterial({ color: '#1f7fb5', transparent: true, opacity: 0.82 }));
sea.rotation.x = -Math.PI / 2;
scene.add(sea);

const $ = id => document.getElementById(id);
const START = 0.2;
const VIEWS = [['Angled', 0, 14, 17], ['Above', 0, 1, 0.01], ['Side', 0, 0.2, 1]];
let level = START, view = 0, playing = false, g;

const isDry = t => t.userData.height + t.position.y > level;
const dryTiles = () => tiles.filter(isDry);
const icon = name => `<i class="bi bi-${name}"></i>`;
const say = html => { $('info').innerHTML = `<div>${html}</div>`; };
const stat = (name, value, label) =>
  `<div class="col"><div class="stat">${icon(name)} ${value}<small>${label}</small></div></div>`;

function newGame() {
  level = START;
  tiles.forEach(t => { t.position.y = 0; t.userData.walled = false; });
  g = { turn: 1, acts: 3, food: 20, stone: 0, know: 0, people: 60, saved: 0, books: 0, picked: null, over: false };
  setView(0);
  controls.autoRotate = false;
  say(playing
    ? `${icon('bricks')} 4 ${icon('gem')} &nbsp; ${icon('life-preserver')} 9 ${icon('gem')} 10 ${icon('basket')} &nbsp; ${icon('archive')} 4 ${icon('lightbulb')}`
    : 'Drag, zoom or tap a tile.');
  update();
}

function setView(i) {
  view = i;
  const [name, x, y, z] = VIEWS[i];
  const d = Math.max(22, 17 / camera.aspect);
  camera.position.set(x, y, z).setLength(i === 1 ? d * 1.15 : d);
  controls.update();
  $('view').title = `View: ${name}`;
}

function update() {
  const left = dryTiles().length;
  $('actions').hidden = !playing;
  $('rise').hidden = playing;
  $('status').innerHTML = playing
    ? stat('hourglass-split', `${g.turn}/30`, 'Turn') + stat('lightning-charge', g.acts, 'Actions')
      + stat('basket', g.food, 'Food') + stat('gem', g.stone, 'Stone')
      + stat('lightbulb', g.know, 'Know-how') + stat('people', g.people, 'People')
      + stat('life-preserver', g.saved, 'Saved') + stat('archive', g.books, 'Archives')
    : stat('hexagon', `${left}/${tiles.length}`, 'Land');
  $('rise').disabled = left === 0;
  document.querySelectorAll('[data-act]').forEach(b => { b.disabled = g.over; });
}

// Each action returns a message. Only a successful one uses up an action.
const actions = {
  farm() {
    const n = 3 + Math.floor(dryTiles().length / 10);
    g.food += n;
    return [true, `+${n} ${icon('basket')}`];
  },
  quarry() {
    if (!dryTiles().some(t => t.userData.type === 'rock')) return [false, 'Highlands flooded.'];
    g.stone += 3;
    return [true, `+3 ${icon('gem')}`];
  },
  study() {
    g.know += 2;
    return [true, `+2 ${icon('lightbulb')}${g.know >= 6 ? ' Tremors softened.' : ''}`];
  },
  wall() {
    const t = g.picked;
    if (!t || !isDry(t) || t.userData.walled) return [false, 'Tap a dry, unwalled tile.'];
    if (g.stone < 4) return [false, `Need 4 ${icon('gem')}`];
    g.stone -= 4;
    t.userData.walled = true;
    t.position.y += 0.6;
    return [true, 'Wall built.'];
  },
  ship() {
    if (g.stone < 9 || g.food < 10) return [false, `Need 9 ${icon('gem')} 10 ${icon('basket')}`];
    if (!g.people) return [false, 'Everyone is safe.'];
    const n = Math.min(10, g.people);
    g.stone -= 9; g.food -= 10; g.people -= n; g.saved += n;
    return [true, `${n} saved!`];
  },
  archive() {
    if (g.know < 4) return [false, `Need 4 ${icon('lightbulb')}`];
    g.know -= 4; g.books += 1;
    return [true, 'Archive saved.'];
  },
};

function endTurn() {
  const news = [];
  g.food -= Math.ceil(g.people / 10);
  if (g.food < 0) {
    g.food = 0;
    g.people = Math.max(0, g.people - 5);
    news.push('Hunger: -5 people.');
  }
  if (g.turn % 3 === 0) { level += 0.2; news.push(`${icon('water')} Sea rises!`); }
  if (Math.random() < 0.25 && dryTiles().length) {
    const dry = dryTiles();
    dry[Math.floor(Math.random() * dry.length)].position.y -= g.know >= 6 ? 0.15 : 0.35;
    news.push(`${icon('exclamation-triangle')} Tremor!`);
  }
  g.turn += 1;
  g.acts = 3;
  if (g.turn > 30 || !dryTiles().length) {
    g.over = true;
    g.turn = Math.min(g.turn, 30);
    news.push(`${icon('trophy')} Score: ${g.saved + g.books * 10}`);
  }
  return news.join(' ');
}

document.querySelectorAll('[data-act]').forEach(b => {
  b.onclick = () => {
    const [ok, text] = actions[b.dataset.act]();
    let news = '';
    if (ok && --g.acts === 0) news = endTurn();
    say(`${text} ${news}`);
    update();
  };
});

function begin(game) { playing = game; $('menu').hidden = true; newGame(); }
$('start').onclick = () => begin(true);
$('explore').onclick = () => begin(false);
$('home').onclick = () => { $('menu').hidden = false; };
$('rise').onclick = () => { level += 0.25; update(); };
$('reset').onclick = newGame;
$('view').onclick = () => setView((view + 1) % VIEWS.length);
$('spin').onclick = () => { controls.autoRotate = !controls.autoRotate; };

// A tap (not a drag) on a tile selects and describes it.
const ray = new THREE.Raycaster();
let down;
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const point = new THREE.Vector2(e.clientX / box.clientWidth * 2 - 1, 1 - e.clientY / box.clientHeight * 2);
  ray.setFromCamera(point, camera);
  const hit = ray.intersectObjects(tiles)[0];
  if (!hit) return;
  const tile = hit.object.parent;
  g.picked = tile;
  say(isDry(tile) ? tile.userData.note : 'This land is under water.');
});

function resize() {
  const w = box.clientWidth, h = box.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  // Shift the island up so the buttons do not cover it.
  camera.setViewOffset(w, h, 0, h * 0.02, w, h);
  // Stand further back on narrow phone screens so the whole island fits.
  const d = Math.max(22, 17 / camera.aspect);
  controls.maxDistance = d + 10;
  camera.position.sub(controls.target).setLength(d).add(controls.target);
}
camera.position.set(0, 14, 17);
addEventListener('resize', resize);
resize();
newGame();
renderer.setAnimationLoop(t => {
  sea.position.y += (level + Math.sin(t / 700) * 0.03 - sea.position.y) * 0.06;
  controls.update();
  renderer.render(scene, camera);
});