// Offline only. Render the original GLBs at the city's fixed 2:1 projection.
// Playwright fulfils every request from disk. No game server or CDN is needed.
import { chromium } from 'playwright';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';

const output = 'src/rendering/assets/kenney';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body:
          '<script type="importmap">' +
          JSON.stringify({
            imports: { three: '/node_modules/three/build/three.module.js' },
          }) +
          '</script>',
      });
    if (!/^\/(art\/kenney|node_modules\/three)\//.test(url.pathname))
      return route.abort();
    await route.fulfill({
      body: await readFile('.' + url.pathname),
      contentType: url.pathname.endsWith('.js')
        ? 'text/javascript'
        : url.pathname.endsWith('.png')
          ? 'image/png'
          : 'application/octet-stream',
    });
  });
  await page.goto('http://bake.local/');
  const catalog = {};
  for (const pack of ['industrial', 'commercial', 'roads', 'mini-characters']) {
    const names = (await readdir('art/kenney/' + pack))
      .filter((name) => name.endsWith('.glb'))
      .map((name) => name.slice(0, -4))
      .sort();
    const result = await page.evaluate(
      async ({ pack, names }) => {
        const T = await import('three');
        const { GLTFLoader } =
          await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
        const loader = new GLTFLoader();
        const renderer = new T.WebGLRenderer({
          antialias: true,
          alpha: true,
          preserveDrawingBuffer: true,
        });
        const scene = new T.Scene();
        const sun = new T.DirectionalLight(new T.Color(1, 0.93, 0.8), 2.25);
        sun.position.set(-3, 6, 5);
        scene.add(
          sun,
          new T.HemisphereLight(
            new T.Color(0.82, 0.92, 1),
            new T.Color(0.45, 0.55, 0.72),
            1.85,
          ),
        );
        const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
        camera.position.set(12, Math.sqrt(96), 12);
        camera.lookAt(0, 0, 0);
        // Skyscraper E has a recessed, rectangular sign. A single triangle of
        // the insert spans its full bounds. Other facades are not display slots.
        function signOpening(pivot, unit) {
          const ray = new T.Raycaster(
            new T.Vector3(2, 2.8 / unit, 0),
            new T.Vector3(-1, 0, 0),
          );
          const hit = ray.intersectObject(pivot, true)[0];
          if (!hit?.face) throw Error('Missing skyscraper E sign');
          const { object, face } = hit;
          const bounds = new T.Box3();
          for (const index of [face.a, face.b, face.c]) {
            const vertex = new T.Vector3().fromBufferAttribute(
              object.geometry.attributes.position,
              index,
            );
            bounds.expandByPoint(vertex.applyMatrix4(object.matrixWorld));
          }
          const size = bounds.getSize(new T.Vector3());
          // Fail on changes to the mesh instead of silently picking a window.
          if (
            size.x > 1e-5 ||
            Math.abs(size.z * unit - 0.4984) > 1e-4 ||
            Math.abs(size.y * unit - 1.4984) > 1e-4
          )
            throw Error('Check skyscraper E sign geometry');
          return {
            x: bounds.min.x,
            y: bounds.min.z,
            z: bounds.min.y,
            width: size.z,
            height: size.y,
          };
        }
        const characters = pack === 'mini-characters';
        const assets = names.filter((name) => {
          if (characters) return /^character-(male-|female-|worker)/.test(name);
          if (pack === 'roads')
            return [
              'road-crossroad-path',
              'road-intersection-path',
              'road-bend-square',
              'road-end',
              'road-straight',
              'road-square',
              'light-curved',
              'light-square-double',
              'light-square',
              'electricity-pole-single',
              'road-sign-street',
              'construction-cone',
              'dumpster',
            ].includes(name);
          if (pack === 'commercial')
            return name.startsWith('building-') || name === 'detail-awning';
          return ![
            'water-tower',
            'chimney-basic',
            'windmill-low',
            'solar-panel-flat',
            'solar-panel-portrait',
            'solar-panel-portrait-group',
            'solar-panel-landscape',
          ].includes(name);
        });
        const sheet = document.createElement('canvas');
        sheet.width = characters ? assets.length * 96 : 2048;
        sheet.height = characters ? 112 * 9 : 4096;
        const ctx = sheet.getContext('2d');
        let left = 0,
          top = 0,
          bottom = 0;
        const frames = {};
        for (const name of assets) {
          const { scene: model, animations } = await loader.loadAsync(
            '/art/kenney/' + pack + '/' + name + '.glb',
          );
          const pivot = new T.Group();
          pivot.add(model);
          scene.add(pivot);
          const mixer = new T.AnimationMixer(model);
          const clip = (label) => animations.find((a) => a.name === label);
          if (characters) {
            mixer.clipAction(clip('idle')).play();
            mixer.setTime(0);
          }
          const bounds = new T.Box3().setFromObject(model, true);
          const size = bounds.getSize(new T.Vector3()),
            center = bounds.getCenter(new T.Vector3());
          const unit = characters ? size.y : Math.max(size.x, size.z);
          const road =
            name.startsWith('road-') && !name.startsWith('road-sign');
          model.position.sub(
            new T.Vector3(
              characters ? 0 : center.x,
              road ? bounds.max.y : bounds.min.y,
              characters ? 0 : center.z,
            ),
          );
          pivot.scale.setScalar(1 / unit);
          const height = size.y / unit;
          // A unit along X projects to (27,13.5), a unit up to (0,-33.068).
          const ppm = characters
            ? 92
            : 27 *
              Math.SQRT2 *
              (road || name.startsWith('building-')
                ? 5
                : Math.min(3, 6 / height));
          const w = characters ? 96 : Math.ceil(ppm * Math.SQRT2) + 6;
          const anchor = characters
            ? 94
            : Math.ceil((height * Math.sqrt(0.75) + 0.36) * ppm) + 3;
          const h = characters ? 112 : anchor + Math.ceil(0.4 * ppm) + 3;
          camera.left = -w / 2 / ppm;
          camera.right = -camera.left;
          camera.top = anchor / ppm;
          camera.bottom = (anchor - h) / ppm;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          const turns =
            road && !['road-crossroad-path', 'road-square'].includes(name)
              ? name === 'road-straight'
                ? 2
                : 4
              : 1;
          for (let i = 0; i < (characters ? 9 : turns); i++) {
            if (characters) {
              if (i === 1) {
                mixer.stopAllAction();
                mixer.clipAction(clip('walk')).play();
              }
              if (i) mixer.setTime(((i - 1) * clip('walk').duration) / 8);
              top = i * h;
            } else {
              pivot.rotation.y =
                pack === 'commercial' && name.startsWith('building-')
                  ? Math.PI
                  : (-i * Math.PI) / 2;
              if (left + w > sheet.width) {
                left = 0;
                top = bottom + 2;
              }
            }
            if (top + h > sheet.height) throw Error('Sheet overflow ' + name);
            renderer.render(scene, camera);
            ctx.drawImage(renderer.domElement, left, top);
            const key = name + (turns > 1 ? '-' + i : '');
            if (!characters || i === 0)
              frames[key] = {
                left,
                top,
                w,
                h,
                anchor,
                ppm,
                height,
                width: size.x / unit,
                depth: size.z / unit,
                ...(name === 'building-skyscraper-e'
                  ? { displayOpening: signOpening(pivot, unit) }
                  : {}),
              };
            bottom = Math.max(bottom, top + h);
            if (!characters) left += w + 2;
          }
          if (characters) left += w;
          scene.remove(pivot);
        }
        const cropped = document.createElement('canvas');
        cropped.width = sheet.width;
        cropped.height = bottom;
        cropped.getContext('2d').drawImage(sheet, 0, 0);
        renderer.dispose();
        return { frames, url: cropped.toDataURL('image/webp', 0.96) };
      },
      { pack, names },
    );
    catalog[pack] = result.frames;
    await writeFile(
      output + '/' + pack + '.webp',
      Buffer.from(result.url.split(',')[1], 'base64'),
    );
    console.log(pack, Object.keys(result.frames).length);
  }
  await writeFile(
    output + '/frames.json',
    JSON.stringify(
      catalog,
      (_k, v) => (typeof v === 'number' ? Number(v.toFixed(5)) : v),
      2,
    ) + '\n',
  );
} finally {
  await browser.close();
}
