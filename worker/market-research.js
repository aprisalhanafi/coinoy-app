const digimap='https://www.digimap.co.id';
const apple='https://support.apple.com/id-id/108044';
const bca='https://www.bca.co.id/id/individu/produk/kartu-kredit/cicilan-BCA';
const provider=digimap+'/pages/bnpl-promo';
const market='https://pro-api.coinmarketcap.com';
const symbols={btc:['BTC','bitcoin'],eth:['ETH','ethereum'],sol:['SOL','solana'],bnb:['BNB','bnb'],xrp:['XRP','xrp']};
const monthNames=['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember'];

function plain(html) {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ')
    .replace(/&(?:nbsp|#160);/gi,' ').replace(/&#xA0;/gi,' ').replace(/\s+/g,' ').trim();
}

const appleProduct=/\b(?:iphone\s+(?:\d{1,2}(?:e)?(?:\s+(?:pro\s+max|pro|max|plus|mini))?|air|se(?:\s+\d)?)(?:\s+\d{2,4}\s*(?:gb|tb))?|macbook(?:\s+(?:air|pro))?(?:\s+m\d)?|airpods(?:\s+(?:pro|max|\d))?|ipad(?:\s+(?:mini|air|pro))?)\b/i;
const intent=/\b(?:harga|murah|mahal|berapa|cicil\w*|price|cost|buy|beli|tenor|installment\w*|cc0|cco|promo|stock|stok)\b/i;
const installments=/\b(?:cicil\w*|tenor|installment\w*|kartu kredit|credit card|cc0|cco|paylater)\b|0\s*%/i;
const listingFollowUp=/^(?:(?:terus|kalau|kalo|and|what about)\s+)?(?:harga(?:nya)?|stok(?:nya)?|cicilan(?:nya)?|tenor(?:nya)?|the price|the installments?)\s+(?:berapa|how much|gimana|gmn|masih ada)\s*[?.!]*$/i;

export function researchIntent(input) {
  if(/\b(?:coinmarketcap|kripto|crypto|bitcoin|ethereum|btc|eth|solana)\b/i.test(input.text)&&/\b(?:coinmarketcap|harga|price|market cap|marketcap|quote)\b/i.test(input.text)) {
    const current=input.text.toLowerCase();
    const asset=Object.entries(symbols).find(([short,[_symbol,slug]])=>new RegExp('\\b(?:'+short+'|'+slug+')\\b').test(current))?.[1];
    return asset?{kind:'crypto',asset}:null;
  }
  let match=appleProduct.exec(input.text);
  if(!match&&listingFollowUp.test(input.text)) {
    const previous=input.history.findLast(turn=>turn.role==='user');
    match=previous?appleProduct.exec(previous.text):null;
  }
  const bank=/\bbca\b/i.test(input.text);
  const outlet=/\bdigimap\b/i.test(input.text);
  const searchesTerms=/\b(?:promo|program|syarat|penawaran|offer|terms|tenor|berapa bunga)\b/i.test(input.text);
  const finance=installments.test(input.text)&&Boolean(match||(bank||outlet)&&searchesTerms);
  if(match&&(intent.test(input.text)||input.topic==='purchase')||finance) {
    return {kind:'shopping',product:match?.[0].replace(/\s+/g,' ').slice(0,60)??null,finance,bank};
  }
  return null;
}

async function read(fetcher,url,format,headers={}) {
  try {
    const response=await fetcher(url,{headers,redirect:'error',signal:AbortSignal.timeout(5000)});
    if(!response.ok)return null;
    return format==='json'?await response.json():await response.text();
  } catch {return null;}
}

function titleMatch(query,title) {
  const normalize=value=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const key=normalize(query);
  const label=normalize(title);
  return (label===key||label.startsWith(key+' '))&&!(key.startsWith('iphone ')&&
    /^(?:pro|max|plus|mini)\b/.test(label.slice(key.length).trim()));
}

function catalogURL(product) {
  const url=new URL('/search/suggest.json',digimap);
  url.search=new URLSearchParams({q:product,'resources[type]':'product','resources[limit]':'5'}).toString();
  return url.href;
}

function catalogRows(payload,query) {
  const products=payload?.resources?.results?.products;
  if(!Array.isArray(products))return [];
  const results=[];
  for(const row of products) {
    if(typeof row?.title!=='string'||!titleMatch(query,row.title))continue;
    const price=Number(row.price_min??row.price);
    if(!Number.isSafeInteger(price)||price<=0||price>=250_000_000||typeof row.url!=='string')continue;
    let url;
    try {url=new URL(row.url,digimap);}catch {continue;}
    if(url.origin!==digimap||!url.pathname.startsWith('/products/'))continue;
    results.push({title:row.title.slice(0,100),amount:price,available:row.available===true,url:url.origin+url.pathname,source:'Digimap'});
  }
  return results.slice(0,3);
}

function expiryAfter(terms) {
  const match=/\b(?:hingga|sampai|s\/d|s\.d\.)\s+(\d{1,2})\s+([a-z]+)\s+(20\d{2})\b/i.exec(terms);
  if(!match)return null;
  const month=monthNames.indexOf(match[2].toLowerCase())+1;
  if(!month)return null;
  const date=`${match[3]}-${String(month).padStart(2,'0')}-${match[1].padStart(2,'0')}`;
  const parsed=new Date(date+'T00:00:00Z');
  return Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===date?date:null;
}

function financingSource(payload,bank,today) {
  if(!payload)return null;
  const words=plain(payload);
  if(bank) {
    const index=words.indexOf('Cicilan BCA Bunga Ringan');
    const offer=index>=0?words.slice(index,index+2500):'';
    const expiry=expiryAfter(offer);
    return expiry&&today<=expiry&&/Cicilan BCA 0\s*%\s*3 bulan/i.test(offer)
      ?{source:'BCA',title:'Cicilan BCA Bunga Ringan',url:bca,zeroMonths:[3],expiry,kind:'bank'}
      :{source:'BCA',title:'Syarat Cicilan BCA',url:bca,kind:'terms'};
  }
  const offer=/Bunga Cicilan\s*:\s*0\s*%[\s\S]{0,420}?Tenor\s*:\s*(\d{1,2})\s*Bulan/i.exec(words);
  const expiry=offer&&expiryAfter(words.slice(offer.index,offer.index+1800));
  return expiry&&today<=expiry
    ?{source:'Digimap',title:'Promo PayLater Digimap',url:provider,zeroMonths:[Number(offer[1])],expiry,kind:'paylater'}
    :{source:'Digimap',title:'Syarat Pembiayaan Digimap',url:provider,kind:'terms'};
}

export async function researchFinance(intent,{fetcher=fetch,coinMarketCapKey,today}={}) {
  if(!intent)return null;
  if(intent.kind==='crypto') {
    const [symbol,slug]=intent.asset;
    const source={title:'CoinMarketCap · '+symbol,url:'https://coinmarketcap.com/currencies/'+slug+'/',source:'CoinMarketCap'};
    const url=new URL((coinMarketCapKey?'':'/public-api')+'/v3/cryptocurrency/quotes/latest',market);
    url.search=new URLSearchParams({symbol,convert:'IDR'}).toString();
    const data=await read(fetcher,url.href,'json',coinMarketCapKey?{'X-CMC_PRO_API_KEY':coinMarketCapKey}:{});
    const records=Array.isArray(data?.data)?data.data:Object.values(data?.data??{});
    const record=records.find(row=>row?.slug===slug);
    const quote=record?.quotes?.[0]?.quote?.IDR;
    const crypto=Number.isFinite(quote?.price)&&quote.price>0?{symbol,amount:quote.price,asOf:quote.timestamp??record.quotes[0].timestamp}:null;
    return {kind:'crypto',status:crypto?'matched':'unavailable',source,checkedOn:today,crypto};
  }
  const legacy=/^iphone 7 plus$/i.test(intent.product??'');
  const [catalog,identity,terms]=await Promise.all([
    intent.product?read(fetcher,catalogURL(intent.product),'json'):null,
    legacy?read(fetcher,apple,'text'):null,
    intent.finance?read(fetcher,intent.bank?bca:provider,'text'):null,
  ]);
  const offers=catalog?catalogRows(catalog,intent.product):[];
  const appleIdentity=identity&&/iPhone\s*7\s*Plus[\s\S]{0,150}Tahun peluncuran:\s*2016/i.test(plain(identity))
    ?{label:'iPhone 7 Plus',year:2016,source:'Apple Support',url:apple}:null;
  return {kind:'shopping',checkedOn:today,product:intent.product,identity:appleIdentity,offers,
    catalogStatus:intent.product?(catalog?(offers.length?'matched':'no-exact-listing'):'unavailable'):null,
    financing:financingSource(terms,intent.bank,today)};
}
