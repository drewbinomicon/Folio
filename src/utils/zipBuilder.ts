export interface ZipInputFile {
  path: string;
  content: string | Uint8Array;
}

export interface ArchiveInspection {
  isZipArchive: boolean;
  detectedType: 'DOCX' | 'ODT' | 'EPUB' | 'Apple Pages' | 'ZIP';
  entryCount: number;
  totalUncompressedBytes: number;
  mediaCount: number;
  sampleEntries: string[];
  summary: string;
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KiB`;
  }
  return `${bytes} B`;
}

/**
 * Pure TypeScript uncompressed ZIP writer (Store method 0) so users can
 * download the complete C++17 Folio repository directly from the browser.
 */
export function buildZipArchive(files: ZipInputFile[]): Blob {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.path);
    const dataBytes =
      typeof file.content === 'string' ? encoder.encode(file.content) : file.content;
    const checksum = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression method: store
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const chunk of centralChunks) {
    centralSize += chunk.length;
  }

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const allParts: BlobPart[] = [
    ...localChunks.map((u) => new Uint8Array(u)),
    ...centralChunks.map((u) => new Uint8Array(u)),
    new Uint8Array(eocd),
  ];

  return new Blob(allParts, { type: 'application/zip' });
}

/**
 * Mirrors DocumentPipeline::inspectArchive() (libzip) directly in the browser
 * by parsing the ZIP End-of-Central-Directory & Central Directory records.
 */
export function inspectZipBuffer(buffer: ArrayBuffer): ArchiveInspection | null {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 22) return null;

  const view = new DataView(buffer);
  // Locate EOCD signature 0x06054b50 searching backward from end (max comment 64 KiB)
  const minOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const entryCount = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (cdOffset >= bytes.length) return null;

  const decoder = new TextDecoder('utf-8');
  let cursor = cdOffset;
  let totalUncompressedBytes = 0;
  let mediaCount = 0;
  let hasWordDoc = false;
  let hasOdtContent = false;
  let hasEpubContainer = false;
  let hasPagesIndex = false;
  const sampleEntries: string[] = [];

  for (let i = 0; i < entryCount && cursor + 46 <= bytes.length; i++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);

    const nameEnd = cursor + 46 + nameLen;
    if (nameEnd > bytes.length) break;

    const name = decoder.decode(bytes.subarray(cursor + 46, nameEnd));
    totalUncompressedBytes += uncompressedSize;

    if (sampleEntries.length < 10) {
      sampleEntries.push(name);
    }
    if (name === 'word/document.xml') hasWordDoc = true;
    else if (name === 'content.xml') hasOdtContent = true;
    else if (name === 'META-INF/container.xml') hasEpubContainer = true;
    else if (
      name === 'Index.zip' ||
      name === 'index.xml' ||
      name.startsWith('Index/') ||
      name.startsWith('Metadata/')
    ) {
      hasPagesIndex = true;
    }

    if (
      name.startsWith('word/media/') ||
      name.startsWith('Pictures/') ||
      name.startsWith('OEBPS/images/') ||
      name.startsWith('Data/')
    ) {
      mediaCount++;
    }

    cursor = nameEnd + extraLen + commentLen;
  }

  let detectedType: ArchiveInspection['detectedType'] = 'ZIP';
  if (hasWordDoc) detectedType = 'DOCX';
  else if (hasOdtContent) detectedType = 'ODT';
  else if (hasEpubContainer) detectedType = 'EPUB';
  else if (hasPagesIndex) detectedType = 'Apple Pages';

  const mediaNote = mediaCount > 0 ? `, ${mediaCount} media assets` : '';
  return {
    isZipArchive: true,
    detectedType,
    entryCount,
    totalUncompressedBytes,
    mediaCount,
    sampleEntries,
    summary: `${detectedType} archive (${entryCount} entries, ${formatByteSize(totalUncompressedBytes)}${mediaNote})`,
  };
}
