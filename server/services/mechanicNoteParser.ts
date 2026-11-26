import { GoogleGenAI, Type } from '@google/genai';
import {
  FIELD_LIMITS,
  MAINTENANCE_CATEGORIES,
  type MaintenanceCategory,
  type ParsedNote,
} from '../../src/types/vehicle.ts';
import { isConfiguredSecret, resolveSafeGeminiModel } from '../config.ts';

export type ParserErrorCode =
  | 'INVALID_INPUT'
  | 'API_KEY_MISSING'
  | 'API_KEY_INVALID'
  | 'RATE_LIMITED'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_EMPTY'
  | 'UNEXPECTED';

export class ParserServiceError extends Error {
  readonly code: ParserErrorCode;
  readonly statusCode: number;

  constructor(code: ParserErrorCode, statusCode: number, message: string) {
    super(message);
    this.name = 'ParserServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface ParseMechanicNoteInput {
  text: string;
  currentOdometerKm: number | null;
}

export interface ParseMechanicNoteOutput {
  parsed: ParsedNote;
  model: string;
}

export interface IMechanicNoteParser {
  readonly modelName: string;
  parse(input: ParseMechanicNoteInput): Promise<ParseMechanicNoteOutput>;
}

const MAX_INPUT_TEXT_LENGTH = 1500;
const MIN_INPUT_TEXT_LENGTH = 4;

// Defense-in-depth Zero-KVKK patterns (Turkish license plates, 11-digit TCKN, 17-char VIN)
const TR_PLATE_PATTERN = /\b(0[1-9]|[1-7][0-9]|8[01])\s?[A-ZÇĞİÖŞÜ]{1,3}\s?\d{2,4}\b/gi;
const TCKN_PATTERN = /\b[1-9]\d{10}\b/g;
const VIN_PATTERN = /\b[A-HJ-NPR-Z0-9]{17}\b/g;

export function redactKvkkPii(text: string): string {
  return text
    .replace(TR_PLATE_PATTERN, '[gizlendi]')
    .replace(TCKN_PATTERN, '[gizlendi]')
    .replace(VIN_PATTERN, '[gizlendi]')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function sanitizeParsedNote(
  raw: Record<string, unknown>,
  originalText: string,
): ParsedNote {
  const category = MAINTENANCE_CATEGORIES.includes(raw.category as MaintenanceCategory)
    ? (raw.category as MaintenanceCategory)
    : 'Diğer';

  const rawOdo =
    typeof raw.odometerKm === 'number' && Number.isFinite(raw.odometerKm)
      ? Math.max(FIELD_LIMITS.ODOMETER_MIN, Math.min(FIELD_LIMITS.ODOMETER_MAX, Math.round(raw.odometerKm)))
      : null;

  const rawNextKm =
    typeof raw.recommendedNextKm === 'number' && Number.isFinite(raw.recommendedNextKm)
      ? Math.max(0, Math.min(2_500_000, Math.round(raw.recommendedNextKm)))
      : null;

  const rawCost =
    typeof raw.totalCostTry === 'number' && Number.isFinite(raw.totalCostTry)
      ? Math.max(0, Math.min(FIELD_LIMITS.COST_MAX, Math.round(raw.totalCostTry)))
      : null;

  const rawDate =
    typeof raw.date === 'string' && FIELD_LIMITS.DATE_PATTERN.test(raw.date.trim())
      ? raw.date.trim()
      : null;

  const partsReplaced = Array.isArray(raw.partsReplaced)
    ? raw.partsReplaced
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .map((p) => redactKvkkPii(p).slice(0, FIELD_LIMITS.PART_ITEM_MAX))
        .filter((p) => p.length > 0)
        .slice(0, FIELD_LIMITS.PARTS_MAX_COUNT)
    : [];

  const fluidSpec =
    typeof raw.fluidSpec === 'string' && raw.fluidSpec.trim().length > 0
      ? redactKvkkPii(raw.fluidSpec).slice(0, FIELD_LIMITS.FLUID_SPEC_MAX)
      : null;

  const workshopName =
    typeof raw.workshopName === 'string' && raw.workshopName.trim().length > 0
      ? redactKvkkPii(raw.workshopName).slice(0, FIELD_LIMITS.WORKSHOP_MAX)
      : null;

  const notesCandidate =
    typeof raw.notes === 'string' && raw.notes.trim().length > 0 ? raw.notes : originalText;
  const notes = redactKvkkPii(notesCandidate).slice(0, FIELD_LIMITS.NOTES_MAX);

  return {
    odometerKm: rawOdo,
    date: rawDate,
    category,
    partsReplaced,
    fluidSpec,
    workshopName,
    totalCostTry: rawCost,
    recommendedNextKm: rawNextKm,
    notes,
  };
}

const SYSTEM_INSTRUCTION = [
  'Sen yalnızca Türkçe araç bakım notlarını yapılandırılmış JSON verisine dönüştüren katı bir veri ayrıştırıcısın.',
  'KESİNLİKLE mekanik teşhis koyma, güvenlik tavsiyesi verme veya notta olmayan parça/fiyat/kilometre uydurma.',
  'Eğer notta "10 bin km sonra gel" gibi göreceli bir ifade varsa ve işlem kilometresi belliyse recommendedNextKm = odometerKm + 10000 olarak hesapla; emin değilsen null bırak.',
  'Plaka, şasi veya TC kimlik numarası geçiyorsa notes alanına kopyalama, tamamen temizle (Sıfır KVKK).',
  'category alanı yalnızca şu 5 değerden biri olmalıdır: "Periyodik Bakım", "Fren & Yürüyen", "Lastik", "Akü & Elektrik", "Diğer".',
].join(' ');

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    odometerKm: {
      type: Type.INTEGER,
      nullable: true,
      description: 'İşlemin yapıldığı kilometre değeri (örn. 118400), yoksa null.',
    },
    date: {
      type: Type.STRING,
      nullable: true,
      description: 'YYYY-MM-DD formatında işlem tarihi, notta tarih yoksa null.',
    },
    category: {
      type: Type.STRING,
      enum: [...MAINTENANCE_CATEGORIES],
      description: 'En uygun bakım kategorisi.',
    },
    partsReplaced: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Değiştirilen parça ve filtrelerin kısa Türkçe listesi.',
    },
    fluidSpec: {
      type: Type.STRING,
      nullable: true,
      description: 'Motor yağı markası/viskozitesi veya hidrolik sıvı bilgisi (örn. Castrol Edge 5W-30), yoksa null.',
    },
    workshopName: {
      type: Type.STRING,
      nullable: true,
      description: 'Servis veya usta adı belirtildiyse, yoksa null.',
    },
    totalCostTry: {
      type: Type.NUMBER,
      nullable: true,
      description: 'Toplam tutar (TL cinsinden sayı), yoksa null.',
    },
    recommendedNextKm: {
      type: Type.INTEGER,
      nullable: true,
      description: 'Bir sonraki önerilen bakım kilometresi, yoksa null.',
    },
    notes: {
      type: Type.STRING,
      description: 'Plaka/kişisel bilgi içermeyen temiz kısa özet notu.',
    },
  },
  required: ['category', 'partsReplaced', 'notes'],
};

export class GeminiMechanicNoteParser implements IMechanicNoteParser {
  readonly modelName: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private client: GoogleGenAI | null = null;

  constructor(options: { apiKey: string; modelName: string; timeoutMs?: number }) {
    this.apiKey = options.apiKey;
    this.modelName = resolveSafeGeminiModel(options.modelName);
    this.timeoutMs = options.timeoutMs ?? 25_000;
  }

  private getClient(): GoogleGenAI {
    if (!isConfiguredSecret(this.apiKey)) {
      throw new ParserServiceError(
        'API_KEY_MISSING',
        503,
        'GEMINI_API_KEY sunucuda tanımlı değil. Lütfen .env dosyanızdaki GEMINI_API_KEY değerini kontrol edin veya manuel giriş modunu kullanın.',
      );
    }
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey: this.apiKey });
    }
    return this.client;
  }

  async parse(input: ParseMechanicNoteInput): Promise<ParseMechanicNoteOutput> {
    const trimmed = input.text.trim();
    if (trimmed.length < MIN_INPUT_TEXT_LENGTH) {
      throw new ParserServiceError(
        'INVALID_INPUT',
        400,
        'Lütfen ayrıştırmak için en az birkaç kelimelik bakım notu yazın.',
      );
    }
    if (trimmed.length > MAX_INPUT_TEXT_LENGTH) {
      throw new ParserServiceError(
        'INVALID_INPUT',
        400,
        `Bakım notu en fazla ${MAX_INPUT_TEXT_LENGTH} karakter olabilir.`,
      );
    }

    const ai = this.getClient();
    const todayIso = new Date().toISOString().slice(0, 10);
    const odometerContext =
      input.currentOdometerKm !== null
        ? ` Aracın güncel kilometresi: ${input.currentOdometerKm} km.`
        : '';

    try {
      const response = await ai.models.generateContent({
        model: this.modelName,
        contents: `Bugünün tarihi: ${todayIso}.${odometerContext}\n\nUsta / Bakım Notu:\n"""${trimmed}"""`,
        config: {
          abortSignal: AbortSignal.timeout(this.timeoutMs),
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new ParserServiceError(
          'UPSTREAM_EMPTY',
          502,
          'Yapay zeka servisi boş yanıt döndürdü. Lütfen tekrar deneyin veya manuel giriş yapın.',
        );
      }

      const parsedJson = JSON.parse(rawText) as Record<string, unknown>;
      return {
        parsed: sanitizeParsedNote(parsedJson, trimmed),
        model: this.modelName,
      };
    } catch (err: unknown) {
      if (err instanceof ParserServiceError) {
        throw err;
      }

      const msg = err instanceof Error ? err.message : String(err);
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw new ParserServiceError(
          'UPSTREAM_TIMEOUT',
          504,
          'Yapay zeka yanıtı zaman aşımına uğradı. Lütfen tekrar deneyin veya manuel giriş kullanın.',
        );
      }
      if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
        throw new ParserServiceError(
          'API_KEY_INVALID',
          403,
          'Gemini API anahtarı geçersiz veya yetkisiz. Lütfen .env dosyanızdaki anahtarı kontrol edin.',
        );
      }
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        throw new ParserServiceError(
          'RATE_LIMITED',
          429,
          'Gemini API kullanım kotası aşıldı. Lütfen kısa bir süre sonra tekrar deneyin veya manuel giriş kullanın.',
        );
      }

      console.error('[MechanicNoteParser] Unexpected parsing failure');
      throw new ParserServiceError(
        'UNEXPECTED',
        500,
        'Bakım notu ayrıştırılırken beklenmeyen bir hata oluştu. Manuel form ile devam edebilirsiniz.',
      );
    }
  }
}
