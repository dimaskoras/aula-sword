import { useEffect, useRef } from 'react';
import { ruLegends, stripColor } from './groups';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {RK_FRAME} from '@shared/models/r75';
import {QK_FRAME} from '@shared/models/qk75';
import {qkCap,qkCase} from './qkGeometry';
import type { Props } from './KeyboardView';

type SceneProps = Props & {
  camera: { pose: number };
  parts?: { display: number[]; knob: number[] };
  screen: HTMLCanvasElement;
  fallback: () => void;
};

function legend(text: string, width: number) {
  const c = document.createElement('canvas');
  c.width = width * 4;
  c.height = 120;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 43px Segoe UI';
  g.fillStyle = '#f2f6ff';
  g.fillText(text.replace(/_[LR]$/, ''), c.width / 2, 58, c.width - 16);
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export default function Model(props: SceneProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  current.current = props;
  const refresh = useRef<() => void>(() => {});
  const { keys, parts, screen } = props;
  useEffect(() => {
    const canvas = ref.current!;
    const fallback = () => current.current.fallback();
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!context) {
      fallback();
      return;
    }
    const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
    const sun = new T.DirectionalLight(0xfffaff, 2.1);
    sun.position.set(-300, -400, 600);
    scene.add(sun, new T.HemisphereLight(0xffffff, 0x939cbb, 1.65));
    const rk=props.modelId==='r75',qk=rk||props.modelId==='qk75';
    const bounds=rk?RK_FRAME:QK_FRAME;
    if(qk){
      sun.intensity=1.85;
      const rim=new T.DirectionalLight(0xfff2d5,.85);
      rim.position.set(380,200,170);
      scene.add(rim);
    }
    const x0 = qk?bounds.x:Math.min(...keys.map((k) => k.x)) - 23,
      y0 = qk?bounds.y:Math.min(...keys.map((k) => k.y)) - 23;
    const w = qk?bounds.width:Math.max(...keys.map((k) => k.x + k.w)) + 23 - x0;
    const h = qk?bounds.height:Math.max(...keys.map((k) => k.y + k.h)) + 23 - y0;
    const cx = x0 + w / 2,
      cy = y0 + h / 2;
    const box = (x: number, y: number, z: number, a: number, b: number, d: number, r: number, color: number) => {
      const mesh = new T.Mesh(
        new RoundedBoxGeometry(a, b, d, 2, r),
        new T.MeshStandardMaterial({ color, roughness: 0.65 }),
      );
      mesh.position.set(x - cx, cy - y, z);
      scene.add(mesh);
      return mesh;
    };
    if(!qk){
      box(cx, cy, -14, w, h, 28, 12, 0xb6bac3);
      box(cx, cy, -4, w - 8, h - 8, 11, 5, 0xdfdfe2);
      box(cx, cy, 1, w - 25, h - 24, 3, 1, 0x393e47);
    }
    const strip = parts ? box(660, 108, 5, 3, 50, 3, 1, 0) : null;
    const display = new T.CanvasTexture(screen);
    display.colorSpace = T.SRGBColorSpace;
    const dialParts: T.Mesh<T.CylinderGeometry, T.MeshStandardMaterial>[] = [];
    if(qk)dialParts.push(...qkCase(scene,rk));
    const knobCode = -1;
    if (parts) {
      const [x, y, a, b] = parts.display;
      box(x + a / 2, y + b / 2, 6, a + 6, b + 6, 10, 4, 0x080a0c);
      const tft = new T.Mesh(new T.PlaneGeometry(a, b), new T.MeshBasicMaterial({ map: display }));
      tft.position.set(x + a / 2 - cx, cy - y - b / 2, 11.1);
      scene.add(tft);
      const [u, v, r] = parts.knob;
      for (const [radius, z, depth, color] of [
        [r + 2, 5, 6, 0x10161c],
        [r, 16, 19, 0x929eae],
        [r - 2, 26, 2, 0xeef2f6],
      ]) {
        const dial = new T.Mesh(
          new T.CylinderGeometry(radius, radius, depth, 64),
          new T.MeshStandardMaterial({ color }),
        );
        dial.rotation.x = Math.PI / 2;
        dial.position.set(u - cx, cy - v, z);
        dial.userData.code = knobCode;
        dialParts.push(dial);
        scene.add(dial);
      }
      box(u, v - r + 6, 27.5, 2, 7, 1, 0.5, 0x60cdff);
    }
    const photo = props.photo;
    const source = new Image();
    const atlas=qk?new T.Texture(source):null;
    if(atlas){
      atlas.colorSpace=T.SRGBColorSpace;
      atlas.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      source.onload=()=>{atlas.needsUpdate=true;invalidate()};
      source.onerror=fallback;
      source.src=photo!.src;
    }
    const caps = keys.filter(k=>!qk||k.code!==168).map((k) => {
      const x = k.x + k.w / 2,
        y = k.y + k.h / 2;
      const spread=qk?1.8:5;
      const light = box(x, y, 5, k.w + spread, k.h + spread, 4, 2, 0);
      const cap = atlas?qkCap(k,atlas,rk):box(x, y, 13, k.w + 2, k.h + 2, 15, 3, 0x454954);
      if(atlas)scene.add(cap);
      cap.userData.code = k.code;
      const label = qk?null:new T.Mesh(
        new T.PlaneGeometry(k.w, k.h),
        new T.MeshBasicMaterial({ map: legend(k.name, k.w), transparent: true }),
      );
      if(label){
        label.position.z = 7.6;
        label.material.toneMapped = false;
        cap.add(label);
      }
      const ring = new T.Mesh(
        new RoundedBoxGeometry(k.w + spread, k.h + spread, 2, 2, 1),
        new T.MeshBasicMaterial({ color: 0x60cdff }),
      );
      ring.position.z = 5;
      cap.add(ring);
      return { code: k.code, cap, light, ring, label };
    });
    // Sample the matching keycap from the same vendor sheet used by the SVG.
    // The top face carries its legends. Side walls take their colour from the cap.
    if (photo && !atlas) {
      source.onload = () => {
        caps.forEach(({ label, cap }, i) => {
          if(!label)return;
          const k = keys[i];
          const surface = label.material.map!.image as HTMLCanvasElement;
          const g = surface.getContext('2d', { willReadFrequently: true })!;
          const sx = source.naturalWidth / photo.width,
            sy = source.naturalHeight / photo.height;
          g.clearRect(0, 0, surface.width, surface.height);
          g.beginPath();
          g.roundRect(0, 0, surface.width, surface.height, 12);
          g.clip();
          g.drawImage(source, k.x * sx, k.y * sy, k.w * sx, k.h * sy, 0, 0, surface.width, surface.height);
          if (parts && ruLegends[k.code]) {
            g.fillStyle = '#25364d';
            g.textAlign = 'right';
            g.textBaseline = 'alphabetic';
            g.font = '600 40px Segoe UI';
            g.fillText(ruLegends[k.code], surface.width - 16, 96);
          }
          const [r, gc, b] = g.getImageData(surface.width * 0.72, 25, 1, 1).data;
          cap.material.color.setRGB(r / 255, gc / 255, b / 255, T.SRGBColorSpace).multiplyScalar(0.64);
          label.material.map!.needsUpdate = true;
        });
        invalidate();
      };
      source.src = photo.src;
    }
    let dialPressed=false;
    let tilt = 0,
      yaw = 0,
      zoom = 1,
      last: SceneProps['camera'] | undefined;
    let hover: number | undefined,
      down: number | undefined,
      frame = 0;
    function draw() {
      frame = 0;
      if (document.hidden) return;
      const state = current.current;
      if (strip) strip.material.emissive.set(stripColor(state.barMode));
      if (last !== state.camera) {
        last = state.camera;
        [tilt, yaw] = [
          [0, 0],
          [0.75, -0.095],
          [1.23, 1.05],
        ][last.pose];
        zoom = 1;
      }
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      const dx = w * Math.abs(Math.cos(yaw)) + h * Math.abs(Math.sin(yaw));
      const dy = (h * Math.abs(Math.cos(yaw)) + w * Math.abs(Math.sin(yaw))) * Math.cos(tilt) + (qk?84:62) * Math.sin(tilt);
      const half = (Math.max(dx / aspect, dy) * 0.503) / zoom;
      Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
      camera.position.set(0, -1000 * Math.sin(tilt), 1000 * Math.cos(tilt)).applyAxisAngle(new T.Vector3(0, 0, 1), yaw);
      camera.up.set(-Math.sin(yaw), Math.cos(yaw), 0);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      let moving = false;
      for (const { code, cap, light, ring } of caps) {
        const active = state.pressed?.has(code) || code === down;
        const target = qk?(active?10:code===hover?16:14):active ? 9 : code === hover ? 19 : 13;
        cap.position.z += (target - cap.position.z) * 0.42;
        if (Math.abs(target - cap.position.z) > 0.05) moving = true;
        const rgb = state.colors?.[code];
        const glow = light.material.emissive;
        if (rgb) glow.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, T.SRGBColorSpace);
        else glow.setHex(0x10141b);
        cap.material.emissive.copy(glow).multiplyScalar(active ? 0.75 : 0.13);
        ring.visible = !!(active || code === hover || state.selected?.has(code));
        ring.material.color.setHex(active || code === hover ? 0xffffff : 0x60cdff);
      }
      for (const dial of dialParts) {
        if(qk&&dial.userData.rest>5){
          const z=dial.userData.rest-(dialPressed?2.5:0);
          dial.position.z+=(z-dial.position.z)*.42;
          if(Math.abs(z-dial.position.z)>.05)moving=true;
        }
        dial.material.emissive.setHex(state.onKnob && (state.knobSelected || hover === knobCode) ? 0x174d68 : 0);
      }
      renderer.render(scene, camera);
      if (moving) invalidate();
    }
    function invalidate() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    refresh.current = invalidate;
    const resize = new ResizeObserver(() => {
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
      invalidate();
    });
    resize.observe(canvas);
    const ray = new T.Raycaster(),
      objects = caps.map((c) => c.cap);
    const pick = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(
        new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
        camera,
      );
      return ray.intersectObjects(current.current.onKnob ? [...objects, ...dialParts] : objects, false)[0]?.object.userData.code as number | undefined;
    };
    let orbit = false,
      px = 0,
      py = 0,
      painted: number | undefined;
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      down = e.button === 0 ? pick(e) : undefined;
      orbit = down === undefined;
      px = e.clientX;
      py = e.clientY;
      painted = down;
      if (down === knobCode) {
        dialPressed=true;
        current.current.onKnob?.();
        down = undefined;
      }
      if (down !== undefined) current.current.onKey?.(down, false, e.ctrlKey);
      invalidate();
    };
    canvas.onpointermove = (e) => {
      if (orbit) {
        yaw += (e.clientX - px) * 0.009;
        tilt = T.MathUtils.clamp(tilt + (e.clientY - py) * 0.009, 0, 1.48);
        px = e.clientX;
        py = e.clientY;
        hover = undefined;
      } else {
        hover = pick(e);
        if (down !== undefined && hover !== undefined && hover !== knobCode && hover !== painted) {
          current.current.onKey?.(hover, true, e.ctrlKey);
          painted = hover;
        }
      }
      canvas.style.cursor = orbit ? 'grabbing' : hover === undefined ? 'grab' : 'pointer';
      invalidate();
    };
    canvas.onpointerleave = () => {
      hover = undefined;
      invalidate();
    };
    canvas.onlostpointercapture = () => {
      orbit = false;
      dialPressed=false;
      down = undefined;
      invalidate();
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      zoom = T.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.5, 4);
      invalidate();
    };
    const upload = () => {
      display.needsUpdate = true;
      invalidate();
    };
    screen.addEventListener('frame', upload);
    canvas.addEventListener('webglcontextlost', fallback);
    document.addEventListener('visibilitychange', invalidate);
    invalidate();
    return () => {
      source.onload = null;
      source.onerror=null;
      atlas?.dispose();
      resize.disconnect();
      screen.removeEventListener('frame', upload);
      canvas.removeEventListener('webglcontextlost', fallback);
      document.removeEventListener('visibilitychange', invalidate);
      canvas.onwheel =
        canvas.onpointerdown =
        canvas.onpointermove =
        canvas.onpointerleave =
        canvas.onlostpointercapture =
          null;
      cancelAnimationFrame(frame);
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          if(o.material.map!==atlas)o.material.map?.dispose();
          o.material.dispose();
        }
      });
      display.dispose();
      renderer.dispose();
    };
  }, [keys, parts, screen,props.modelId,props.photo?.src]);
  useEffect(() => refresh.current());
  return <canvas className="w-full h-full touch-none" ref={ref} onContextMenu={(e) => e.preventDefault()} />;
}
