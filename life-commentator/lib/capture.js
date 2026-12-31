// 相机采集：getUserMedia → ImageCapture.takePhoto → 等比缩放 → JPEG base64（供多模态模型使用）。
// 需要在 app.json 声明 CAMERA，并从用户交互（按键/语音唤醒/点击）中调用。

import { withTimeout as timeoutWith } from './util.js';
import { constructorOf, encodeBase64, getNavigator, imageBlobEncoder } from './env.js';

const DEFAULT_MAX_DIM = 1024; // 送入模型的长边上限，兼顾识别精度与请求体积
const ENCODE_QUALITY = 0.72;
const CAMERA_START_TIMEOUT_MS = 10000;
const TAKE_PHOTO_TIMEOUT_MS = 10000;

export class CaptureError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'CaptureError';
    this.code = code;
  }
}

// 带超时与 CaptureError 的封装；超时后若相机流迟到，立即释放
export function withTimeout(promise, ms, code, message, onLate) {
  return timeoutWith(promise, ms, () => new CaptureError(code, message), onLate);
}

function stopStream(stream) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try { track.stop(); } catch (error) { /* 已停止 */ }
  });
}

function mapCameraError(error) {
  if (error instanceof CaptureError) return error;
  const name = error && error.name;
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
    return new CaptureError('CAMERA_DENIED', '相机权限未开启，请在系统设置中允许相机访问');
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return new CaptureError('NO_CAMERA', '未找到可用相机');
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return new CaptureError('CAMERA_BUSY', '相机被占用，请稍后再试');
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return new CaptureError('CAMERA_CONSTRAINT', '相机不支持请求的采集参数');
  }
  if (name === 'NotSupportedError' || name === 'NotImplementedError' || name === 'TypeError') {
    const mapped = new CaptureError('CAMERA_UNSUPPORTED', '当前环境不支持相机采集');
    mapped.cause = name;
    return mapped;
  }
  const mapped = new CaptureError('CAMERA_FAILED', '相机启动失败');
  mapped.cause = name || String(error);
  return mapped;
}

function bytesToBase64(bytes) {
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return encodeBase64(binary);
}

async function blobToBase64(blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  return { base64: bytesToBase64(bytes), size: bytes.byteLength };
}

// 等比缩放到长边 maxDim，再编码为 JPEG；缩放失败时回退为原始文件
export async function encodeForModel(blob, maxDim = DEFAULT_MAX_DIM) {
  let bitmap = null;
  let out = blob;
  let width = 0;
  let height = 0;
  try {
    bitmap = await createImageBitmap(blob);
    width = bitmap.width;
    height = bitmap.height;
    const longest = Math.max(width, height);
    if (longest > maxDim) {
      const ratio = maxDim / longest;
      const opts = { resizeQuality: 'medium' };
      if (width >= height) opts.resizeWidth = maxDim;
      else opts.resizeHeight = maxDim;
      const small = await createImageBitmap(bitmap, opts);
      bitmap.close();
      bitmap = small;
      width = small.width;
      height = small.height;
      out = await createImageBitmapEncode(small);
    }
  } catch (error) {
    console.warn('[capture] resize skipped', error);
  } finally {
    if (bitmap) { try { bitmap.close(); } catch (error) { /* ignore */ } }
  }
  const { base64, size } = await blobToBase64(out);
  const mime = out.type || 'image/jpeg';
  return { dataUrl: `data:${mime};base64,${base64}`, mime, bytes: size, width, height };
}

async function createImageBitmapEncode(bitmap) {
  const encode = imageBlobEncoder();
  if (!encode) throw new Error('createImageBlob unavailable');
  return encode(bitmap, { type: 'image/jpeg', quality: ENCODE_QUALITY });
}

// 逐级降级的相机约束：完整约束被拒绝时依次退到更简单的形式
const CAMERA_CONSTRAINTS = [
  {
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 2016 },
      height: { ideal: 1512 },
    },
  },
  { video: { facingMode: 'environment' } },
  { video: true },
];

// 依次尝试各级约束；TypeError / OverconstrainedError 时降级，其余错误直接抛出
async function openCameraStream() {
  let lastError = null;
  for (let i = 0; i < CAMERA_CONSTRAINTS.length; i += 1) {
    try {
      return await withTimeout(
        getNavigator().mediaDevices.getUserMedia(CAMERA_CONSTRAINTS[i]),
        CAMERA_START_TIMEOUT_MS,
        'CAMERA_TIMEOUT',
        '相机启动超时，请重试',
        (late) => stopStream(late),
      );
    } catch (error) {
      lastError = error;
      const canDowngrade = i < CAMERA_CONSTRAINTS.length - 1
        && !(error instanceof CaptureError)
        && (error.name === 'TypeError' || error.name === 'OverconstrainedError' || error.name === 'ConstraintNotSatisfiedError');
      if (!canDowngrade) throw error;
      console.warn('[capture] constraints rejected, downgrading', error && error.name);
    }
  }
  throw lastError;
}

export async function capturePhoto({ mode = 'default', maxDim = DEFAULT_MAX_DIM } = {}) {
  const media = getNavigator() && getNavigator().mediaDevices;
  if (!media) {
    throw new CaptureError('NO_MEDIA', '当前环境不支持相机采集');
  }
  let stream;
  try {
    stream = await openCameraStream();
  } catch (error) {
    throw mapCameraError(error);
  }
  const track = stream.getVideoTracks()[0];
  if (!track) {
    stopStream(stream);
    throw new CaptureError('NO_CAMERA', '未找到可用相机');
  }
  try {
    const ImageCaptureCtor = constructorOf('ImageCapture');
    if (!ImageCaptureCtor) throw new CaptureError('NO_MEDIA', '当前环境不支持相机采集');
    const capture = new ImageCaptureCtor(track);
    const raw = await withTimeout(
      capture.takePhoto({ mode, quality: 0.6 }),
      TAKE_PHOTO_TIMEOUT_MS,
      'CAPTURE_TIMEOUT',
      '拍照超时，请重试',
    );
    return await encodeForModel(raw, maxDim);
  } catch (error) {
    if (error instanceof CaptureError) throw error;
    console.warn('[capture] takePhoto failed', error);
    throw new CaptureError('CAPTURE_FAILED', '拍照失败，请重试');
  } finally {
    stopStream(stream);
  }
}
