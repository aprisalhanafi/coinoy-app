import {cleanProfileName} from './account-profile.js';

export const nicknameLimit=20;

// Name parts that are rarely what people are called: honorifics and the common religious first names in Indonesia.
const prefixes=new Set(['muhammad','muhamad','muhammed','mohammad','mohamad','mohammed','moh','muh','mhd','md','m','mochammad',
  'mochamad','ahmad','achmad','siti','sitti','nur','raden','rr','r','dr','ir','h','hj','haji','hajjah','drs','st','i','ni','ny','tn','bpk','ibu']);

const letters=value=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z]/g,'');
const title=value=>value.charAt(0).toUpperCase()+value.slice(1).toLowerCase();

function words(name) {
  return cleanProfileName(name).split(' ').map(word=>word.replace(/[.,]/g,'')).filter(Boolean);
}

// Quick suggestions without AI: the first given name after any prefix, its last two syllables, and a shortened form.
export function nicknameIdeas(name) {
  const parts=words(name);
  const given=parts.filter(word=>!prefixes.has(letters(word)));
  const main=given[0]??parts[0];
  if(!main)return [];
  const ideas=[title(main)];
  const syllables=letters(main).match(/[^aiueo]*[aiueo]+(?:[^aiueo](?![aiueo]))?/g)??[];
  if(syllables.length>=3)ideas.push(title(syllables.slice(-2).join('')),title(syllables.slice(0,2).join('')));
  const last=given.at(-1);
  if(last&&last!==main) {
    const tail=letters(last).match(/[^aiueo]*[aiueo]+(?:[^aiueo](?![aiueo]))?/g)??[];
    if(tail.length>=3)ideas.push(title(tail.slice(-2).join('')));
  }
  // A one-word name like "Muhammad" is still what that person is called.
  const kept=clean(ideas,name);
  return kept.length?kept:[title(main)];
}

// Keeps nicknames that are plausibly from the name: short, letters only, and every letter found in order in the name.
export function clean(ideas,name) {
  const source=letters(name);
  const seen=new Set();
  return ideas.flatMap(idea=>{
    if(typeof idea!=='string')return [];
    const value=cleanProfileName(idea);
    const plain=letters(value);
    if(!value||value.length>nicknameLimit||plain.length<2||!/^[\p{L}' -]+$/u.test(value)||seen.has(plain)||prefixes.has(plain))return [];
    let at=0;
    for(const letter of plain) {
      at=source.indexOf(letter,at);
      if(at<0)return [];
      at++;
    }
    seen.add(plain);
    return [title(value)];
  }).slice(0,4);
}

export const nicknameSchema={type:'object',properties:{nicknames:{type:'array',items:{type:'string'},maxItems:4}},required:['nicknames']};

export function nicknameInstructions() {
  return 'You suggest what an Indonesian person is most likely called day to day, based on their full name. '+
    'Indonesians often skip prefixes like Muhammad, Siti or Raden and use a short form of a given name or family name '+
    '(for example "Aprisal Hanafi" may be called "Afi", "Risal" or "Aprisal"). Return 2 to 4 nicknames, most likely first. '+
    'Each nickname must be built only from letters of the name, in order. Reply in JSON.';
}
