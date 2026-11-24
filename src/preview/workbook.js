import {strToU8,zipSync} from 'fflate';

const xmlns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const escape=value=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

function columns(index) {
  let letters='';
  for (let n=index+1;n>0;n=Math.floor((n-1)/26)) letters=String.fromCharCode(65+(n-1)%26)+letters;
  return letters;
}

function worksheet(rows) {
  const contents=rows.map((row,y)=>{
    const cells=row.map((value,x)=>{
      const ref=columns(x)+(y+1);
      return typeof value==='number'&&Number.isFinite(value)?`<c r="${ref}"><v>${value}</v></c>`
        :`<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
    }).join('');
    return `<row r="${y+1}">${cells}</row>`;
  }).join('');
  return xml+`<worksheet xmlns="${xmlns}"><sheetData>${contents}</sheetData></worksheet>`;
}

export function exportWorkbook(sheets) {
  const names=sheets.map(([name],i)=>`<sheet name="${escape(name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('');
  const overrides=sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
  const links=sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('');
  const files={
    '[Content_Types].xml':xml+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${overrides}</Types>`,
    '_rels/.rels':xml+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':xml+`<workbook xmlns="${xmlns}" xmlns:r="${rel}"><sheets>${names}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':xml+`<Relationships xmlns="${pkg}">${links}</Relationships>`,
  };
  for(const [i,[,rows]] of sheets.entries()) files['xl/worksheets/sheet'+(i+1)+'.xml']=worksheet(rows);
  return zipSync(Object.fromEntries(Object.entries(files).map(([path,value])=>[path,strToU8(value)])),{level:4});
}
