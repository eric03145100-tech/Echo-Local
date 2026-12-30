import test from 'node:test'
import assert from 'node:assert/strict'
import {listModels,askModel} from '../web/accounts.mjs'

const fakeKey='sample-for-unit-tests'
const cases = [
  {
    provider:'openai',host:'https://api.openai.com/v1/',header:'Authorization',param:'after',
    id:'gpt-4.1-mini',name:'gpt-4.1-mini',second:'o3-mini',path:'responses',
    page:{data:[{id:'gpt-4.1-mini'},{id:'gpt-image-1'},{id:'gpt-4o-mini-transcribe'},{id:'gpt-4.1',shutdown_date:'2022-04-28'},{id:'text-embedding-3-large'}],has_more:true,last_id:'cursor'},
    next:{data:[{id:'o3-mini'},{id:'gpt-4.1-mini'}],has_more:false},
    answer:{output:[{type:'reasoning',content:[{type:'output_text',text:'hide'}]},{type:'message',content:[{type:'output_text',text:' OK '}]}]},
    payload:b=>{assert.equal(b.store,false);assert.equal(b.input,'問題');return b.instructions}
  },
  {
    provider:'google',host:'https://generativelanguage.googleapis.com/v1beta/',header:'x-goog-api-key',param:'pageToken',
    id:'gemini-test',name:'Gemini 1',second:'gemini-test2',path:'models/gemini-test:generateContent',
    page:{models:[{name:'models/gemini-test',displayName:'Gemini 1',supportedGenerationMethods:['generateContent']},
      {name:'models/gemini-count',supportedGenerationMethods:['countTokens']},{name:'models/gemini-live-1',supportedGenerationMethods:['generateContent']},
      {name:'models/gemini-test/sub',supportedGenerationMethods:['generateContent']}],nextPageToken:'cursor'},
    next:{models:[{name:'models/gemini-test2',supportedGenerationMethods:['generateContent']}]},
    answer:{candidates:[{content:{parts:[{thought:true,text:'hide'},{text:' OK '}]}}]},
    payload:b=>{assert.equal(b.contents[0].parts[0].text,'問題');return b.systemInstruction.parts[0].text}
  },
  {
    provider:'anthropic',host:'https://api.anthropic.com/v1/',header:'x-api-key',param:'after_id',
    id:'claude-test',name:'Claude 1',second:'claude-test2',path:'messages',
    page:{data:[{id:'claude-test',display_name:'Claude 1'},{id:'claude-x?query=true'},{id:'claude-..'},{id:'bad-id'}],has_more:true,last_id:'cursor'},
    next:{data:[{id:'claude-test2'}],has_more:false},
    answer:{content:[{type:'thinking',text:'hide'},{type:'text',text:' OK '}]},
    payload:b=>{assert.equal(b.messages[0].content,'問題');return b.system}
  }
]
function secure(c,url,opt){
  assert.equal(opt.headers[c.header],(c.provider==='openai'?'Bearer ':'')+fakeKey)
  assert.ok(url.startsWith(c.host)); assert.ok(!url.includes(fakeKey))
  assert.equal(opt.redirect,'error');assert.equal(opt.cache,'no-store');assert.equal(opt.credentials,'omit')
  assert.equal(opt.referrerPolicy,'no-referrer')
  if(c.provider==='anthropic')assert.equal(opt.headers['anthropic-dangerous-direct-browser-access'],'true')
}
for(const c of cases){
  test(c.provider+' list only fetches eligible text models, follows pagination and deduplicates',async()=>{
    const calls=[]
    const rows=await listModels(c.provider,fakeKey,async(url,opt)=>{
      calls.push({url,opt})
      return Response.json(calls.length===1?c.page:c.next)
    })
    assert.deepEqual(rows,[{id:c.id,name:c.name},{id:c.second,name:c.second}])
    assert.equal(calls.length,2)
    for(const [i,{url,opt}] of calls.entries()){
      secure(c,url,opt);assert.equal(opt.method,'GET')
      assert.equal(new URL(url).searchParams.get(c.param),i?'cursor':null)
    }
  })
  test(c.provider+' single request, no reasoning leakage, separate grounded/general instructions',async()=>{
    for(const general of [false,true]){
      const calls=[]
      const result=await askModel(c.provider,fakeKey,c.id,'問題',general,async(url,opt)=>{
        calls.push({url,opt});return Response.json(c.answer)
      })
      assert.equal(result,'OK');assert.equal(calls.length,1)
      const [{url,opt}]=calls
      secure(c,url,opt);assert.equal(url,c.host+c.path);assert.equal(opt.method,'POST')
      assert.equal(opt.body.includes(fakeKey),false)
      const instructions=c.payload(JSON.parse(opt.body))
      assert.match(instructions,general?/一般問答/:/所附摘錄/)
    }
  })
}
test('unknown provider, wrong provider, malformed IDs and empty questions never reach network',async()=>{
  let count=0;const send=()=>{count++}
  for(const denied of ['constructor','__proto__','https://example.test']){
    await assert.rejects(listModels(denied,fakeKey,send))
    await assert.rejects(askModel(denied,fakeKey,'gpt-4','a',true,send))
  }
  await assert.rejects(listModels('openai','sk-ant-test-placeholder',send))
  await assert.rejects(listModels('google','bad\nkey-with-whitespace',send))
  for(const id of ['gemini-hidden/../x','gemini-x?x','gemini-foo#abc','claude-test','gemini-audio-test','gemini-test\n']){
    await assert.rejects(askModel('google',fakeKey,id,'a',true,send))
  }
  await assert.rejects(askModel('openai',fakeKey,'gpt-4','   ',true,send))
  assert.equal(count,0)
})
test('pagination loops are bounded and errors never echo remote details or credentials',async()=>{
  let n=0
  await assert.rejects(listModels('google',fakeKey,async()=>{n++;return Response.json(cases[1].page)}),/分頁/)
  assert.equal(n,2)
  for(const send of [
    async()=>{throw new Error(fakeKey)},
    async()=>Response.json({error:fakeKey},{status:401}),
    async()=>Response.json({error:fakeKey}),
    async()=>new Response(fakeKey),
    async()=>Response.json({output:[{type:'reasoning',text:fakeKey}]})
  ]){
    await assert.rejects(askModel('openai',fakeKey,'gpt-4','a',true,send),
      err=>/[一-龥]/.test(err.message)&&!err.message.includes(fakeKey))
  }
})
