// Server-Timing for API responses: total Worker time, time spent waiting on D1 (with the number of calls), and whether
// this isolate was cold. Only durations and counts leave the Worker; no query text, table or user data.
let warm=false;

const real=Symbol('statement');

// A thin wrapper around a prepared statement; the real one is untouched and is what `batch` receives.
function timeStatement(statement,timing) {
  const timed=async(name,args)=>{
    const begin=performance.now();
    try {return await statement[name](...args);}
    finally {timing.db+=performance.now()-begin;timing.calls++;}
  };
  return {[real]:statement,
    bind:(...args)=>timeStatement(statement.bind(...args),timing),
    first:(...args)=>timed('first',args),all:(...args)=>timed('all',args),
    run:(...args)=>timed('run',args),raw:(...args)=>timed('raw',args)};
}

export function timedEnv(env) {
  const timing={start:performance.now(),db:0,calls:0,cold:!warm};
  warm=true;
  if(!env.DB)return {env,timing};
  const db=env.DB;
  const DB=new Proxy(db,{get(target,name) {
    if(name==='prepare')return sql=>timeStatement(target.prepare(sql),timing);
    if(name==='batch')return async statements=>{
      const start=performance.now();
      try {return await target.batch(statements.map(row=>row?.[real]??row));}
      finally {timing.db+=performance.now()-start;timing.calls++;}
    };
    const value=target[name];
    return typeof value==='function'?value.bind(target):value;
  }});
  return {env:{...env,DB},timing};
}

export function serverTiming(timing) {
  const total=performance.now()-timing.start;
  const parts=[`app;dur=${total.toFixed(1)}`,`db;dur=${timing.db.toFixed(1)};desc="${timing.calls} calls"`];
  if(timing.cold)parts.push('cold');
  return parts.join(', ');
}
