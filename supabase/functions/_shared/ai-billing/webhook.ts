import { obj } from './core.ts';

export async function boundedText(req:Request,max:number){
  const reader=req.body?.getReader();if(!reader)throw Error('missing_body');
  const dec=new TextDecoder('utf-8',{fatal:true});let bytes=0,text='';
  while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>max){await reader.cancel();throw Error('body_limit');}text+=dec.decode(value,{stream:true});}
  return text+dec.decode();
}
export function createWebhookHandler(deps:{verify:(raw:string,signature:string)=>Promise<unknown>;process:(event:unknown)=>Promise<void>}){
 return async(req:Request):Promise<Response>=>{
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  const send=(data:Record<string,unknown>,status=200)=>Response.json(data,{status,headers});
  if(req.method!=='POST')return send({error:'method'},405);
  const sig=req.headers.get('stripe-signature');if(!sig)return send({error:'invalid_signature'},400);
  let event:unknown;
  try{
    const raw=await boundedText(req,512000);
    event=await deps.verify(raw,sig);
    if(obj(event).livemode!==false)return send({error:'not_sandbox'},403);
  }catch{return send({error:'invalid_signature'},400);}
  try{await deps.process(event);return send({received:true});}catch{return send({error:'retry'},503);}
 };
}
