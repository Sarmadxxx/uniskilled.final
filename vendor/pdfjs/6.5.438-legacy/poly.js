/* Features that older browsers lack and that the official compatibility build of pdf.js 6.5.438 expects. */
(()=>{const def=(o,k,v)=>{if(o&&!(k in o))Object.defineProperty(o,k,{value:v,writable:true,configurable:true})};
def(Promise,'withResolvers',function(){let resolve,reject;const promise=new this((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}});
def(Array.prototype,'findLast',function(f,t){for(let i=this.length-1;i>=0;i--)if(f.call(t,this[i],i,this))return this[i]});
def(Array.prototype,'findLastIndex',function(f,t){for(let i=this.length-1;i>=0;i--)if(f.call(t,this[i],i,this))return i;return -1});
if(typeof AbortSignal!=='undefined')def(AbortSignal,'any',function(list){const c=new AbortController();for(const s of list){if(s.aborted){c.abort(s.reason);break}s.addEventListener('abort',()=>c.abort(s.reason),{once:true,signal:c.signal})}return c.signal});
if(typeof ReadableStream!=='undefined')def(ReadableStream.prototype,Symbol.asyncIterator,async function*(){const r=this.getReader();let end=false;try{for(;;){const{done,value}=await r.read();if(done){end=true;return}yield value}}finally{if(!end)await r.cancel().catch(()=>{});r.releaseLock()}});
if(typeof ArrayBuffer!=='undefined'){const copy=function(n){const len=n===undefined?this.byteLength:+n,out=new ArrayBuffer(len);new Uint8Array(out).set(new Uint8Array(this,0,Math.min(len,this.byteLength)));return out};def(ArrayBuffer.prototype,'transfer',copy);def(ArrayBuffer.prototype,'transferToFixedLength',copy)}
})();
