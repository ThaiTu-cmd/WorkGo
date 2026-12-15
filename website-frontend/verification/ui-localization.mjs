import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {clientMessage} from '../src/marketplace/i18n/clientMessages.js';
import {paymentErrorMessage} from '../src/marketplace/api/paymentApi.js';
import {EVIDENCE_PHASES} from '../src/marketplace/api/evidenceApi.js';
import {WEEK_DAYS} from '../src/marketplace/api/availabilityApi.js';
import {PUBLIC_INFO_PAGE_KEYS} from '../src/components/pages/public/publicInfoContent.js';
import {validateTitle,validatePackagePrices} from '../src/marketplace/pages/ServiceForm/formValidation.js';

const VIETNAMESE_COPY_RE=/[À-ÖØ-öø-ÿĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;
function findHardcodedCopy(file,source){
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const errors=[];
 function visit(node){
  let value;
  if(ts.isStringLiteralLike(node)||ts.isJsxText(node)||ts.isTemplateHead(node)||ts.isTemplateMiddle(node)||ts.isTemplateTail(node))value=node.text;
  if(value&&VIETNAMESE_COPY_RE.test(value)&&!(/^(Tiếng Việt|Tiếng Việt \(VI\))$/.test(value)&&/LanguageSwitcher|SettingsScreen/.test(file))){
   errors.push(`${file}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line+1}: ${value.trim()}`);
  }
  ts.forEachChild(node,visit);
 }
 visit(ast);
 return errors;
}
const dictionaries=Object.fromEntries(['vi','en'].map(lang=>[lang,JSON.parse(readFileSync(new URL(`../src/dictionaries/${lang}.json`,import.meta.url)))]));
test('UI guard catches JSX, template and literal copy without flagging comments or language names',()=>{
 assert.equal(findHardcodedCopy('Screen.tsx','// Chờ duyệt\nconst view = <Text>{t("waiting")}</Text>;').length,0);
 assert.equal(findHardcodedCopy('Screen.tsx','const view = <Text>Chờ duyệt</Text>; const message = `Đã sửa ${id}`;').length,2);
 assert.equal(findHardcodedCopy('LanguageSwitcher.tsx','const language="Tiếng Việt";').length,0);
});
test('every public information page has structured content in both locales',()=>{
 for(const dict of Object.values(dictionaries))for(const page of PUBLIC_INFO_PAGE_KEYS){assert.ok(dict.publicInfo[page]?.title,page);assert.ok(Object.values(dict.publicInfo[page]).some(value=>Array.isArray(value)&&value.length),page);}
 const vi=JSON.stringify(dictionaries.vi.publicInfo),en=JSON.stringify(dictionaries.en.publicInfo);
 assert.match(vi,/72 giờ/);assert.match(vi,/24 giờ/);assert.match(en,/72 hours/);assert.match(en,/24 hours/);
 assert.doesNotMatch(vi,/3[–-]7 ngày|10[–-]15%/);assert.doesNotMatch(en,/3[–-]7 days|10[–-]15%/);
});
test('service validation returns localized errors with matching price boundaries',()=>{
 for(const lang of ['vi','en']){const tr=(key,args={})=>dictionaries[lang].serviceValidation[key].replace(/\{(\w+)\}/g,(_,k)=>String(args[k]));assert.equal(validateTitle('short',tr),tr('titleMin',{min:15,max:100}));assert.equal(validatePackagePrices({basic:{price:50000},standard:{price:50001},premium:{price:50002}},tr),null);assert.equal(validatePackagePrices({basic:{price:50000},standard:{price:50000},premium:{price:50002}},tr),tr('priceOrder'));}
});

test('API messages read the current language and enum labels use React locale dictionaries',()=>{
 const previous=globalThis.location;
 try {globalThis.location={pathname:'/en'};assert.equal(paymentErrorMessage({code:3704}),'Payout not found.');globalThis.location={pathname:'/vi'};assert.equal(paymentErrorMessage({code:3704}),'Không tìm thấy lệnh rút tiền.');assert.equal(clientMessage('c039d667495','en'),'Provider');}
 finally {if(previous===undefined)delete globalThis.location;else globalThis.location=previous;}
 for(const dict of Object.values(dictionaries))for(const row of [...EVIDENCE_PHASES,...WEEK_DAYS]){assert.ok(dict.ui[row.label],row.label);assert.ok(dict.ui[row.short],row.short);}
});
