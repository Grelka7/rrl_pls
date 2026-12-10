// The two bundled Office templates are small, single-disk ZIP32 archives.
// Copy existing compressed entries verbatim and recompress only the edited XML.
const { inflateRawSync, deflateRawSync } = require('zlib');

const crcTable = Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) {
    value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return value >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

class OfficeArchive {
  constructor(bytes) {
    this.entries = new Map();
    const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (end < 0) throw new Error('Повреждён архив шаблона');
    let position = bytes.readUInt32LE(end + 16);
    for (let i = 0; i < bytes.readUInt16LE(end + 10); i++) {
      const header = Buffer.from(bytes.subarray(position, position + 46));
      if (header.readUInt32LE() !== 0x02014b50) throw new Error('Ошибка каталога шаблона');
      const nameSize = header.readUInt16LE(28);
      const name = bytes.subarray(position + 46, position + 46 + nameSize);
      const offset = header.readUInt32LE(42);
      const start = offset + 30 + bytes.readUInt16LE(offset + 26) + bytes.readUInt16LE(offset + 28);
      const data = bytes.subarray(start, start + header.readUInt32LE(20));
      this.entries.set(name.toString(), { header, name, data });
      position += 46 + nameSize + header.readUInt16LE(30) + header.readUInt16LE(32);
    }
  }

  update(filename, edit) {
    const entry = this.entries.get(filename);
    if (!entry) throw new Error('В шаблоне отсутствует ' + filename);
    const method = entry.header.readUInt16LE(10);
    if (![0, 8].includes(method)) throw new Error('Неизвестный формат сжатия шаблона');
    const raw = method === 8 ? inflateRawSync(entry.data) : entry.data;
    const updated = Buffer.from(edit(raw.toString('utf8')), 'utf8');
    entry.data = deflateRawSync(updated);
    entry.header.writeUInt16LE(8, 10);
    entry.header.writeUInt32LE(crc32(updated), 16);
    entry.header.writeUInt32LE(entry.data.length, 20);
    entry.header.writeUInt32LE(updated.length, 24);
  }

  read(filename) {
    const entry = this.entries.get(filename);
    if (!entry) throw new Error('В архиве отсутствует ' + filename);
    const method = entry.header.readUInt16LE(10);
    if (method === 0) return entry.data.toString('utf8');
    if (method === 8) return inflateRawSync(entry.data).toString('utf8');
    throw new Error('Неизвестный формат сжатия ' + filename);
  }

  replace(filename, content) {
    this.update(filename, () => content);
  }

  pack() {
    const files = [];
    const directory = [];
    let offset = 0;
    for (const { header, name, data } of this.entries.values()) {
      header.writeUInt16LE(0x800, 8);
      header.fill(0, 30, 36);
      header.writeUInt32LE(offset, 42);
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50);
      header.copy(local, 4, 6, 30);
      files.push(local, name, data);
      directory.push(header, name);
      offset += local.length + name.length + data.length;
    }
    const central = Buffer.concat(directory);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50);
    end.writeUInt16LE(this.entries.size, 8);
    end.writeUInt16LE(this.entries.size, 10);
    end.writeUInt32LE(central.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...files, central, end]);
  }
}

module.exports = OfficeArchive;

