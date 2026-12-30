// Finds the hand, names the sign, and learns new signs.
import { GestureRecognizer, FilesetResolver } from './vendor/mediapipe/vision_bundle.mjs';

/** The seven signs the ready-made model knows. `Pointing_Up` and the others are the model's own names. */
export const SIGNS = { Open_Palm: 'Open palm', Closed_Fist: 'Fist', Pointing_Up: 'Pointing up', Victory: 'Victory', Thumb_Up: 'Thumbs up', Thumb_Down: 'Thumbs down', ILoveYou: 'I love you' };
const MODEL_BYTES = 8_373_440;

/** Turns 21 points into 63 numbers that do not depend on where the hand is, how big it is, or if it is left or right. */
export function shape(points, ratio, hand) {
  const flip = hand === 'Left' ? -1 : 1, wrist = points[0];
  const moved = points.map((p) => [(p.x - wrist.x) * ratio * flip, p.y - wrist.y, (p.z - wrist.z) * ratio]);
  const size = Math.hypot(...moved[9]) || 1; // from the wrist to the base of the middle finger
  return moved.flat().map((n) => Math.round((n / size) * 1000) / 1000);
}

/** The average distance between the points of two hand shapes. */
export function distance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 3) sum += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]);
  return sum / (a.length / 3);
}

/** Looks through every recorded example and returns the sign with the closest ones, if they are close enough. */
export function closestTaught(now, taught, limit = 0.22) {
  let best = null;
  for (const sign of taught) {
    const near = sign.examples.map((e) => distance(now, e)).sort((a, b) => a - b).slice(0, 3);
    const d = near.reduce((a, b) => a + b, 0) / near.length;
    if (d < limit && (!best || d < best.distance)) best = { name: sign.name, distance: d };
  }
  return best;
}

let loading, mode = 'IMAGE';
export function load(progress = () => {}) {
  loading ??= (async () => {
    const res = await fetch(new URL('./vendor/mediapipe/gesture_recognizer.task', import.meta.url));
    if (!res.ok) throw new Error(`The model answered ${res.status}`);
    const reader = res.body.getReader(), parts = [];
    for (let got = 0; ;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      progress(Math.min(1, (got += value.length) / MODEL_BYTES));
    }
    const model = await new Blob(parts).arrayBuffer();
    const files = await FilesetResolver.forVisionTasks(new URL('./vendor/mediapipe', import.meta.url).href);
    const make = (delegate) => GestureRecognizer.createFromOptions(files, { baseOptions: { modelAssetBuffer: new Uint8Array(model.slice(0)), delegate }, runningMode: 'IMAGE', numHands: 1 });
    return make('GPU').catch(() => make('CPU'));
  })();
  loading.catch(() => { loading = undefined; });
  return loading;
}

/** Reads one photo or one camera frame. Returns the points and the name of the sign, or null without a hand. */
export async function read(source, taught = []) {
  const model = await load(), film = source instanceof HTMLVideoElement;
  if (mode !== (film ? 'VIDEO' : 'IMAGE')) await model.setOptions({ runningMode: (mode = film ? 'VIDEO' : 'IMAGE') });
  const r = film ? model.recognizeForVideo(source, performance.now()) : model.recognize(source);
  if (!r.landmarks.length) return null;
  const ratio = film ? source.videoWidth / source.videoHeight : source.naturalWidth / source.naturalHeight;
  const now = shape(r.landmarks[0], ratio, r.handedness[0]?.[0]?.categoryName);
  const own = closestTaught(now, taught), known = r.gestures[0]?.[0];
  return { points: r.landmarks[0], shape: now, sign: own?.name ?? (known?.score > 0.5 ? SIGNS[known.categoryName] ?? null : null) };
}

/** Calls a sign only after several frames agree, so the name does not jump around. */
export class Steady {
  last = [];
  add(sign) {
    this.last = [...this.last, sign].slice(-6);
    return sign && this.last.filter((s) => s === sign).length >= 4 ? sign : null;
  }
}
