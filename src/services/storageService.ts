import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { FIELD_LIMITS } from '../types/vehicle';
import { isCloudStorageEnabled, storage } from './firebase';

export const ALLOWED_RECEIPT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export type AllowedReceiptMimeType = (typeof ALLOWED_RECEIPT_TYPES)[number];

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB source ceiling before client-side compression
export const MAX_INLINE_RECEIPT_DATA_URL_CHARS = FIELD_LIMITS.RECEIPT_URL_MAX; // 350,000 chars (~262 KB binary, well under 1 MiB Firestore doc ceiling)
export const MAX_INLINE_PDF_BYTES = FIELD_LIMITS.RECEIPT_INLINE_PDF_MAX_BYTES; // 250 KB

export interface CompressionPass {
  readonly maxDim: number;
  readonly quality: number;
}

/** Progressive JPEG compression ladder balancing receipt text legibility with Firestore document budgets. */
export const INLINE_IMAGE_COMPRESSION_LADDER: readonly CompressionPass[] = [
  { maxDim: 1280, quality: 0.78 },
  { maxDim: 1280, quality: 0.64 },
  { maxDim: 1024, quality: 0.56 },
  { maxDim: 860, quality: 0.48 },
  { maxDim: 720, quality: 0.4 },
];

export interface UploadedReceipt {
  url: string;
  path: string | null;
  fileName: string;
  mimeType: string;
}

export function isUsingInlineReceiptStorage(isDemoMode: boolean): boolean {
  return isDemoMode || !isCloudStorageEnabled || !storage;
}

export function validateReceiptFile(
  file: Pick<File, 'type' | 'size'>,
  options?: { inlineMode?: boolean },
): string | null {
  if (!ALLOWED_RECEIPT_TYPES.includes(file.type as AllowedReceiptMimeType)) {
    return 'Desteklenmeyen dosya türü. Yalnızca JPG, PNG, WEBP veya PDF yükleyebilirsiniz.';
  }
  if (file.size === 0) {
    return 'Seçilen dosya boş görünüyor.';
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    return 'Dosya boyutu 5 MB sınırını aşıyor. Daha küçük bir görsel veya PDF seçin.';
  }
  if (options?.inlineMode && file.type === 'application/pdf' && file.size > MAX_INLINE_PDF_BYTES) {
    return 'Ücretsiz bulut arşivinde PDF faturalar en fazla 250 KB olabilir. Daha büyük faturalar için faturanın fotoğrafını (JPG/PNG/WEBP) yükleyin — otomatik sıkıştırılır.';
  }
  return null;
}

/**
 * Pure helper evaluating progressive compression outputs against the Firestore data-URL ceiling.
 */
export function selectCompressedDataUrl(
  renderPass: (pass: CompressionPass) => string,
  maxChars: number = MAX_INLINE_RECEIPT_DATA_URL_CHARS,
  ladder: readonly CompressionPass[] = INLINE_IMAGE_COMPRESSION_LADDER,
): string | null {
  for (const pass of ladder) {
    const candidate = renderPass(pass);
    if (candidate.length > 0 && candidate.length <= maxChars) {
      return candidate;
    }
  }
  return null;
}

/**
 * Verifies actual magic bytes of uploaded files (defense against spoofed MIME extensions).
 */
async function hasValidFileSignature(file: File): Promise<boolean> {
  try {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (header.length < 4) return false;

    if (file.type === 'application/pdf') {
      // %PDF
      return header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46;
    }
    if (file.type === 'image/jpeg') {
      return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    }
    if (file.type === 'image/png') {
      return (
        header[0] === 0x89 &&
        header[1] === 0x50 &&
        header[2] === 0x4e &&
        header[3] === 0x47
      );
    }
    if (file.type === 'image/webp') {
      // RIFF....WEBP
      return (
        header.length >= 12 &&
        header[0] === 0x52 &&
        header[1] === 0x49 &&
        header[2] === 0x46 &&
        header[3] === 0x46 &&
        header[8] === 0x57 &&
        header[9] === 0x45 &&
        header[10] === 0x42 &&
        header[11] === 0x50
      );
    }
    return false;
  } catch {
    return false;
  }
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

function toJpegFileName(safeName: string): string {
  return safeName.replace(/\.(png|webp|jpeg|jpg)$/i, '') + '.jpg';
}

/**
 * Compresses receipt images client-side (stripping EXIF GPS/device metadata via canvas redraw)
 * to fit strictly within Firestore's inline budget, and immediately releases canvas pixel buffers.
 */
async function fileToCompressedInlineReceipt(
  file: File,
  safeName: string,
  onProgress?: (percent: number) => void,
): Promise<UploadedReceipt> {
  onProgress?.(20);

  if (file.type === 'application/pdf') {
    if (file.size > MAX_INLINE_PDF_BYTES) {
      throw new Error(
        'Ücretsiz bulut arşivinde PDF faturalar en fazla 250 KB olabilir. Daha büyük faturalar için faturanın fotoğrafını (JPG/PNG/WEBP) yükleyin.',
      );
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        onProgress?.(100);
        resolve(String(reader.result));
      };
      reader.onerror = () => reject(new Error('PDF dosyası okunamadı.'));
      reader.readAsDataURL(file);
    });

    if (dataUrl.length > MAX_INLINE_RECEIPT_DATA_URL_CHARS) {
      throw new Error(
        'PDF dosyası sıkıştırılamadığı için bulut kayıt sınırını aştı. Lütfen faturayı fotoğraf (JPG/PNG) olarak yükleyin.',
      );
    }

    return {
      url: dataUrl,
      path: null,
      fileName: safeName,
      mimeType: 'application/pdf',
    };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    const cleanup = () => URL.revokeObjectURL(objectUrl);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      try {
        onProgress?.(55);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Görsel işleme bağlamı oluşturulamadı.');
        }

        const compressed = selectCompressedDataUrl((pass) => {
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (width > pass.maxDim || height > pass.maxDim) {
            const ratio = Math.min(pass.maxDim / width, pass.maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          canvas.width = width;
          canvas.height = height;
          // Fill white background before drawing transparent PNG/WEBP receipts for clean JPEG contrast
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          return canvas.toDataURL('image/jpeg', pass.quality);
        });

        if (!compressed) {
          throw new Error(
            'Görsel boyutu sıkıştırıldıktan sonra bile kayıt sınırını aşıyor. Lütfen daha düşük çözünürlüklü bir fotoğraf seçin.',
          );
        }

        onProgress?.(100);
        resolve(compressed);
      } catch (err) {
        reject(err);
      } finally {
        cleanup();
        // Release GPU/RAM backing store immediately
        canvas.width = 0;
        canvas.height = 0;
      }
    };
    img.onerror = () => {
      cleanup();
      reject(new Error('Görsel dosyası okunamadı.'));
    };
    img.src = objectUrl;
  });

  return {
    url: dataUrl,
    path: null,
    fileName: toJpegFileName(safeName),
    mimeType: 'image/jpeg',
  };
}

/**
 * Prepares or uploads a service invoice/receipt.
 * - Default (Spark / zero-cost & Demo Mode): Progressive client-side compression stored directly
 *   inside the user's isolated Firestore maintenance log (0 external storage cost, strips EXIF).
 * - Optional Blaze Storage (`VITE_FIREBASE_STORAGE_ENABLED=true`): Uploads to `/users/{uid}/receipts/`.
 */
export async function uploadReceiptFile(params: {
  file: File;
  userId: string;
  isDemoMode: boolean;
  onProgress?: (percent: number) => void;
}): Promise<UploadedReceipt> {
  const { file, userId, isDemoMode, onProgress } = params;
  const inlineMode = isUsingInlineReceiptStorage(isDemoMode);

  const validationError = validateReceiptFile(file, { inlineMode });
  if (validationError) {
    throw new Error(validationError);
  }

  const signatureValid = await hasValidFileSignature(file);
  if (!signatureValid) {
    throw new Error('Dosya içeriği beklenen JPG, PNG, WEBP veya PDF biçimiyle eşleşmiyor.');
  }

  const safeName = sanitizeFileName(file.name);

  if (inlineMode || !storage) {
    return fileToCompressedInlineReceipt(file, safeName, onProgress);
  }

  const storagePath = `users/${userId}/receipts/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise<UploadedReceipt>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type,
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress?.(pct);
        }
      },
      (error) => {
        reject(
          new Error(
            error.code === 'storage/unauthorized'
              ? 'Dosya yükleme izni doğrulanamadı. E-posta adresinizin doğrulandığından ve oturumunuzun aktif olduğundan emin olun.'
              : 'Fatura dosyası yüklenemedi. Lütfen tekrar deneyin.',
          ),
        );
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve({
            url,
            path: storagePath,
            fileName: safeName,
            mimeType: file.type,
          });
        } catch {
          reject(new Error('Yüklenen dosyanın bağlantısı alınamadı.'));
        }
      },
    );
  });
}

/**
 * Deletes an uploaded receipt from Firebase Storage if a legacy/Blaze storage path exists.
 * Inline Firestore receipts are automatically removed when their parent maintenance log is deleted.
 */
export async function deleteReceiptFile(receiptPath: string | null): Promise<void> {
  if (!receiptPath || !storage) return;
  try {
    const fileRef = ref(storage, receiptPath);
    await deleteObject(fileRef);
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code !== 'storage/object-not-found') {
      throw new Error('Fiş dosyası bulut depolamadan silinemedi.');
    }
  }
}
