// Spots money leaving one of the person's accounts for another of their own accounts (a bank, e-wallet or card
// they also track in Coinoy), so review can suggest "Pindah ke …" instead of an expense.
const brands = ['jago','gopay','ovo','dana','shopeepay','linkaja','flazz','bca','mandiri','bni','bri','cimb','permata',
  'seabank','blu','jenius','btpn','superbank','neobank','allo','danamon','ocbc','maybank','bsi','btn','krom','line bank','hibank'];
const moveMethods = new Set(['Transfer','BI-FAST','m-Transfer','VA']);
const words = value => ` ${(value??'').toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}]+/gu,' ')} `;

export function ownDestination(accounts,item) {
  if(item?.kind!=='expense'||!(moveMethods.has(item.method)||item.category==='topup'))return '';
  // A person-to-person transfer whose payee is not the account holder goes to someone else, whatever bank they use.
  if(item.toSelf===false&&item.category!=='topup'&&item.method!=='VA')return '';
  const text=words(`${item.counterpart??''} ${item.party??''} ${item.description??''}`);
  const source=accounts.find(row=>row.id===item.account);
  const candidates=accounts.filter(row=>{
    if(row.id===item.account||row.currency!=='IDR'||(row.openingDate&&row.openingDate>item.date))return false;
    const name=words(row.name);
    // The source bank's own name ("BCA Virtual Account") never points at another account.
    return brands.some(brand=>name.includes(` ${brand} `)&&text.includes(` ${brand} `)&&!words(source?.name).includes(` ${brand} `));
  });
  return candidates.length===1?candidates[0].id:'';
}

// Whether a move that matched no single own account could still be one: the text names another of the person's
// accounts (by a distinctive word of its name, or a bank brand they hold elsewhere). Automatic recording holds only
// these for a look and books the rest as money sent to someone else.
export function mightBeOwnMove(accounts,item) {
  if(item?.toSelf===false)return false;
  const text=words(`${item?.counterpart??''} ${item?.party??''} ${item?.description??''}`);
  const source=accounts.find(row=>row.id===item?.account);
  return accounts.some(row=>{
    if(row.id===item?.account)return false;
    const name=words(row.name);
    if(brands.some(brand=>name.includes(` ${brand} `)&&text.includes(` ${brand} `)&&!words(source?.name).includes(` ${brand} `)))return true;
    return name.trim().split(' ').some(part=>part.length>=4&&text.includes(` ${part} `));
  });
}

// An incoming notice on `account` that is the receiving side of a transfer already recorded from another account.
export function recordedTransfer(transactions,item,days=3) {
  if(item?.kind!=='income')return null;
  const at=Date.parse(item.date+'T00:00:00Z');
  return transactions.find(row=>row.kind==='transfer'&&row.destination===item.account&&row.received*100===item.amountMinor&&
    Math.abs(Date.parse(row.date+'T00:00:00Z')-at)<=days*86_400_000)??null;
}
