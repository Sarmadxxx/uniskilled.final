// Real pinned Stripe SDK signature verification with synthetic payload/secret.
// No network request or actual Stripe credential.
import Stripe from 'npm:stripe@23.4.0';
import {createWebhookHandler} from '../../supabase/functions/_shared/ai-billing/webhook.ts';
const stripe=new Stripe('sandbox-fixture-not-a-key',{httpClient:Stripe.createFetchHttpClient()});
const secret='fixture-signing-secret-not-a-real-credential';
async function signed(raw:string,t:number){
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(t+'.'+raw)));
 return 't='+t+',v1='+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
Deno.test('actual SDK verifies exact raw payload, rejects modified data and expired signatures',async()=>{
 let count=0;
 const handler=createWebhookHandler({verify:(raw,sig)=>stripe.webhooks.constructEventAsync(raw,sig,secret,300,Stripe.createSubtleCryptoProvider()),process:async()=>{count++;}});
 const raw='{"id":"evt_fixture","type":"invoice.paid","livemode":false,"data":{"object":{"id":"in_fixture"}}}';
 const now=Math.floor(Date.now()/1000),sig=await signed(raw,now);
 const request=(body:string,signature:string)=>new Request('https://example.test',{method:'POST',headers:{'stripe-signature':signature},body});
 if((await handler(request(raw,sig))).status!==200)throw Error('valid signature rejected');
 if((await handler(request(raw+' ',sig))).status!==400)throw Error('modified body accepted');
 if((await handler(request(raw,await signed(raw,now-3600)))).status!==400)throw Error('stale signature accepted');
 const live=raw.replace('false','true');if((await handler(request(live,await signed(live,now)))).status!==403)throw Error('live event accepted');
 if(count!==1)throw Error('invalid events processed');
});
