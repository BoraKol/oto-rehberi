import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { storage } from './firebase';

export const ALLOWED_RECEIPT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export type AllowedReceiptMimeType = (typeof ALLOWED_RECEIPT_TYPES)[number];

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB

export interface UploadedReceipt {
  url: string;
  path: string | null;
  fileName: string;
  mimeType: string;
}

export function validateReceiptFile(file: File): string | null {
  if (!ALLOWED_RECEIPT_TYPES.includes(file.type as AllowedReceiptMimeType)) {
    return 'Desteklenmeyen dosya türü. Yalnızca JPG, PNG, WEBP veya PDF yükleyebilirsiniz.';
  }
  if (file.size === 0) {
    return 'Seçilen dosya boş görünüyor.';
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    return 'Dosya boyutu 5 MB sınırını aşıyor. Daha küçük bir görsel veya PDF seçin.';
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

/**
 * Compresses images client-side for Demo Mode localStorage previews and immediately
 * releases canvas pixel buffers to minimize memory pressure.
 */
async function fileToCompressedLocalDataUrl(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<string> {
  onProgress?.(20);
  if (file.type === 'application/pdf') {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        onProgress?.(100);
        resolve(String(reader.result));
      };
      reader.onerror = () => reject(new Error('PDF dosyası okunamadı.'));
      reader.readAsDataURL(file);
    });
  }

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    const cleanup = () => URL.revokeObjectURL(objectUrl);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      try {
        onProgress?.(60);
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Görsel işleme bağlamı oluşturulamadı.');
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        onProgress?.(100);
        resolve(dataUrl);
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
}

/**
 * Uploads a service invoice/receipt to Firebase Storage (authenticated mode)
 * or creates a compressed local preview (Demo Mode).
 */
export async function uploadReceiptFile(params: {
  file: File;
  userId: string;
  isDemoMode: boolean;
  onProgress?: (percent: number) => void;
}): Promise<UploadedReceipt> {
  const { file, userId, isDemoMode, onProgress } = params;
  const validationError = validateReceiptFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const signatureValid = await hasValidFileSignature(file);
  if (!signatureValid) {
    throw new Error('Dosya içeriği beklenen JPG, PNG, WEBP veya PDF biçimiyle eşleşmiyor.');
  }

  const safeName = sanitizeFileName(file.name);

  if (isDemoMode || !storage) {
    const dataUrl = await fileToCompressedLocalDataUrl(file, onProgress);
    return {
      url: dataUrl,
      path: null,
      fileName: safeName,
      mimeType: file.type,
    };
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
 * Deletes an uploaded receipt from Firebase Storage if a storage path exists.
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
