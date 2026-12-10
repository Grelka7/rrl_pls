// Each source workbook has one reference sheet with a separate calculation
// block per radio link. Keep original row addresses so its formulas still work.
module.exports = function scopeWorkbook(archive, index, sheetNames, [first, last]) {
  const ref = sheetNames.length + 1;
  const kept = n => Number(n) === index + 1 || Number(n) === ref;
  const removed = new Set(['xl/calcChain.xml']);
  for (let n = 1; n < ref; n++) {
    if (kept(n)) continue;
    removed.add(`xl/worksheets/sheet${n}.xml`);
    removed.add(`xl/worksheets/_rels/sheet${n}.xml.rels`);
    removed.add(`xl/drawings/drawing${n}.xml`);
    removed.add(`xl/drawings/_rels/drawing${n}.xml.rels`);
  }
  for (const part of removed) archive.entries.delete(part);
  archive.update('[Content_Types].xml', xml => xml.replace(/<Override\b[^>]+\/>/g, tag =>
    removed.has(/PartName="\/([^"]+)"/.exec(tag)?.[1]) ? '' : tag));
  archive.update('xl/_rels/workbook.xml.rels', xml => xml.replace(/<Relationship\b[^>]+\/>/g, tag =>
    removed.has('xl/' + /Target="([^"]+)"/.exec(tag)?.[1]) ? '' : tag));
  archive.update('xl/workbook.xml', xml => xml
    .replace(/<sheet\b[^>]+\/>/g, tag => {
      const n = Number(/sheetId="(\d+)"/.exec(tag)[1]);
      if (!kept(n)) return '';
      return n === ref ? tag : tag.replace(/name="[^"]+"/, 'name="Протокол"');
    })
    .replace(/<definedName\b[^>]*>[^<]*<\/definedName>/g, tag =>
      tag.includes(`localSheetId="${index}"`) ? tag.replace(/localSheetId="\d+"/,'localSheetId="0"').replace(/>[^!]+!/, '>Протокол!') : '')
    .replace(/activeTab="\d+"/g, 'activeTab="0"')
    .replace(/<calcPr\b[^>]*\/>/, '<calcPr calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1"/>'));
  archive.update(`xl/worksheets/sheet${ref}.xml`, xml => {
    const inRange = n => Number(n) >= first && Number(n) <= last;
    let keptRows = xml.replace(/<row\b[^>]*?\br="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g,
      (row,n) => inRange(n) ? row : '');
    keptRows = keptRows.replace(/<mergeCells\b[^>]*>([\s\S]*?)<\/mergeCells>/g, (_, contents) => {
      const merges = (contents.match(/<mergeCell\b[^>]+\/>/g) || []).filter(tag =>
        inRange(/ref="[A-Z]+(\d+)/.exec(tag)[1]));
      return merges.length ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : '';
    });
    const name = sheetNames[index];
    return keptRows.split(`'${name}'!`).join('Протокол!').split(`&apos;${name}&apos;!`).join('Протокол!');
  });
};
