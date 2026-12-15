import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(path.join(root,'website-frontend/package.json'));
const ts=require('typescript');
const vietnamese=/[À-ÖØ-öø-ÿĂăĐđĨĩŨũƠơƯưẠ-ỹ]/;
export function findHardcodedCopy(file,source){
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),errors=[];
 function visit(node){
  let value;
  if(ts.isStringLiteralLike(node)||ts.isJsxText(node)||ts.isTemplateHead(node)||ts.isTemplateMiddle(node)||ts.isTemplateTail(node))value=node.text;
  if(value&&vietnamese.test(value)&&!(/^(Tiếng Việt|Tiếng Việt \(VI\))$/.test(value)&&/LanguageSwitcher|SettingsScreen/.test(file)))errors.push(`${file}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line+1}: ${value.trim()}`);
  ts.forEachChild(node,visit);
 }
 visit(ast);return errors;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const errors=[];
 function walk(dir){for(const entry of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory()){if(entry.name!=='__tests__')walk(file);}else if(/\.[jt]sx?$/.test(file)&&!/\.test\./.test(file))errors.push(...findHardcodedCopy(file,fs.readFileSync(path.join(root,file),'utf8')));}}
 for(const dir of ['website-frontend/src/app','website-frontend/src/components','website-frontend/src/marketplace/pages','website-frontend/src/marketplace/components','android-frontend/src/features','android-frontend/src/app','website-frontend/src/marketplace/api','website-frontend/src/marketplace/hooks','website-frontend/src/marketplace/utils','android-frontend/src/api','android-frontend/src/auth'])walk(dir);
 if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log('0 hardcoded Vietnamese UI strings (language names allowed)');
}
