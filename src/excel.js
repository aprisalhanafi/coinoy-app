import { unzipSync, strFromU8 } from 'fflate';
import { stateFromWorkbook } from '../domain/workbook.js';

function documents(bytes, names) {
  const accepted = new Set(names);
  const parts = unzipSync(bytes,{filter(file) {
    if (!accepted.has(file.name)) return false;
    if (file.originalSize > 2_500_000) throw new Error('Bagian workbook terlalu besar untuk diimpor.');
    return true;
  }});
  return Object.fromEntries(Object.entries(parts).map(([path, value]) => {
    const xml = new DOMParser().parseFromString(strFromU8(value),'application/xml');
    if (xml.getElementsByTagName('parsererror').length) throw new Error('Ada bagian workbook yang tidak bisa dibaca.');
    return [path,xml];
  }));
}

const tags = (xml,name) => xml ? [...xml.getElementsByTagNameNS('*',name)] : [];
const relationshipNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function cells(sheet, strings) {
  return Object.fromEntries(tags(sheet,'c').flatMap(cell => {
    const ref = cell.getAttribute('r');
    const value = tags(cell,'v')[0]?.textContent;
    const type = cell.getAttribute('t');
    if (!ref || tags(cell,'f').length) return [];
    if (type === 's') return [[ref, strings[Number(value)]]];
    if (type === 'inlineStr') return [[ref,tags(cell,'t').map(t=>t.textContent).join('')]];
    if (type === 'str') return [[ref,value]];
    return value && Number.isFinite(Number(value)) ? [[ref,Number(value)]] : [];
  }));
}

export async function importExcel(file) {
  if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > 3_000_000 || !file.size) {
    throw new Error('Pilih file Excel .xlsx dari workbook keuangan, maksimal 3 MB.');
  }
  const archive = new Uint8Array(await file.arrayBuffer());
  const manifests = documents(archive,['xl/workbook.xml','xl/_rels/workbook.xml.rels']);
  const relationships = tags(manifests['xl/_rels/workbook.xml.rels'],'Relationship');
  const sheetRefs = {};
  for (const sheet of tags(manifests['xl/workbook.xml'],'sheet')) {
    const name = sheet.getAttribute('name');
    if (!['Input','Realisasi','Posisi'].includes(name)) continue;
    const id = sheet.getAttributeNS(relationshipNamespace,'id');
    const path = relationships.find(rel => rel.getAttribute('Id') === id)?.getAttribute('Target');
    const member = path?.startsWith('/') ? path.slice(1) : 'xl/'+path;
    if (/^xl\/worksheets\/sheet\d+\.xml$/.test(member)) sheetRefs[name] = member;
  }
  if (!sheetRefs.Input) throw new Error('Workbook perlu punya satu tab bernama Input.');
  const data = documents(archive,[...Object.values(sheetRefs),'xl/sharedStrings.xml']);
  const strings = tags(data['xl/sharedStrings.xml'],'si').map(item=>tags(item,'t').map(n=>n.textContent).join(''));
  return stateFromWorkbook({ input:cells(data[sheetRefs.Input],strings), actual:cells(data[sheetRefs.Realisasi],strings),
    position:cells(data[sheetRefs.Posisi],strings) });
}
