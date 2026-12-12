import {avatarLimit,avatarSize} from '../domain/account-profile.js';

export const avatarTypes=['image/jpeg','image/png','image/webp'];
export const avatarUploadLimit=10*1024*1024;

async function decodePhoto(file) {
  if(typeof createImageBitmap==='function')return createImageBitmap(file);
  const source=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file);
  });
  const image=new Image();
  image.src=source;
  await image.decode();
  return image;
}

export async function prepareAvatar(file) {
  const image=await decodePhoto(file);
  try {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=avatarSize;
    const context=canvas.getContext('2d',{alpha:false});
    const side=Math.min(image.width,image.height);
    context.fillStyle='#fff';
    context.fillRect(0,0,avatarSize,avatarSize);
    context.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,avatarSize,avatarSize);
    for(const quality of [.88,.74,.58]) {
      const photo=canvas.toDataURL('image/jpeg',quality);
      if(photo.startsWith('data:image/jpeg;base64,')&&photo.length<=avatarLimit)return photo;
    }
    return null;
  } finally {image.close?.();}
}
