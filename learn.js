// Feature hashing and the hidden representation match neural.py.
// Update only the personal output layer, and never rewrite a recorded source.
let net
export async function classify(text,labels,history){
 let [weights,ids]=await (net??=Promise.all([fetch('./classifier.bin').then(r=>r.arrayBuffer()).then(b=>new Float32Array(b)),fetch('./labels.json').then(r=>r.json())]))
 let w=weights.slice(),d=48,k=ids.length,bias=8192*d,out=bias+d,end=out+d*k
 function hidden(z){
  let features=new Map(),m=0
  function inc(x){let n=features.get(x)||0;m+=2*n+1;features.set(x,n+1)}
  for(let i=0;i<z.length;i++){let c=z.charCodeAt(i);inc(c%4096);if(i)inc(4096+(31*z.charCodeAt(i-1)+c)%4096)}
  let h=w.slice(bias,out)
  for(let [x,n] of features)for(let j=0;j<d;j++)h[j]+=w[x*d+j]*n/Math.sqrt(m)
  return [...h].map(x=>Math.max(0,x))
 }
 function predict(h){
  let score=Array.from(w.slice(end))
  for(let i=0;i<k;i++)for(let j=0;j<d;j++)score[i]+=h[j]*w[out+j*k+i]
  let high=Math.max(...score),probs=score.map(x=>Math.exp(x-high)),sum=probs.reduce((x,y)=>x+y,0)
  return probs.map(x=>x/sum)
 }
 for(let {h,label} of history){
  let idx=ids.indexOf(Number(label));if(idx<0)continue
  let p=predict(h),lr=2/(1+h.reduce((a,x)=>a+x*x,0))
  for(let i=0;i<k;i++){let delta=lr*((idx===i?1:0)-p[i]);w[end+i]+=delta;for(let j=0;j<d;j++)w[out+j*k+i]+=h[j]*delta}
 }
 let z=text.replace(/[^一-龥]/g,'').slice(0,5000)
 if(z.length<4)return null
 let h=hidden(z),pr=predict(h)
 return {h,options:ids.map((n,i)=>[n,pr[i]]).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>[x[0],labels[x[0]]])}
}
