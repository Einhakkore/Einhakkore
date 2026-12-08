import { splitCatalogChoices } from "./catalog-schema.js";

export function parseCsv(text) {
  const input = text.replace(/^\uFEFF/, "");
  const records = [];
  let record = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"') {
        if (input[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        value += character;
      }
    } else if (character === '"' && value.length === 0) {
      quoted = true;
    } else if (character === ",") {
      record.push(value);
      value = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && input[index + 1] === "\n") index += 1;
      record.push(value);
      records.push(record);
      record = [];
      value = "";
    } else if (character === '"') {
      throw new Error("CSV 格式錯誤：欄位中的雙引號必須成對跳脫。");
    } else {
      value += character;
    }
  }

  if (quoted) throw new Error("CSV 格式錯誤：有未結束的雙引號。");
  if (record.length || value.length) {
    record.push(value);
    records.push(record);
  }
  return records;
}

export function serializeCsv(records) {
  return "\uFEFF" + records.map(record => record.map(csvCell).join(",")).join("\r\n");
}

export function parseCatalogCsv(text, columns, definition, existingById = new Map()) {
  const table = parseCsv(text);
  const leadingRows = table.findIndex(row => row.some(cell => cell.trim()));
  if (leadingRows > 0) table.splice(0, leadingRows);
  if (table.length < 2) throw new Error("CSV 必須包含標題列與至少一筆資料。");
  const headers = table[0].map(header => header.trim());
  const ignoredColumns = new Set(headers.flatMap((header, index) =>
    !header && table.every(row => !row[index]?.trim()) ? [index] : []
  ));
  const fieldByHeader = new Map(columns.flatMap(field => [
    [field.key, field],
    [field.label, field],
  ]));
  const headerFields = headers.map(header => fieldByHeader.get(header) || null);
  const metadataHeaders = new Set(["__id", "__published", "__publicFields"]);
  const knownHeaders = new Set([...fieldByHeader.keys(), ...metadataHeaders]);
  const activeHeaders = headers.filter((_, index) => !ignoredColumns.has(index));
  if (activeHeaders.some(header => !knownHeaders.has(header))) {
    throw new Error("CSV 含有不支援的欄位名稱，請使用匯出的 CSV 標題列。");
  }
  if (new Set(activeHeaders).size !== activeHeaders.length) {
    throw new Error("CSV 標題列有重複欄位。");
  }
  const mappedFields = headerFields.filter(Boolean);
  if (new Set(mappedFields.map(field => field.key)).size !== mappedFields.length) {
    throw new Error("CSV 內同一欄位不可同時使用欄位代碼與中文名稱。");
  }
  if (columns.some(field => !headerFields.includes(field))) {
    throw new Error("CSV 缺少必要欄位，請使用匯出的完整標題列。");
  }

  const indexOf = header => headers.indexOf(header);
  const idIndex = indexOf("__id");
  const publishedIndex = indexOf("__published");
  const publicFieldsIndex = indexOf("__publicFields");
  const allowedFields = new Set(columns.map(field => field.key));
  const seenIds = new Set();
  const imported = [];

  table.slice(1).forEach((cells, rowIndex) => {
    rowIndex += Math.max(0, leadingRows);
    if (cells.every(cell => cell.trim() === "")) return;
    if (cells.length !== headers.length) {
      throw new Error(`第 ${rowIndex + 2} 列欄位數與標題列不一致。`);
    }

    const id = idIndex < 0 ? "" : cells[idIndex].trim();
    const existing = existingById.get(id);
    const values = {};
    columns.forEach(field => {
      const index = headerFields.indexOf(field);
      const value = cells[index].trim();
      if (value.length > 999) {
        throw new Error(`第 ${rowIndex + 2} 列「${field.label}」超過 999 字。`);
      }
      if (field.type === "choice" && value) {
        const selections = field.multiple ? splitCatalogChoices(value) : [value];
        const previous = field.multiple ? splitCatalogChoices(existing?.[field.key] ?? "") : [existing?.[field.key]];
        const unknown = selections.find(option => !field.choices.includes(option) && !previous.includes(option));
        if (unknown) {
          throw new Error(`第 ${rowIndex + 2} 列「${field.label}」沒有選項「${unknown}」，請先在下拉選項管理新增。`);
        }
        values[field.key] = field.multiple ? selections.join("、") : value;
      } else {
        values[field.key] = value;
      }
    });

    const titleField = definition.titleField;
    if (!values[titleField]) {
      const titleLabel = columns.find(field => field.key === titleField).label;
      throw new Error(`第 ${rowIndex + 2} 列「${titleLabel}」不可空白。`);
    }

    if (id.includes("/") || id.length > 1500) {
      throw new Error(`第 ${rowIndex + 2} 列的 __id 格式不正確。`);
    }
    if (id && seenIds.has(id)) {
      throw new Error(`CSV 中有重複的 __id：${id}`);
    }
    if (id) seenIds.add(id);

    const published = publishedIndex >= 0
      ? parsePublishedValue(cells[publishedIndex], rowIndex)
      : false;
    let publicFields = [];
    if (publicFieldsIndex >= 0 && cells[publicFieldsIndex].trim()) {
      try {
        publicFields = JSON.parse(cells[publicFieldsIndex]);
      } catch {
        throw new Error(`第 ${rowIndex + 2} 列的 __publicFields 必須是 JSON 欄位清單。`);
      }
    }
    if (!Array.isArray(publicFields) ||
        publicFields.some(key => typeof key !== "string" || !allowedFields.has(key)) ||
        new Set(publicFields).size !== publicFields.length) {
      throw new Error(`第 ${rowIndex + 2} 列的 __publicFields 含有不支援或重複的欄位。`);
    }
    if (published &&
        (!publicFields.length || !publicFields.includes(titleField))) {
      throw new Error(`第 ${rowIndex + 2} 列已發布資料需至少公開一欄，並包含單位名稱。`);
    }
    imported.push({ id, values, published, publicFields });
  });

  return imported;
}

function parsePublishedValue(value, rowIndex) {
  const normalized = value.trim().toLowerCase();
  if (["true", "1", "yes", "是", "已發布"].includes(normalized)) return true;
  if (["", "false", "0", "no", "否", "未發布"].includes(normalized)) return false;
  throw new Error(`第 ${rowIndex + 2} 列的 __published 必須是 true 或 false。`);
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
