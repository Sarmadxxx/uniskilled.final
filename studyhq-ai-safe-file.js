/* Private AI document input. Local-only, conservative PDF preflight and
 * bounded dedicated worker extraction. This is not a malware scanner. */
(function(root){
  'use strict';
  const LIMITS=Object.freeze({pdfBytes:5*1024*1024,textBytes:256*1024,pages:30,chars:60000,items:60000,timeout:15000});
  const bad=()=>{throw Error('unsafe_or_unsupported_file');};
  function pdfPreflight(bytes){
    if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>LIMITS.pdfBytes)bad();
    const raw=new TextDecoder('latin1').decode(bytes);
    // Strict file signature and final EOF, not extension or MIME alone.
    if(!/^%PDF-(?:1\.[0-7]|2\.0)(?:\r\n|\r|\n)/.test(raw)||! /%%EOF[\x00\t\n\f\r ]*$/.test(raw.slice(-1024)))bad();
    // Reject active, encrypted, embedded and compressed object containers in this
    // conservative preview. Escaped PDF names are normalized first. A raw scan
    // is not full malware detection, so the file is STILL treated as untrusted.
    const normalized=raw.replace(/#([\da-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)));
    if(/\/(?:JavaScript|JS|Launch|EmbeddedFile|EmbeddedFiles|Filespec|OpenAction|AA|RichMedia|XFA|AcroForm|Encrypt|ObjStm)(?![\w])/i.test(normalized))bad();
    return true;
  }
  function plainText(bytes){
    if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>LIMITS.textBytes)bad();
    let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{bad();}
    if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)||/^\s*(?:%PDF-|JVBERi0|data:application\/pdf)/i.test(text))bad();
    return text.trim();
  }
  function classify(file){
    const type=String(file?.type||'').toLowerCase(),name=String(file?.name||'');
    if(!file||!Number.isSafeInteger(file.size)||file.size<=0)bad();
    if(/\.pdf$/i.test(name)&&['','application/pdf','application/octet-stream'].includes(type)&&file.size<=LIMITS.pdfBytes)return 'pdf';
    if(/\.(txt|md)$/i.test(name)&&['','text/plain','text/markdown','application/octet-stream'].includes(type)&&file.size<=LIMITS.textBytes)return 'text';
    return bad();
  }
  let reading=false;
  async function pdfPages(file){
    if(classify(file)!=='pdf'||reading||!root.StudyPdf?.load||!root.Worker)bad();
    reading=true;
    let rawWorker,worker,task,timer,expired=false,doc;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;rawWorker?.terminate();reject(Error('file_timeout'));},LIMITS.timeout);});
    const check=()=>{if(expired)bad();};
    try {
      return await Promise.race([timeout,(async()=>{
        const bytes=new Uint8Array(await file.arrayBuffer());check();pdfPreflight(bytes);
        const lib=await root.StudyPdf.load();check();
        if(!lib.PDFWorker)bad();
        // Force a real worker; never allow PDF.js to fall back to a fake/main-thread worker.
        rawWorker=new root.Worker(new URL('vendor/pdfjs/6.5.438/pdf.worker.min.js',root.document.baseURI),{type:'module'});
        worker=typeof lib.PDFWorker.create==='function'?lib.PDFWorker.create({port:rawWorker}):new lib.PDFWorker({port:rawWorker});
        await worker.promise;check();if(worker.port!==rawWorker)bad();
        task=lib.getDocument({data:bytes,worker,enableXfa:false,isEvalSupported:false,stopAtErrors:true,disableFontFace:true,useSystemFonts:false,disableAutoFetch:true,disableStream:true,disableRange:true,verbosity:0});
        // Encrypted/password-protected files fail without requesting passwords.
        task.onPassword=()=>{rawWorker.terminate();};
        doc=await task.promise;check();
        if(!Number.isInteger(doc.numPages)||doc.numPages<1||doc.numPages>LIMITS.pages)bad();
        if(typeof doc.hasJSActions==='function'&&await doc.hasJSActions())bad();
        if(typeof doc.getOpenAction==='function'&&await doc.getOpenAction())bad();
        const pages=[];let chars=0,items=0;
        for(let i=1;i<=doc.numPages;i++){
          check();const page=await doc.getPage(i);check();
          // Text only: no page rendering, annotation actions, attachments, links,
          // forms, image decoding for covers, or PDF viewer.
          if(typeof page.streamTextContent!=='function')bad();
          const reader=page.streamTextContent().getReader(), out=[];
          try{
            while(true){
              const {value,done}=await reader.read();check();if(done)break;
              if(!Array.isArray(value?.items))bad();
              for(const x of value.items){
                if(typeof x.str!=='string')continue;
                chars+=x.str.length;items++;
                if(chars>LIMITS.chars||items>LIMITS.items)bad();
                if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x.str))bad();
                if(!Array.isArray(x.transform)||x.transform.length!==6||!x.transform.every(Number.isFinite)||!Number.isFinite(x.width))bad();
                out.push({str:x.str,transform:x.transform.slice(),width:x.width,hasEOL:!!x.hasEOL});
              }
            }
          }finally{try{reader.releaseLock();}catch{}}
          pages.push(out);
        }
        check();return pages;
      })()]);
    }finally{
      clearTimeout(timer);expired=true;
      try{if(task)Promise.resolve(task.destroy()).catch(()=>{});}catch{}
      try{worker?.destroy();}catch{}
      try{rawWorker?.terminate();}catch{}
      reading=false;
    }
  }
  async function read(file){
    const kind=classify(file);
    if(kind==='text')return plainText(new Uint8Array(await file.arrayBuffer()));
    const pages=await pdfPages(file);
    return pages.map(p=>p.map(x=>x.str+(x.hasEOL?'\n':' ')).join('').trim()).join('\n').trim();
  }
  const api=Object.freeze({LIMITS,classify,pdfPreflight,plainText,pdfPages,read});
  root.StudySafeAIFile=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
