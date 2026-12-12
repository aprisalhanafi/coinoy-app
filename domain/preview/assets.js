import {choice,dated,integer,number,requireValue,rowById,text,upsert} from './values.js';

function irr(flows) {
  if(flows.length<2 || flows[0].date===flows.at(-1).date || !flows.some(row=>row.value<0) || !flows.some(row=>row.value>0))return null;
  const start=Date.parse(flows[0].date);
  function present(rate) {
    return flows.reduce((sum,row)=>sum+row.value/(1+rate)**((Date.parse(row.date)-start)/31_557_600_000),0);
  }
  let left=-.999, right=10, low=present(left), high=present(right);
  if(!Number.isFinite(low)||!Number.isFinite(high)||low*high>0)return null;
  for(let i=0;i<60;i++) {
    const middle=(left+right)/2, value=present(middle);
    if(value===0) return middle;
    if(value*low<0){right=middle;high=value;}else{left=middle;low=value;}
  }
  return (left+right)/2;
}

export function holdingNumbers(holding,today) {
  const lots=[], flows=[];
  let realized=0,dividends=0,units=0;
  const trades=holding.trades.toSorted((a,b)=>a.date.localeCompare(b.date));
  for (const trade of trades) {
    if(trade.type==='dividend') {
      dividends+=trade.cash;
      flows.push({date:trade.date,value:trade.cash});
      continue;
    }
    if(trade.type==='buy') {
      const cost=trade.units*trade.price+trade.fee;
      lots.push({units:trade.units,costPerUnit:cost/trade.units,date:trade.date});
      units+=trade.units;
      flows.push({date:trade.date,value:-cost});
      continue;
    }
    let sold=trade.units, cost=0;
    units-=sold;
    if (units < -1e-7) throw new RangeError('Jumlah jual melebihi unit yang tersedia pada tanggal ini.');
    for (const lot of lots) {
      const take=Math.max(0,Math.min(sold,lot.units));
      cost+=take*lot.costPerUnit;
      lot.units-=take;
      sold-=take;
      if (sold<=1e-7) break;
    }
    const net=trade.units*trade.price-trade.fee;
    realized+=net-cost;
    flows.push({date:trade.date,value:net});
  }
  const basis=lots.reduce((sum,lot)=>sum+lot.units*lot.costPerUnit,0);
  const value = (holding.mark?.price ?? 0)*units;
  return {value:holding.mark?Math.round(value):null,units,basis:Math.round(basis),realized:Math.round(realized),
    dividends:Math.round(dividends),unrealized:holding.mark?Math.round(value-basis):null,
    rate:(!units||holding.mark?.date===today)?irr([...flows,{date:today,value}]):null,
    lots:lots.filter(lot=>lot.units>1e-7)};
}

export function applyAssets(state,command,today) {
  if(command.type==='holding') {
    state.holdings=upsert(state.holdings,{name:text(command.name),kind:choice(command.kind,['Saham','Reksa dana','Obligasi','Emas','Lainnya']),
      mark:null,trades:[]},60);
    return true;
  }
  if(command.type==='trade') {
    const holding=rowById(state.holdings,command.id);
    const type=choice(command.trade,['buy','sell','dividend']);
    const date=dated(command.date,null,today);
    const trade=type==='dividend'?{date,type,cash:integer(command.cash,1)}:
      {date,type,units:number(command.units,.000001,1e8),price:number(command.price,.000001,1e10),fee:integer(command.fee)};
    const draft={...holding,trades:upsert(holding.trades,trade,500)};
    holdingNumbers(draft,today);
    holding.trades=draft.trades;
    return true;
  }
  if(command.type==='price') {
    const holding=rowById(state.holdings,command.id);
    holding.mark={price:number(command.price,.000001,1e10),date:dated(command.date,null,today),source:text(command.source,100)};
    return true;
  }
  if(command.type==='asset') {
    const existing=command.id ? rowById(state.assets,command.id) : null;
    state.assets=upsert(state.assets,{id:existing?.id,label:text(command.label),
      kind:choice(command.kind,['Rumah','Kendaraan','Aset lain','Utang']),value:integer(command.value),date:dated(command.date,null,today)},100);
    return true;
  }
  return false;
}
