import {cashDate, dayAfter} from '../cash-calendar.js';

export const currencies = {IDR:1, USD:100, SGD:100, EUR:100};

export function requireValue(condition, message = 'Periksa kembali data yang diisi.') {
  if (!condition) throw new RangeError(message);
}

export function text(value, max = 80, optional = false) {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  requireValue((optional || cleaned.length > 0) && cleaned.length <= max, 'Isi teks sesuai batas karakter.');
  return cleaned;
}

export function number(value, min = 0, max = 1e12) {
  requireValue(typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max, 'Periksa nominal dan batas yang berlaku.');
  return value;
}

export function integer(value, min = 0, max = 1e12) {
  requireValue(Number.isSafeInteger(value), 'Isi dengan angka bulat.');
  return number(value, min, max);
}

export function choice(value, options) {
  requireValue(options.includes(value), 'Pilihan ini sudah tidak tersedia.');
  return value;
}

export function rowById(rows, id) {
  const item = rows.find(row => row.id === id);
  requireValue(item, 'Catatan sudah berubah atau tidak tersedia.');
  return item;
}

export function upsert(rows, item, maximum) {
  requireValue(item.id || rows.length < maximum, 'Batas catatan dalam Ruang Uji sudah tercapai.');
  if (!item.id) return [...rows,{...item,id:crypto.randomUUID()}];
  rowById(rows,item.id);
  return rows.map(row => row.id === item.id ? item : row);
}

export function dated(value, earliest, latest) {
  const date = cashDate(value);
  requireValue((!earliest || date >= earliest) && (!latest || date <= latest), 'Tanggal di luar periode yang berlaku.');
  return date;
}

export function monthAfter(date, months) {
  const [year, month, day] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year,month-1+months+1,0)).getUTCDate();
  return new Date(Date.UTC(year,month-1+months,Math.min(day,last))).toISOString().slice(0,10);
}

export function workMonth(today, startDay = 1) {
  const start = today.slice(0,8)+String(startDay).padStart(2,'0');
  const from = today < start ? monthAfter(start,-1) : start;
  return {from, to:dayAfter(monthAfter(from,1),-1)};
}

export function csvText(rows) {
  const escaped = rows.map(row=>row.map(cell=>{
    // Spreadsheet apps interpret content beginning with formula characters.
    let value = String(cell ?? '');
    if (typeof cell === 'string' && /^[\s]*[=+@\-]/.test(value)) value = "'" + value;
    return '"' + value.replaceAll('"','""') + '"';
  }).join(','));
  return '\uFEFF' + escaped.join('\r\n') + '\r\n';
}
