// Görüntü kaynakları: canlı kamera ve video dosyası.
// İkisi de her yeni karede onFrame(video, t) çağırır. t: saniye, kaynağın kendi zamanı.

export type OnFrame = (video: HTMLVideoElement, t: number) => void | Promise<void>;

export type SourceStats = { frames: number };

/** Canlı kamera. Model yavaş kalırsa aradaki kareler atlanır; canlıda istenen budur. */
export async function startCamera(video: HTMLVideoElement, onFrame: OnFrame, width = 1280, height = 720, fps = 30) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: fps } },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();

  let running = true;
  let busy = false;
  const loop = (_now: number, meta: VideoFrameCallbackMetadata) => {
    if (!running) return;
    if (!busy) {
      busy = true;
      Promise.resolve(onFrame(video, meta.mediaTime)).finally(() => (busy = false));
    }
    video.requestVideoFrameCallback(loop);
  };
  video.requestVideoFrameCallback(loop);

  return () => {
    running = false;
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
}

/**
 * Video dosyasını kare kare işler. Videoyu oynatmaz; küçük adımlarla ileri atlar (seek).
 * Her adımda görüntünün küçük bir kopyasının piksel izine bakar; iz değiştiyse yeni karedir.
 * Oynatarak işlemek kare atlıyordu, mediaTime de seek'te güvenilir değil (Faz 1 denemesi).
 * t: karenin ilk görüldüğü adım; gerçek zamandan en fazla bir adım (stepSec) sonradır.
 */
export async function runVideoFile(
  video: HTMLVideoElement,
  url: string,
  onFrame: OnFrame,
  stepSec: number,
): Promise<SourceStats> {
  video.srcObject = null;
  video.muted = true;
  video.src = url;
  await new Promise<void>((res, rej) => {
    video.onloadeddata = () => res();
    video.onerror = () => rej(new Error(`Video açılamadı: ${url}`));
  });

  const thumb = new OffscreenCanvas(64, 36);
  const g = thumb.getContext('2d', { willReadFrequently: true })!;
  const stats: SourceStats = { frames: 0 };
  let prev: number | null = null;

  for (let i = 0; i * stepSec < video.duration; i++) {
    const t = i * stepSec;
    await new Promise<void>((res) => {
      video.onseeked = () => res();
      video.currentTime = t;
    });
    g.drawImage(video, 0, 0, thumb.width, thumb.height);
    const h = pixelHash(g.getImageData(0, 0, thumb.width, thumb.height).data);
    if (h === prev) continue;
    prev = h;
    stats.frames++;
    await onFrame(video, t);
  }
  return stats;
}

function pixelHash(d: Uint8ClampedArray): number {
  let h = 0;
  for (let k = 0; k < d.length; k += 4) h = (h * 31 + d[k] + d[k + 1] * 7 + d[k + 2] * 13) | 0;
  return h;
}
