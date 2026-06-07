import Papa from 'papaparse';
import * as XLSX from 'xlsx';

type CsvRecord = Record<string, string | number | null | undefined>;
type SheetSelector = {
  label: string;
  exactNames?: string[];
  includes?: string[];
};

const normalizeHeader = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '')
    .replace(/[()（）]/g, '')
    .toLowerCase();

export const normalizeRecord = (record: CsvRecord) => {
  const normalized: Record<string, string> = {};

  Object.entries(record).forEach(([key, value]) => {
    normalized[normalizeHeader(key)] = String(value ?? '').trim();
  });

  return normalized;
};

export const toNumber = (value: unknown): number => {
  const text = String(value ?? '')
    .trim()
    .replace(/,/g, '')
    .replace(/[^\d.+-]/g, '');
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

export const pickValue = (record: Record<string, string>, keys: string[]) => {
  for (const key of keys) {
    const normalizedKey = normalizeHeader(key);
    if (record[normalizedKey] !== undefined && record[normalizedKey] !== '') {
      return record[normalizedKey];
    }
  }

  const entries = Object.entries(record);
  for (const [recordKey, value] of entries) {
    if (keys.some((key) => recordKey.includes(normalizeHeader(key))) && value !== '') {
      return value;
    }
  }

  return '';
};

const isExcelFile = (file: File) => /\.(xlsx|xls)$/i.test(file.name);

const selectSheetName = (sheetNames: string[], selector?: SheetSelector) => {
  if (!selector) return sheetNames[0];

  const exactNames = selector.exactNames?.map(normalizeHeader) ?? [];
  const exactSelected = sheetNames.find((sheetName) => exactNames.includes(normalizeHeader(sheetName)));
  if (exactSelected) return exactSelected;

  const tokens = selector.includes?.map(normalizeHeader) ?? [];
  const selected = sheetNames.find((sheetName) => {
    const normalized = normalizeHeader(sheetName);
    return tokens.every((token) => normalized.includes(token));
  });

  if (!selected) {
    throw new Error(`未找到工作表“${selector.label}”。当前文件包含：${sheetNames.join('、')}`);
  }

  return selected;
};

const parseExcelFile = async (file: File, selector?: SheetSelector) => {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = selectSheetName(workbook.SheetNames, selector);
  const sheet = workbook.Sheets[sheetName];
  const records = XLSX.utils.sheet_to_json<CsvRecord>(sheet, {
    defval: '',
    raw: false,
  });

  return records.map(normalizeRecord).filter((row) => Object.values(row).some(Boolean));
};

const parseCsvFile = async (file: File) =>
  new Promise<Record<string, string>[]>((resolve, reject) => {
    Papa.parse<CsvRecord>(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
      transformHeader: (header) => header.trim(),
      complete: (result) => {
        if (result.errors.length > 0) {
          reject(new Error(result.errors.map((error) => error.message).join('; ')));
          return;
        }

        resolve(result.data.map(normalizeRecord).filter((row) => Object.values(row).some(Boolean)));
      },
      error: (error) => reject(error),
    });
  });

export const parseTableFile = async (file: File, selector?: SheetSelector) => {
  if (isExcelFile(file)) {
    return parseExcelFile(file, selector);
  }

  return parseCsvFile(file);
};
