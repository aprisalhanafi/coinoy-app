import assert from 'node:assert/strict';
import test from 'node:test';
import {editNumber} from '../src/number-input.js';

const rupiah={language:'id',integer:true,signedValue:false,unit:'Rp'};

test('Rupiah groups digits during typing in both languages',()=>{
  for(const [language,group] of [['id','.'],['en',',']]){
    let state={display:'',caret:0};
    const forms=['3','35','350','3'+group+'500','35'+group+'000','350'+group+'000','3'+group+'500'+group+'000'];
    for(const [index,data] of [...'3500000'].entries()){
      const text=state.display.slice(0,state.caret)+data+state.display.slice(state.caret);
      state=editNumber(text,state.caret+1,state.display,{...rupiah,language,inputType:'insertText',data});
      assert.equal(state.display,forms[index]);
      assert.equal(state.caret,state.display.length);
    }
    assert.equal(state.amount,3_500_000);
  }
});

test('middle edits and deletions at separators preserve the intended digit and caret',()=>{
  assert.deepEqual(editNumber('1.924.567',3,'1.234.567',{...rupiah,inputType:'insertText',data:'9'}),
    {display:'1.924.567',amount:1_924_567,caret:3});
  assert.deepEqual(editNumber('1234',1,'1.234',{...rupiah,inputType:'deleteContentBackward'}),
    {display:'234',amount:234,caret:0});
  assert.deepEqual(editNumber('1234',1,'1.234',{...rupiah,inputType:'deleteContentForward'}),
    {display:'134',amount:134,caret:1});
  assert.deepEqual(editNumber('1.34',2,'1.234',{...rupiah,inputType:'deleteContentForward'}),
    {display:'134',amount:134,caret:1});
  assert.deepEqual(editNumber('',0,'1.000',{...rupiah,inputType:'deleteContentBackward'}),
    {display:'',amount:null,caret:0});
});

test('pasted currency retains its amount across thousands and zero-cent formats',()=>{
  for(const text of ['Rp 350.000,00','IDR 350,000.00','350.000','350,000','350000']){
    const result=editNumber(text,text.length,'',{...rupiah,inputType:'insertFromPaste'});
    assert.deepEqual(result,{display:'350.000',amount:350_000,caret:7});
  }
  assert.equal(editNumber('Rp 500,99',9,'',{...rupiah,inputType:'insertFromPaste'}),null);
  assert.equal(editNumber('-350',4,'',{...rupiah,inputType:'insertText'}),null);
  assert.deepEqual(editNumber('−1.200',6,'',{...rupiah,signedValue:true,inputType:'insertFromPaste'}),
    {display:'-1.200',amount:-1_200,caret:6});
});

test('decimal inputs preserve the separator and trailing zeros while editing',()=>{
  const options={...rupiah,integer:false,unit:'%'};
  assert.deepEqual(editNumber('1.234.',6,'1.234',{...options,inputType:'insertText',data:'.'}),
    {display:'1.234,',amount:1234,caret:6});
  assert.deepEqual(editNumber('1.234,50',8,'1.234,5',{...options,inputType:'insertText',data:'0'}),
    {display:'1.234,50',amount:1234.5,caret:8});
  assert.deepEqual(editNumber('1,234.50 %',10,'',{...options,inputType:'insertFromPaste'}),
    {display:'1.234,50',amount:1234.5,caret:8});
  assert.deepEqual(editNumber('12,5',4,'',{...options,language:'en',inputType:'insertFromPaste'}),
    {display:'12.5',amount:12.5,caret:4});
});
