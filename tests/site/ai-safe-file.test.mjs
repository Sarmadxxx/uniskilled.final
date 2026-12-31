import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const safe=require('../../studyhq-ai-safe-file.js');
const bytes=s=>new TextEncoder().encode(s);
const pdf=(extra='')=>bytes('%PDF-1.4\n1 0 obj\n<< /Type /Catalog '+extra+' >>\nendobj\n%%EOF\n');
test('PDF signature, EOF, types, and size are checked before parsing',()=>{
 assert.equal(safe.pdfPreflight(pdf()),true);
 for(const b of [bytes('not a PDF'),bytes('%PDF-1.4\nno EOF'),bytes('%PDF-1.4\n%%EOF\ntrailing payload'),new Uint8Array(safe.LIMITS.pdfBytes+1)])assert.throws(()=>safe.pdfPreflight(b));
 assert.equal(safe.classify({name:'lecture.pdf',type:'application/pdf',size:10}),'pdf');
 for(const f of [{name:'lecture.pdf',type:'image/png',size:10},{name:'lecture.exe',type:'application/pdf',size:10},{name:'lecture.pdf',type:'application/pdf',size:safe.LIMITS.pdfBytes+1},{name:'lecture.docx',type:'',size:10}])assert.throws(()=>safe.classify(f));
});
test('strict AI PDF preview rejects active, embedded, encrypted and compressed object-container names',()=>{
 for(const marker of ['/JavaScript','/J#53','/Launch','/EmbeddedFile','/OpenAction','/AA','/RichMedia','/XFA','/Encrypt','/ObjStm'])assert.throws(()=>safe.pdfPreflight(pdf(marker+' null')));
});
test('text input accepts UTF-8 but rejects binary, invalid UTF-8 and disguised PDF',()=>{
 assert.equal(safe.plainText(bytes('Lecture notes\nSupply and demand')),'Lecture notes\nSupply and demand');
 for(const b of [bytes('\u0000binary'),new Uint8Array([0xff,0xff]),bytes('%PDF-1.4\n%%EOF'),bytes('JVBERi0Z'),bytes('data:application/pdf;base64,abc'),new Uint8Array(safe.LIMITS.textBytes+1)])assert.throws(()=>safe.plainText(b));
});
test('worker uses bounded text streaming and always terminates, never rendering; malformed file blocked before parser',async()=>{
 const original={StudyPdf:globalThis.StudyPdf,Worker:globalThis.Worker,document:globalThis.document};
 let created=0,terminated=0,parsed=0,destroyed=0,pageCount=1,hasJS=false,over=false;
 class Worker{constructor(){created++;}terminate(){terminated++;}}
 globalThis.Worker=Worker;globalThis.document={baseURI:'https://example.test/'};
 globalThis.StudyPdf={load:async()=>({PDFWorker:{create:({port})=>({port,promise:Promise.resolve(),destroy(){}})},getDocument:opts=>{
  parsed++;assert.ok(opts.worker.port instanceof Worker);assert.equal(opts.isEvalSupported,false);assert.equal(opts.enableXfa,false);assert.equal(opts.stopAtErrors,true);
  return {promise:Promise.resolve({numPages:pageCount,hasJSActions:async()=>hasJS,getOpenAction:async()=>null,getPage:async()=>({streamTextContent:()=>new ReadableStream({start(c){c.enqueue({items:[{str:over?'x'.repeat(safe.LIMITS.chars+1):'A plain lecture.',transform:[1,0,0,1,1,1],width:50,hasEOL:true}]});c.close();}})})}),destroy:async()=>{destroyed++;}};
 }})};
 const file=b=>({name:'lecture.pdf',type:'application/pdf',size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)});
 try{
  await assert.rejects(()=>safe.pdfPages(file(pdf('/JS null'))));assert.equal(parsed,0);
  assert.equal(await safe.read(file(pdf())),'A plain lecture.');assert.equal(parsed,1);assert.equal(terminated,1);assert.equal(destroyed,1);
  pageCount=31;await assert.rejects(()=>safe.pdfPages(file(pdf())));assert.equal(terminated,2);
  pageCount=1;hasJS=true;await assert.rejects(()=>safe.pdfPages(file(pdf())));assert.equal(terminated,3);
  hasJS=false;over=true;await assert.rejects(()=>safe.pdfPages(file(pdf())));assert.equal(terminated,4);
  assert.equal(created,4);
 }finally{Object.assign(globalThis,original);}
});
