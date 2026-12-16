const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const app = fs.readFileSync('app.js','utf8');
const context = vm.createContext({});
vm.runInContext([...app.match(/^function (?:addDays|atTime)\(.*$/gm),
  app.slice(app.indexOf('function occurrences('),app.indexOf('function describe(')),
  'Date.now = () => new Date(2027,0,31,12).getTime()'].join('\n'), context);
const later = new Date(2027,5,1).getTime();
assert.equal(context.nextOcc({once:later}),later);
assert.equal(context.nextOcc({once:1}),undefined);
assert.equal(context.nextOcc({repeat:'monthly',dom:31,time:'09:00'}),new Date(2027,2,31,9).getTime());
const handlers = {}, deleted = [];
vm.runInNewContext(fs.readFileSync('sw.js','utf8'), {
  self:{addEventListener:(name,fn)=>handlers[name]=fn,clients:{claim:async()=>{}}},
  caches:{keys:async()=>['dailyos-v20','other'],delete:async key=>deleted.push(key),
    open:async()=>({match:async key=>key==='index.html'?'page':undefined})},
  URL,location:{origin:'https://example.org'},fetch:async()=>{throw Error('offline')},Response
});
(async()=>{
  let result;
  handlers.activate({waitUntil:p=>result=p});
  await result;
  assert.deepEqual(deleted,['dailyos-v20']);
  function offline(mode){
    handlers.fetch({request:{mode,method:'GET',url:'https://example.org/a'},respondWith:p=>result=p});
    return result;
  }
  assert.equal(await offline('navigate'),'page');
  assert.equal((await offline('cors')).type,'error');
})().catch(err=>{console.error(err);process.exitCode=1});
