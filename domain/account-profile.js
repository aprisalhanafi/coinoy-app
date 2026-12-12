import { choice, requireValue } from './preview/values.js';

export const avatarSize=256;
export const avatarLimit=64_000;
export const profileNameLimit=45;
export const profileNicknameLimit=20;
export const profileLanguages=['id','en'];
export const profileStartPages=['ringkasan','harian','rencana'];

export const profileMessages={
  invalid:'Periksa isian profil, lalu coba lagi.',
  invalidName:'Isi nama tampilan hingga 45 karakter.',
  invalidNickname:'Nama panggilan paling panjang 20 karakter.',
  invalidAvatar:'Foto tidak bisa disimpan. Pilih gambar JPG, PNG, atau WebP lagi.',
  conflict:'Profil berubah di perangkat lain. Muat profil terbaru sebelum menyimpan.',
  changedAccount:'Akun di browser ini berubah. Muat ulang halaman untuk melanjutkan.',
  capacity:'Foto terlalu besar untuk disimpan. Pilih foto lain.',
};

const photoPrefix='data:image/jpeg;base64,';
const jpegFrames=new Set([0xc0,0xc1,0xc2]);

export function newAccountProfile() {
  return {name:'',nickname:'',avatar:null,language:null,startPage:'ringkasan'};
}

export function cleanProfileName(value) {
  return typeof value==='string'?value.replace(/[\p{Cc}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,' ').replace(/\s+/g,' ').trim():'';
}

function isProfileAvatar(value) {
  if(typeof value!=='string'||value.length>avatarLimit||!value.startsWith(photoPrefix))return false;
  const encoded=value.slice(photoPrefix.length);
  if(!/^[a-z0-9+/]+={0,2}$/i.test(encoded)||encoded.length%4!==0)return false;
  let jpeg;
  try {jpeg=atob(encoded);} catch {return false;}
  if(!jpeg.startsWith('\xff\xd8')||!jpeg.endsWith('\xff\xd9'))return false;
  const byte=position=>jpeg.charCodeAt(position);
  const word=position=>byte(position)*256+byte(position+1);
  let squareFrame=false;
  for(let offset=2;offset+4<jpeg.length;) {
    if(byte(offset++)!==0xff)return false;
    while(byte(offset)===0xff)offset++;
    const marker=byte(offset++);
    const length=word(offset);
    if(!Number.isFinite(length)||length<2||offset+length>=jpeg.length-2)return false;
    if(marker===0xda)return squareFrame;
    // Browser export has no original EXIF, IPTC or comment fields.
    if(marker===0xe1||marker===0xed||marker===0xfe)return false;
    if(jpegFrames.has(marker)) {
      if(squareFrame||length<11||word(offset+3)!==avatarSize||word(offset+5)!==avatarSize)return false;
      squareFrame=true;
    }
    offset+=length;
  }
  return false;
}

export function changeAccountProfile(current,action) {
  requireValue(action&&typeof action==='object'&&!Array.isArray(action),profileMessages.invalid);
  if(action.type==='profile') {
    const hasName=Object.hasOwn(action,'name');
    const hasAvatar=Object.hasOwn(action,'avatar');
    const hasNickname=Object.hasOwn(action,'nickname');
    requireValue(hasName||hasAvatar||hasNickname,profileMessages.invalid);
    // Older profiles have no nickname; an empty one means the greeting uses the display name.
    const nickname=hasNickname?cleanProfileName(action.nickname):current.nickname??'';
    if(hasNickname)requireValue(nickname.length<=profileNicknameLimit,profileMessages.invalidNickname);
    const name=hasName?cleanProfileName(action.name):current.name;
    const avatar=hasAvatar?action.avatar:current.avatar;
    if(hasName)requireValue(name&&name.length<=profileNameLimit,profileMessages.invalidName);
    if(hasAvatar)requireValue(avatar===null||isProfileAvatar(avatar),profileMessages.invalidAvatar);
    return name===current.name&&avatar===current.avatar&&nickname===(current.nickname??'')?current:{...current,name,nickname,avatar};
  }
  requireValue(action.type==='preferences',profileMessages.invalid);
  const language=choice(action.language,profileLanguages);
  const startPage=choice(action.startPage,profileStartPages);
  return language===current.language&&startPage===current.startPage?current:{...current,language,startPage};
}
