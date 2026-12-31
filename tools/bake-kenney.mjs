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
        // Plan coordinates are fractions of the bounding box, measured from
        // its centre. Only the horizontal layout is authored. The GLB gives
        // each mount its actual elevation and surface normal.
        const row = (xs, zs) => zs.flatMap((z) => xs.map((x) => [x, z]));
        const roofs = {
          // Single run below the ridge. H and I have offset ridgelines.
          s: [0.435, row([-0.35, -0.117, 0.117, 0.35], [0.25])],
          h: [0.29, row([0.245, 0.39], [-0.14, 0.14])],
          i: [0.32, row([0.18, 0.38], [-0.15, 0.15])],
          // The barrel roof has narrow planar strips along its length.
          j: [0.174, row([0.22], [-0.245, -0.08, 0.085, 0.25])],
          // Racks on the flat deck, clear of vents, skylights and parapets.
          q: [0.26, row([-0.336], [-0.068, 0.052, 0.172, 0.292])],
          o: [0.264, row([-0.173, 0.173], [-0.207, -0.053])],
          a: [0.483, row([-0.14, 0.125], [-0.17, 0.103])],
          d: [0.259, row([-0.17, 0.17], [-0.119, 0.006])],
        };
        const panels = new Map();
        async function mountPanels(model, bounds, size, [length, places]) {
          const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
          const center = bounds.getCenter(new T.Vector3());
          function surface(x, z) {
            ray.ray.origin.set(x, bounds.max.y + 1, z);
            const hit = ray.intersectObject(model, true)[0];
            if (!hit?.face) throw Error('Missing roof surface');
            return {
              point: hit.point,
              normal: hit.face.normal
                .clone()
                .transformDirection(hit.object.matrixWorld),
            };
          }
          const mounts = [];
          for (const [u, v] of places) {
            const { point, normal } = surface(
              center.x + size.x * u,
              center.z + size.z * v,
            );
            const flat = normal.y > 0.999;
            const key = flat ? 'landscape' : 'flat';
            if (!panels.has(key)) {
              const { scene } = await loader.loadAsync(
                '/art/kenney/industrial/solar-panel-' + key + '.glb',
              );
              panels.set(key, scene);
            }
            const panel = panels.get(key).clone();
            const box = new T.Box3().setFromObject(panel, true);
            const extent = box.getSize(new T.Vector3());
            const base = box.getCenter(new T.Vector3());
            base.y = box.min.y;
            panel.position.sub(base);
            const mount = new T.Group();
            mount.add(panel);
            mount.position.copy(point);
            mount.scale.setScalar(length / Math.max(extent.x, extent.z));
            mount.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), normal);
            if (flat) mount.rotateY(Math.PI);
            else if (normal.z > 0.1) mount.rotateY(Math.PI / 2);
            // Reject overhangs or a changed mesh before exporting the sheet.
            for (const dx of [-0.5, 0, 0.5])
              for (const dz of [-0.5, 0, 0.5]) {
                const foot = mount.localToWorld(
                  new T.Vector3(dx * extent.x, 0, dz * extent.z),
                );
                if (Math.abs(surface(foot.x, foot.z).point.y - foot.y) > 0.001)
                  throw Error(
                    'Unsupported panel on ' +
                      model.name +
                      ' at ' +
                      [u, v] +
                      ' near ' +
                      foot.toArray(),
                  );
              }
            mounts.push(mount);
          }
          return mounts;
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
            'solar-panel-landscape-group',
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
          const roof =
            pack === 'industrial' && name.startsWith('building-')
              ? roofs[name.slice(9)]
              : undefined;
          const mounts = roof
            ? await mountPanels(model, bounds, size, roof)
            : [];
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
          if (mounts.length) {
            // Depth-test the mounts against the building without copying
            // building pixels. Store one tightly cropped overlay per count.
            const depthOnly = new T.MeshBasicMaterial({ colorWrite: false });
            model.traverse((o) => {
              if (o.isMesh) o.material = depthOnly;
            });
            const overlays = (frames[name].solar = []);
            const scratch = document.createElement('canvas');
            scratch.width = w;
            scratch.height = h;
            const scan = scratch.getContext('2d', { willReadFrequently: true });
            for (const mount of mounts) {
              model.add(mount);
              renderer.render(scene, camera);
              scan.clearRect(0, 0, w, h);
              scan.drawImage(renderer.domElement, 0, 0);
              const pixels = scan.getImageData(0, 0, w, h).data;
              let x = w,
                y = h,
                right = 0,
                base = 0;
              for (let px = 0; px < w * h; px++)
                if (pixels[4 * px + 3]) {
                  const a = px % w,
                    b = Math.floor(px / w);
                  x = Math.min(x, a);
                  y = Math.min(y, b);
                  right = Math.max(right, a + 1);
                  base = Math.max(base, b + 1);
                }
              const width = right - x,
                rows = base - y;
              if (width <= 0 || rows <= 0)
                throw Error('Hidden panels on ' + name);
              if (left + width > sheet.width) {
                left = 0;
                top = bottom + 2;
              }
              if (top + rows > sheet.height)
                throw Error('Sheet overflow ' + name);
              ctx.drawImage(scratch, x, y, width, rows, left, top, width, rows);
              overlays.push({ left, top, w: width, h: rows, x, y });
              left += width + 2;
              bottom = Math.max(bottom, top + rows);
            }
            depthOnly.dispose();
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
