import {EXPENSES,GOALS,summarize} from './finance.js';
import {requireValue} from './preview/values.js';

export const sharingGroups=[
  {title:'Anggaran pribadi',fields:[
    {id:'income',label:'Pemasukan bersih'},
    {id:'budget',label:'Total pengeluaran di anggaran'},
    {id:'budgetItems',label:'Rincian pos pengeluaran'},
    {id:'actual',label:'Total pengeluaran tercatat'},
  ]},
  {title:'Tabungan pribadi',fields:[
    {id:'contribution',label:'Setoran rutin pilihan'},
    {id:'goalTargets',label:'Nama dan target tabungan'},
    {id:'goalBalances',label:'Saldo tabungan per tujuan'},
  ]},
];

export const sharingFields=sharingGroups.flatMap(group=>group.fields);
const keys=sharingFields.map(field=>field.id);

export function normalizeSharingFields(fields) {
  requireValue(Array.isArray(fields)&&fields.length<=keys.length&&fields.every(field=>keys.includes(field)),
    'Pilih data yang tersedia untuk dibagikan.');
  return keys.filter(field=>fields.includes(field));
}

export function sharedPlanFields(state,role,fields) {
  const plan=summarize(state,role);
  const member=state.members[role];
  const active=GOALS.filter(key=>plan.targets[key]>0||Number.isFinite(plan.start[key])&&plan.start[key]>0);
  const recorded=key=>key==='emergency'?plan.emergencyBalance:plan.rolling?.[key]??member.opening[key];
  const values={
    income:()=>plan.income,
    budget:()=>plan.budgetReady?plan.committed:null,
    budgetItems:()=>[
      ...EXPENSES.filter(([id])=>member.budget[id]>0).map(([id,label])=>({label:member.expenseNames[id]||label,amount:member.budget[id]})),
      ...member.extraExpenses.map(item=>({label:item.label??item.name,amount:item.amount})),
      ...(plan.sibling>0?[{label:plan.supportName,amount:plan.sibling}]:[]),
    ],
    actual:()=>plan.activity?{month:plan.activity.month,amount:plan.activity.spent}:null,
    contribution:()=>plan.plan.savingTarget,
    goalTargets:()=>active.filter(key=>plan.targets[key]>0).map(key=>({label:plan.goalNames[key],amount:plan.targets[key]})),
    goalBalances:()=>active.filter(key=>Number.isFinite(recorded(key))).map((key,index)=>({
      ...(fields.includes('goalTargets')?{label:plan.goalNames[key]}:{position:index+1}),amount:recorded(key),
    })),
  };
  return Object.fromEntries(fields.map(field=>[field,values[field]()]));
}
