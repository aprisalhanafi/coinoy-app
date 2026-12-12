import {strToU8,strFromU8,unzipSync,zipSync} from 'fflate';

const xmlns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const types='http://schemas.openxmlformats.org/package/2006/content-types';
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

export function addWorkbookReport(archive,sheets) {
  let expanded=0;
  const seen=new Set();
  const files=unzipSync(archive,{filter(file){
    expanded+=file.originalSize;
    if(seen.has(file.name)||file.name.includes('\\')||file.name.split('/').some(part=>part==='..'||part==='__proto__')||
      file.originalSize>12_000_000||expanded>24_000_000||seen.size>=400)
      throw new Error('Workbook terlalu besar atau memiliki bagian duplikat.');
    seen.add(file.name);
    return true;
  }});
  const manifest='xl/workbook.xml', relations='xl/_rels/workbook.xml.rels', contentTypes='[Content_Types].xml';
  function parse(part,namespace,root) {
    const content=files[part]&&strFromU8(files[part]);
    if(!content||/<!DOCTYPE/i.test(content))throw new Error('Buka workbook Excel .xlsx yang valid.');
    const doc=new DOMParser().parseFromString(content,'application/xml');
    if(doc.documentElement.localName!==root||doc.documentElement.namespaceURI!==namespace||
      doc.getElementsByTagName('parsererror').length)throw new Error('Buka workbook Excel .xlsx yang valid.');
    return doc;
  }
  const workbook=parse(manifest,xmlns,'workbook');
  const links=parse(relations,pkg,'Relationships');
  const formats=parse(contentTypes,types,'Types');
  const container=workbook.getElementsByTagNameNS(xmlns,'sheets')[0];
  if(!container)throw new Error('Buka workbook Excel .xlsx yang valid.');
  const names=new Set();
  let sheetId=0;
  for(const sheet of container.getElementsByTagNameNS(xmlns,'sheet')) {
    names.add(sheet.getAttribute('name')?.toLowerCase());
    const existingId=Number(sheet.getAttribute('sheetId'));
    if(!Number.isInteger(existingId)||existingId<1||existingId>4_294_967_200)throw new Error('Buka workbook Excel .xlsx yang valid.');
    sheetId=Math.max(sheetId,existingId);
  }
  const relationshipIds=new Set([...links.getElementsByTagNameNS(pkg,'Relationship')].map(item=>item.getAttribute('Id')));
  const originalTargets=new Set([...links.getElementsByTagNameNS(pkg,'Relationship')].map(item=>item.getAttribute('Target')));
  const originalParts=new Set([...formats.getElementsByTagNameNS(types,'Override')].map(item=>item.getAttribute('PartName')));
  const added=[];
  for(const [name,rows] of sheets) {
    let display=name,suffix=2;
    while(names.has(display.toLowerCase()))display=name+' '+suffix++;
    names.add(display.toLowerCase());
    let id,path,rid;
    do {
      id=++sheetId;
      if(id>=4_294_967_295)throw new Error('Buka workbook Excel .xlsx yang valid.');
      path='xl/worksheets/coinoy'+id+'.xml';
      rid='rIdCoinoy'+id;
    } while(files[path]||originalTargets.has(path.slice(3))||originalParts.has('/'+path)||relationshipIds.has(rid));
    const sheet=workbook.createElementNS(xmlns,'sheet');
    sheet.setAttribute('name',display);
    sheet.setAttribute('sheetId',String(id));
    sheet.setAttributeNS(rel,'r:id',rid);
    container.appendChild(sheet);
    const link=links.createElementNS(pkg,'Relationship');
    link.setAttribute('Id',rid);
    link.setAttribute('Type',rel+'/worksheet');
    link.setAttribute('Target',path.slice(3));
    links.documentElement.appendChild(link);
    const format=formats.createElementNS(types,'Override');
    format.setAttribute('PartName','/'+path);
    format.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml');
    formats.documentElement.appendChild(format);
    files[path]=strToU8(worksheet(rows));
    added.push(display);
  }
  const serializer=new XMLSerializer();
  files[manifest]=strToU8(serializer.serializeToString(workbook));
  files[relations]=strToU8(serializer.serializeToString(links));
  files[contentTypes]=strToU8(serializer.serializeToString(formats));
  return {bytes:zipSync(files,{level:4}),added};
}
