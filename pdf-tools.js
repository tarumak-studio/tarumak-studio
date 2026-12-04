/* TARUMAK STUDIO — pdf-tools.js  (17 PDF tools)
   PSIZE and imagesToPdfTool live in tool-helpers.js. */


/* Load a PDF with pdf-lib WITHOUT ignoreEncryption. pdf-lib cannot
   decrypt, and ignoring encryption silently produced blank pages
   (Merger) or broken files (Split, Rotate, Remove, Organize). An
   encrypted file now gets a clear message pointing to PDF Unlock. */
async function pdfLibLoad(buf,name){
  try{return await PDFLib.PDFDocument.load(buf);}
  catch(e){
    if(/encrypt/i.test((e&&(e.name+' '+e.message))||'')){
      const err=new Error((name?'\u201c'+name+'\u201d':'This PDF')+' is password-protected or has restrictions. Unlock it first with PDF Unlock (tarumakstudio.com/pdf-unlock), then try again.');
      err.encrypted=true;throw err;}
    throw e;}
}
function pdfErrMsg(e){return e&&e.encrypted?e.message:'Could not read this PDF: '+((e&&e.message)||e);}

function parseRanges(str,max){
  const out=new Set();
  String(str||'').split(',').forEach(p=>{p=p.trim();if(!p)return;
    if(p.indexOf('-')>-1){let a=parseInt(p.split('-')[0],10),b=parseInt(p.split('-')[1],10);
      if(isNaN(a)||isNaN(b))return;if(a>b){const t=a;a=b;b=t;}
      for(let i=a;i<=b;i++)if(i>=1&&i<=max)out.add(i);}
    else{const n=parseInt(p,10);if(!isNaN(n)&&n>=1&&n<=max)out.add(n);}});
  return [...out].sort((x,y)=>x-y);
}


/* PDF.js worker — MUST be configured or getDocument() fails or runs on the
   main thread. pdf.js can arrive after this file (in-app tool view), so
   every entry point calls this first. */
function ensurePdfWorker(){
  if(typeof pdfjsLib!=='undefined'&&pdfjsLib.GlobalWorkerOptions&&!pdfjsLib.GlobalWorkerOptions.workerSrc)
    pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}
ensurePdfWorker();
async function pdfjsDoc(file){
  ensurePdfWorker();
  const data=await file.arrayBuffer();
  return await pdfjsLib.getDocument({data:data}).promise;
}


INIT['pdf-merger']=function(panel){
  const u=dz(panel,{accept:'application/pdf',multiple:true,formats:['PDF'],title:'Drop PDF files here or click to browse',sub:'Add two or more PDFs, then arrange the order below.'});
  let files=[];
  u.controls.className='controls';u.controls.innerHTML='<div class="ctrl-spacer"></div><button class="btn btn-primary" id="go" disabled>Merge PDFs</button>';
  const go=$('#go',panel);
  function refresh(){listRows(u.results,files,f=>f.name);go.disabled=files.length<2;}
  dropzone(u.drop,u.file,fs=>{[...fs].forEach(f=>{if((f.type||'').indexOf('pdf')>-1||/\.pdf$/i.test(f.name))files.push(f);});refresh();});
  go.onclick=async()=>{if(files.length<2)return;setStatus(u.status,'Merging '+files.length+' files…');go.disabled=true;
    try{const out=await PDFLib.PDFDocument.create();
      for(const f of files){setStatus(u.status,'Reading '+f.name+'…');const src=await pdfLibLoad(await f.arrayBuffer(),f.name);
        const pages=await out.copyPages(src,src.getPageIndices());pages.forEach(p=>out.addPage(p));}
      download(new Blob([await out.save()],{type:'application/pdf'}),'merged.pdf');
      setStatus(u.status,'Merged into one PDF ('+out.getPageCount()+' pages).');}
    catch(e){setStatus(u.status,e&&e.encrypted?e.message+' Nothing was merged.':'Failed: '+(e.message||e),1);}finally{go.disabled=false;}};
};

INIT['pdf-splitter']=function(panel){
  const u=dz(panel,{accept:'application/pdf',formats:['PDF'],title:'Drop a PDF here or click to browse',sub:'Extract a page range into one PDF, or split every page out separately.'});
  let buf=null,count=0;
  dropzone(u.drop,u.file,async fs=>{const f=[...fs][0];if(!f)return;buf=await f.arrayBuffer();
    let d;try{d=await pdfLibLoad(buf,f.name);}catch(e){buf=null;u.controls.innerHTML='';setStatus(u.status,pdfErrMsg(e),1);return;}count=d.getPageCount();
    u.controls.className='controls';
    u.controls.innerHTML='<div class="seg" id="md"><button class="active" data-m="range">Extract range</button><button data-m="each">Split every page</button></div>'+
      '<div class="ctrl" id="rg"><label for="rng">Pages (e.g. 1-3, 5)</label><input type="text" id="rng" value="1-'+count+'" style="width:160px"></div>'+
      '<div class="ctrl-spacer"></div><button class="btn btn-primary" id="go">Split PDF</button>';
    setStatus(u.status,'Loaded '+count+' pages.');
    const seg=$('#md',panel);seg.onclick=e=>{const b=e.target.closest('button');if(!b)return;$$('#md button',panel).forEach(x=>x.classList.remove('active'));b.classList.add('active');$('#rg',panel).style.display=b.dataset.m==='range'?'flex':'none';};
    $('#go',panel).onclick=async()=>{const mode=$('#md button.active',panel).dataset.m;
      try{if(mode==='range'){const idx=parseRanges($('#rng',panel).value,count);if(!idx.length){setStatus(u.status,'Enter a valid page range.',1);return;}
          const src=await pdfLibLoad(buf);const out=await PDFLib.PDFDocument.create();
          const cp=await out.copyPages(src,idx.map(n=>n-1));cp.forEach(p=>out.addPage(p));
          download(new Blob([await out.save()],{type:'application/pdf'}),'split-pages.pdf');setStatus(u.status,'Extracted '+idx.length+' page(s).');}
        else{u.results.classList.add('show');u.results.innerHTML='';const src=await pdfLibLoad(buf);
          for(let i=0;i<count;i++){const out=await PDFLib.PDFDocument.create();const[p]=await out.copyPages(src,[i]);out.addPage(p);
            const blob=new Blob([await out.save()],{type:'application/pdf'});row(u.results,null,'page-'+(i+1)+'.pdf','Page '+(i+1),()=>download(blob,'page-'+(i+1)+'.pdf'));}
          setStatus(u.status,count+' single-page PDFs ready below.');}}
      catch(e){setStatus(u.status,'Failed: '+(e.message||e),1);}};
  });
};

/* ═══ PDF crypto + recompression (keeps text) ═══════════════════════
   The original pdf-lib can't encrypt or decrypt, so Protect, Unlock and
   Compress used to rebuild every page as a JPEG: text stopped being
   selectable or searchable and text PDFs grew up to 13x. These three
   tools now use @cantoo/pdf-lib, a maintained MIT fork of pdf-lib that
   adds AES-256 encryption and password decryption. It is loaded only
   when one of these tools runs. Its UMD build also registers itself as
   window.PDFLib, so the loader stores it as window.PDFLibCrypto and puts
   the original PDFLib back for every other tool. Pinned + SRI. */
var PDF_CRYPTO_URL='https://cdn.jsdelivr.net/npm/@cantoo/pdf-lib@2.11.1/dist/pdf-lib.min.js';
var PDF_CRYPTO_SRI='sha384-BcRbGROz3cx4LSKcOw2L5YxAxiJPWIEmXRMrYbXu87aSiU5uMQ4qB9v8FEjrBhhq';
function loadPdfCrypto(){
  if(window.PDFLibCrypto)return Promise.resolve(window.PDFLibCrypto);
  if(loadPdfCrypto._p)return loadPdfCrypto._p;
  loadPdfCrypto._p=new Promise(function(ok,fail){
    var prev=window.PDFLib,s=document.createElement('script');
    s.src=PDF_CRYPTO_URL;s.integrity=PDF_CRYPTO_SRI;s.crossOrigin='anonymous';s.referrerPolicy='no-referrer';
    s.onload=function(){var lib=window.PDFLib;window.PDFLib=prev;
      if(lib&&lib!==prev&&lib.PDFDocument){window.PDFLibCrypto=lib;ok(lib);}
      else{loadPdfCrypto._p=null;fail(new Error('The PDF library did not load correctly.'));}};
    s.onerror=function(){window.PDFLib=prev;loadPdfCrypto._p=null;
      fail(new Error('Could not load the PDF library. Check your connection and try again.'));};
    document.head.appendChild(s);
  });
  return loadPdfCrypto._p;
}
/* Open a PDF with pdf.js to verify an output file. Returns
   {ok, needsPassword, pages, textItems}. */
async function verifyPdf(bytes,password){
  try{
    ensurePdfWorker();
    const doc=await pdfjsLib.getDocument({data:new Uint8Array(bytes),password:password}).promise;
    let text=0;
    for(let i=1;i<=Math.min(doc.numPages,3);i++){text+=(await (await doc.getPage(i)).getTextContent()).items.length;}
    return {ok:true,needsPassword:false,pages:doc.numPages,textItems:text};
  }catch(e){
    if(e&&e.name==='PasswordException')return {ok:false,needsPassword:true};
    return {ok:false,needsPassword:false,error:e};
  }
}
async function countTextItems(bytes,password){const v=await verifyPdf(bytes,password);return v.ok?v.textItems:0;}
function baseName(f){return f.name.replace(/\.pdf$/i,'');}

INIT['pdf-compressor']=function(panel){
  const u=dz(panel,{accept:'application/pdf',formats:['PDF'],title:'Drop a PDF here or click to browse',sub:'Shrinks the photos inside your PDF. Text, links and layout stay exactly as they are.'});
  let file=null;
  dropzone(u.drop,u.file,fs=>{file=[...fs][0];if(!file)return;
    u.results.innerHTML='';u.results.classList.remove('show');
    u.controls.className='controls';
    u.controls.innerHTML='<div class="ctrl"><label>Compression</label><div class="seg" id="q"><button data-q="0.5" data-px="1400">Strong</button><button class="active" data-q="0.65" data-px="2000">Balanced</button><button data-q="0.8" data-px="3000">Light</button></div></div><div class="ctrl-spacer"></div><button class="btn btn-primary" id="go">Compress PDF</button>';
    $('#q',panel).onclick=e=>{const b=e.target.closest('button');if(!b)return;$$('#q button',panel).forEach(x=>x.classList.remove('active'));b.classList.add('active');};
    setStatus(u.status,'Ready — '+fmtBytes(file.size)+'.');
    $('#go',panel).onclick=async()=>{const sel=$('#q button.active',panel);const q=parseFloat(sel.dataset.q),maxPx=parseInt(sel.dataset.px,10);
      const go=$('#go',panel);go.disabled=true;u.results.innerHTML='';
      try{
        setStatus(u.status,'Loading the PDF library…');
        const L=await loadPdfCrypto();
        const inBytes=new Uint8Array(await file.arrayBuffer());
        const probe=await L.PDFDocument.load(inBytes,{ignoreEncryption:true});
        if(probe.isEncrypted){setStatus(u.status,'This PDF is password-protected. Unlock it first with PDF Unlock, then compress it.',1);return;}
        const doc=await L.PDFDocument.load(inBytes);
        const N=L.PDFName,ctx=doc.context;
        const IMG=N.of('Image'),DCT=N.of('DCTDecode'),RGB=N.of('DeviceRGB'),GRAY=N.of('DeviceGray');
        const jobs=[];
        for(const [ref,obj] of ctx.enumerateIndirectObjects()){
          if(!(obj instanceof L.PDFRawStream))continue;
          const d=obj.dict;if(d.get(N.of('Subtype'))!==IMG)continue;
          let f=d.get(N.of('Filter'));if(f instanceof L.PDFArray)f=f.size()===1?f.get(0):null;
          if(f!==DCT)continue;
          const cs=d.get(N.of('ColorSpace'));if(cs!==RGB&&cs!==GRAY)continue;   /* skip CMYK, ICC, indexed */
          if(d.get(N.of('Decode'))||d.get(N.of('ImageMask')))continue;
          jobs.push([ref,obj]);
        }
        let done=0,changed=0,before=0,after=0;
        for(const [ref,obj] of jobs){
          done++;setStatus(u.status,'Recompressing image '+done+' of '+jobs.length+'…');
          const d=obj.dict,src=obj.contents;
          let bmp;try{bmp=await createImageBitmap(new Blob([src],{type:'image/jpeg'}));}catch(e){continue;}
          const hasMask=!!d.get(N.of('SMask'));
          const s=hasMask?1:Math.min(1,maxPx/Math.max(bmp.width,bmp.height));
          const w=Math.max(1,Math.round(bmp.width*s)),h=Math.max(1,Math.round(bmp.height*s));
          const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
          x.fillStyle='#fff';x.fillRect(0,0,w,h);x.imageSmoothingQuality='high';x.drawImage(bmp,0,0,w,h);bmp.close&&bmp.close();
          const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',q));
          if(!blob)continue;
          const out=new Uint8Array(await blob.arrayBuffer());
          if(out.length>=src.length*0.9)continue;   /* not worth it: keep the original image */
          d.set(N.of('Width'),L.PDFNumber.of(w));d.set(N.of('Height'),L.PDFNumber.of(h));
          d.set(N.of('ColorSpace'),RGB);d.set(N.of('BitsPerComponent'),L.PDFNumber.of(8));
          d.set(N.of('Filter'),DCT);d.delete(N.of('DecodeParms'));d.set(N.of('Length'),L.PDFNumber.of(out.length));
          ctx.assign(ref,L.PDFRawStream.of(d,out));
          changed++;before+=src.length;after+=out.length;
        }
        setStatus(u.status,'Saving…');
        const outBytes=await doc.save({useObjectStreams:true});
        const check=await verifyPdf(outBytes);
        if(!check.ok||check.pages!==doc.getPageCount()){setStatus(u.status,'Something went wrong while compressing. Your original file is unchanged.',1);return;}
        if(outBytes.length>=file.size){
          setStatus(u.status,changed?'This PDF is already well optimised — the compressed copy wasn’t smaller, so keep your original.':'Nothing to shrink — this PDF has no JPEG photos that can be recompressed, so keep your original.');
          return;}
        const pct=Math.round((1-outBytes.length/file.size)*100);
        const blob=new Blob([outBytes],{type:'application/pdf'});const nm=baseName(file)+'-compressed.pdf';
        u.results.classList.add('show');
        row(u.results,null,nm,fmtBytes(file.size)+' <span class="arrow">&#8594;</span> '+fmtBytes(outBytes.length)+' <span class="save">-'+pct+'%</span>',()=>download(blob,nm));
        setStatus(u.status,'Done — '+pct+'% smaller'+(changed?' ('+changed+' image'+(changed>1?'s':'')+' recompressed)':'')+'. Text stays selectable.');
      }catch(e){setStatus(u.status,'Could not compress this PDF: '+(e.message||e),1);}
      finally{go.disabled=false;}};
  });
};

INIT['pdf-password-protect']=function(panel){
  const u=dz(panel,{accept:'application/pdf',formats:['PDF'],title:'Drop a PDF here or click to browse',sub:'Adds a password with AES-256 encryption. Text, links and layout stay as they are.'});
  let file=null;
  dropzone(u.drop,u.file,fs=>{file=[...fs][0];if(!file)return;
    u.controls.className='controls';
    u.controls.innerHTML='<div class="ctrl"><label for="pw">Password</label><input type="password" id="pw" placeholder="Enter a password" autocomplete="new-password"></div><div class="ctrl"><label for="pw2">Confirm</label><input type="password" id="pw2" placeholder="Repeat password" autocomplete="new-password"></div><div class="ctrl-spacer"></div><button class="btn btn-primary" id="go">Protect PDF</button>';
    setStatus(u.status,'Ready — '+file.name+'.');
    $('#go',panel).onclick=async()=>{const pw=$('#pw',panel).value,pw2=$('#pw2',panel).value;
      if(!pw){setStatus(u.status,'Enter a password.',1);return;}
      if(pw!==pw2){setStatus(u.status,'Passwords do not match.',1);return;}
      if(pw.length<6){setStatus(u.status,'Use at least 6 characters — short passwords are easy to guess.',1);return;}
      const go=$('#go',panel);go.disabled=true;
      try{
        setStatus(u.status,'Loading the PDF library…');
        const L=await loadPdfCrypto();
        const inBytes=new Uint8Array(await file.arrayBuffer());
        const probe=await L.PDFDocument.load(inBytes,{ignoreEncryption:true});
        if(probe.isEncrypted){setStatus(u.status,'This PDF already has a password or restrictions. Unlock it first with PDF Unlock if you want to change the password.',1);return;}
        setStatus(u.status,'Encrypting…');
        const doc=await L.PDFDocument.load(inBytes);
        doc.encrypt({userPassword:pw,ownerPassword:pw});   /* AES-256 (PDF 2.0 revision 6) */
        const out=await doc.save();
        /* Verify: must need the password, open with it, and keep its text */
        const locked=await verifyPdf(out);
        const opened=await verifyPdf(out,pw);
        if(!locked.needsPassword||!opened.ok){setStatus(u.status,'Could not create a protected copy of this PDF. Your file was not changed.',1);return;}
        const nm=baseName(file)+'-protected.pdf';
        download(new Blob([out],{type:'application/pdf'}),nm);
        setStatus(u.status,'Done — '+nm+' now needs your password to open. Encrypted with AES-256; text stays selectable. Keep the password safe: it can’t be recovered.');
      }catch(e){setStatus(u.status,'Could not protect this PDF: '+(e.message||e),1);}
      finally{go.disabled=false;}};
  });
};

INIT['pdf-unlock']=function(panel){
  const u=dz(panel,{accept:'application/pdf',formats:['PDF'],title:'Drop a PDF here or click to browse',sub:'Creates an unlocked copy. If the file needs a password to open, enter it below.'});
  let file=null;
  dropzone(u.drop,u.file,async fs=>{file=[...fs][0];if(!file)return;
    u.controls.className='controls';
    u.controls.innerHTML='<div class="ctrl"><label for="pw">Password (if required to open)</label><input type="password" id="pw" placeholder="Leave blank if none" style="width:220px" autocomplete="current-password"></div><div class="ctrl-spacer"></div><button class="btn btn-primary" id="go">Unlock PDF</button>';
    setStatus(u.status,'Ready — '+file.name+'.');
    /* 1) decrypt with @cantoo/pdf-lib, which keeps text; 2) verify the
       copy opens with no password; 3) only if the fork can't handle this
       file's encryption, fall back to rebuilding pages as images (and say so). */
    $('#go',panel).onclick=async()=>{const pw=$('#pw',panel).value;const go=$('#go',panel);go.disabled=true;
      try{
        setStatus(u.status,'Loading the PDF library…');
        const L=await loadPdfCrypto();
        const buf=new Uint8Array(await file.arrayBuffer());
        const probe=await L.PDFDocument.load(buf,{ignoreEncryption:true});
        if(!probe.isEncrypted){setStatus(u.status,'This PDF has no password or restrictions, so there is nothing to unlock.');return;}
        const pre=await verifyPdf(buf,pw||undefined);
        if(pre.needsPassword){
          setStatus(u.status,pw?'That password is not correct. Check it and try again.':'This PDF needs its password to open. Enter it above, then press Unlock PDF.',1);
          const f=$('#pw',panel);if(f)f.focus();return;}
        setStatus(u.status,'Decrypting…');
        let out=null,keptText=true;
        try{
          const doc=await L.PDFDocument.load(buf,{password:pw});
          out=await doc.save();
          const chk=await verifyPdf(out);
          if(!chk.ok||chk.pages!==pre.pages)out=null;
        }catch(e){out=null;}
        if(!out){
          keptText=false;
          const pdf=await pdfjsLib.getDocument({data:buf.slice(0),password:pw||undefined}).promise;const {jsPDF}=window.jspdf;let doc=null;
          for(let i=1;i<=pdf.numPages;i++){setStatus(u.status,'Rebuilding page '+i+' of '+pdf.numPages+'…');
            const r=await renderPage(pdf,i,1.6);const img=r.canvas.toDataURL('image/jpeg',.9);
            const w=r.w,h=r.h,o=w>h?'l':'p';if(i===1)doc=new jsPDF({unit:'pt',format:[w,h],orientation:o});else doc.addPage([w,h],o);doc.addImage(img,'JPEG',0,0,w,h);}
          out=new Uint8Array(await doc.output('arraybuffer'));
          const chk=await verifyPdf(out);
          if(!chk.ok||chk.pages!==pdf.numPages){setStatus(u.status,'Could not create an unlocked copy of this PDF. Your file was not changed.',1);return;}
        }
        const nm=baseName(file)+'-unlocked.pdf';
        download(new Blob([out],{type:'application/pdf'}),nm);
        setStatus(u.status,keptText?'Done — '+nm+' opens without a password. Text, links and layout are unchanged.':'Done — unlocked copy created. This file uses an encryption type that couldn’t be removed directly, so pages were rebuilt as images and text in the copy is not selectable.');
      }catch(e){setStatus(u.status,'Could not unlock this PDF: '+(e.message||e),1);}
      finally{go.disabled=false;}};
  });
};

INIT['pdf-to-jpg']=function(panel){
  const u=dz(panel,{accept:'application/pdf',formats:['PDF&#8594;JPG'],title:'Drop a PDF here or click to browse',sub:'Each page is exported as a separate high-quality JPG.'});
  dropzone(u.drop,u.file,async fs=>{const f=[...fs][0];if(!f)return;setStatus(u.status,'Rendering pages…');
    try{const pdf=await pdfjsDoc(f);u.results.classList.add('show');u.results.innerHTML='';
      for(let i=1;i<=pdf.numPages;i++){const r=await renderPage(pdf,i,2);
        await new Promise(res=>r.canvas.toBlob(b=>{const thumb=document.createElement('canvas');const s=54/Math.max(r.canvas.width,r.canvas.height);thumb.width=r.canvas.width*s;thumb.height=r.canvas.height*s;thumb.getContext('2d').drawImage(r.canvas,0,0,thumb.width,thumb.height);
          row(u.results,thumb.toDataURL(),'page-'+i+'.jpg','Page '+i+' &middot; '+r.canvas.width+'&times;'+r.canvas.height,()=>download(b,'page-'+i+'.jpg'));res();},'image/jpeg',.92));}
      setStatus(u.status,pdf.numPages+' page(s) exported as JPG.');}
    catch(e){setStatus(u.status,'Failed: '+(e.message||e),1);}});
};

INIT['jpg-to-pdf']=imagesToPdfTool({accept:'image/jpeg',formats:['JPG&#8594;PDF'],outName:'jpg'});

/* ---------- Scan to PDF (camera + files) -------------------------- */
INIT['png-to-pdf']=imagesToPdfTool({accept:'image/png',formats:['PNG&#8594;PDF'],outName:'png'});

/* ---------- Scan to PDF (camera + files) -------------------------- */
INIT['pdf-to-text']=function(panel){
  const u=dz(panel,{accept:'application/pdf',formats:['PDF&#8594;TXT'],title:'Drop a PDF here or click to browse',sub:'Pulls out selectable text. Scanned image-only PDFs have no text to extract.'});
  dropzone(u.drop,u.file,async fs=>{const f=[...fs][0];if(!f)return;setStatus(u.status,'Extracting text…');
    try{const pdf=await pdfjsDoc(f);let all='';
      for(let i=1;i<=pdf.numPages;i++){const c=await(await pdf.getPage(i)).getTextContent();all+=c.items.map(x=>x.str).join(' ')+'\n\n';}
      u.controls.className='controls';u.controls.style.flexDirection='column';u.controls.style.alignItems='stretch';
      u.controls.innerHTML='<textarea id="out" style="min-height:220px"></textarea><div style="display:flex;gap:12px;margin-top:12px"><button class="btn btn-ghost" id="cp">Copy text</button><button class="btn btn-primary" id="dl">Download .txt</button></div>';
      $('#out',panel).value=all.trim();
      $('#cp',panel).onclick=()=>{navigator.clipboard.writeText($('#out',panel).value).then(()=>toast('Copied to clipboard','ok')).catch(()=>toast('Copy failed','err'));};
      $('#dl',panel).onclick=()=>download(new Blob([$('#out',panel).value],{type:'text/plain'}),'extracted-text.txt');
      setStatus(u.status,all.trim()?('Extracted text from '+pdf.numPages+' page(s).'):'No selectable text found — this looks like a scanned PDF.');}
    catch(e){setStatus(u.status,'Failed: '+(e.message||e),1);}});
};

INIT['pdf-page-rotator']=function(panel){
  const u=dz(panel,{accept:'application/pdf',formats:['PDF'],title:'Drop a PDF here or click to browse',sub:'Rotate the whole document or just specific pages.'});
  let buf=null,count=0;
  dropzone(u.drop,u.file,async fs=>{const f=[...fs][0];if(!f)return;buf=await f.arrayBuffer();
    let d;try{d=await pdfLibLoad(buf,f.name);}catch(e){buf=null;u.controls.innerHTML='';setStatus(u.status,pdfErrMsg(e),1);return;}count=d.getPageCount();
    u.controls.className='controls';
    u.controls.innerHTML='<div class="ctrl"><label>Rotate by</label><div class="seg" id="ang"><button class="active" data-a="90">90&deg;</button><button data-a="180">180&deg;</button><button data-a="270">270&deg;</button></div></div><div class="ctrl"><label for="rng">Pages (blank = all)</label><input type="text" id="rng" placeholder="e.g. 1-3, 5" style="width:150px"></div><div class="ctrl-spacer"></div><button class="btn btn-primary" id="go">Rotate PDF</button>';
    $('#ang',panel).onclick=e=>{const b=e.target.closest('button');if(!b)return;$$('#ang button',panel).forEach(x=>x.classList.remove('active'));b.classList.add('active');};
    setStatus(u.status,'Loaded '+count+' pages.');
    $('#go',panel).onclick=async()=>{const ang=parseInt($('#ang button.active',panel).dataset.a,10);
      const rv=$('#rng',panel).value.trim();const target=rv?parseRanges(rv,count):null;
      try{const d=await pdfLibLoad(buf);const pages=d.getPages();
        pages.forEach((p,i)=>{if(!target||target.indexOf(i+1)>-1){const cur=p.getRotation().angle||0;p.setRotation(PDFLib.degrees((cur+ang)%360));}});
        download(new Blob([await d.save()],{type:'application/pdf'}),'rotated.pdf');
        setStatus(u.status,'Rotated '+(target?target.length:count)+' page(s) by '+ang+' degrees.');}
      catch(e){setStatus(u.status,'Failed: '+(e.message||e),1);}};
  });
};

INIT['pdf-page-remover']=function(panel){
  const u=dz(panel,{accept:'application/pdf',formats:['PDF'],title:'Drop a PDF here or click to browse',sub:'List the pages you want to delete.'});
  let buf=null,count=0;
  dropzone(u.drop,u.file,async fs=>{const f=[...fs][0];if(!f)return;buf=await f.arrayBuffer();
    let d;try{d=await pdfLibLoad(buf,f.name);}catch(e){buf=null;u.controls.innerHTML='';setStatus(u.status,pdfErrMsg(e),1);return;}count=d.getPageCount();
    u.controls.className='controls';
    u.controls.innerHTML='<div class="ctrl"><label for="rng">Pages to remove (of '+count+')</label><input type="text" id="rng" placeholder="e.g. 2, 4-6" style="width:200px"></div><div class="ctrl-spacer"></div><button class="btn btn-primary" id="go">Remove pages</button>';
    setStatus(u.status,'Loaded '+count+' pages.');
    $('#go',panel).onclick=async()=>{const rem=parseRanges($('#rng',panel).value,count);
      if(!rem.length){setStatus(u.status,'Enter which pages to remove.',1);return;}
      if(rem.length>=count){setStatus(u.status,'You cannot remove every page.',1);return;}
      try{const d=await pdfLibLoad(buf);
        rem.slice().sort((a,b)=>b-a).forEach(n=>d.removePage(n-1));
        download(new Blob([await d.save()],{type:'application/pdf'}),'edited.pdf');
        setStatus(u.status,'Removed '+rem.length+' page(s) — '+d.getPageCount()+' remain.');}
      catch(e){setStatus(u.status,'Failed: '+(e.message||e),1);}};
  });
};

INIT['pdf-organizer']=function(panel){
  const u=dz(panel,{accept:'application/pdf',formats:['PDF'],title:'Drop a PDF here or click to browse',sub:'Drag pages to reorder. Hover a page to rotate or delete it.'});
  let buf=null;
  dropzone(u.drop,u.file,async fs=>{const f=[...fs][0];if(!f)return;buf=await f.arrayBuffer();
    try{await pdfLibLoad(buf.slice(0),f.name);}catch(e){buf=null;u.results.innerHTML='';u.controls.innerHTML='';setStatus(u.status,pdfErrMsg(e),1);return;}
    setStatus(u.status,'Rendering thumbnails…');
    const pdf=await pdfjsDoc(f);let order=[];for(let i=1;i<=pdf.numPages;i++)order.push({n:i,rot:0});
    const grid=document.createElement('div');grid.className='page-grid';
    u.controls.className='controls';u.controls.innerHTML='<div class="ctrl-spacer"></div><button class="btn btn-primary" id="go">Export PDF</button>';
    u.results.classList.add('show');u.results.innerHTML='';u.results.appendChild(grid);
    const thumbs={};for(let i=1;i<=pdf.numPages;i++){const r=await renderPage(pdf,i,.5);thumbs[i]=r.canvas;}
    let dragFrom=null;
    function paint(){grid.innerHTML='';order.forEach((it,idx)=>{
      const card=document.createElement('div');card.className='pg';card.draggable=true;
      const cv=document.createElement('canvas');const src=thumbs[it.n];cv.width=src.width;cv.height=src.height;
      const cx=cv.getContext('2d');cx.save();cx.translate(cv.width/2,cv.height/2);cx.rotate(it.rot*Math.PI/180);
      const sw=(it.rot%180===0)?1:cv.height/cv.width,sh=(it.rot%180===0)?1:cv.width/cv.height;cx.scale(sw,sh);
      cx.drawImage(src,-cv.width/2,-cv.height/2);cx.restore();
      card.appendChild(cv);
      const pn=document.createElement('div');pn.className='pn';pn.textContent='Page '+it.n;card.appendChild(pn);
      const acts=document.createElement('div');acts.className='acts';
      acts.innerHTML='<button title="Rotate" aria-label="Rotate page">&#8635;</button><button title="Delete" aria-label="Delete page">&#10005;</button>';
      acts.children[0].onclick=ev=>{ev.stopPropagation();it.rot=(it.rot+90)%360;paint();};
      acts.children[1].onclick=ev=>{ev.stopPropagation();if(order.length>1){order.splice(idx,1);paint();}};
      card.appendChild(acts);
      card.addEventListener('dragstart',()=>{dragFrom=idx;card.classList.add('dragging');});
      card.addEventListener('dragend',()=>card.classList.remove('dragging'));
      card.addEventListener('dragover',ev=>{ev.preventDefault();card.classList.add('over');});
      card.addEventListener('dragleave',()=>card.classList.remove('over'));
      card.addEventListener('drop',ev=>{ev.preventDefault();card.classList.remove('over');if(dragFrom===null||dragFrom===idx)return;const m=order.splice(dragFrom,1)[0];order.splice(idx,0,m);dragFrom=null;paint();});
      grid.appendChild(card);});}
    paint();setStatus(u.status,pdf.numPages+' pages loaded — drag to reorder.');
    $('#go',panel).onclick=async()=>{setStatus(u.status,'Building PDF…');
      try{const src=await pdfLibLoad(buf);const out=await PDFLib.PDFDocument.create();
        for(const it of order){const[p]=await out.copyPages(src,[it.n-1]);if(it.rot){const cur=p.getRotation().angle||0;p.setRotation(PDFLib.degrees((cur+it.rot)%360));}out.addPage(p);}
        download(new Blob([await out.save()],{type:'application/pdf'}),'organized.pdf');setStatus(u.status,'Exported '+order.length+' page(s).');}
      catch(e){setStatus(u.status,'Failed: '+(e.message||e),1);}};
  });
};

INIT['images-to-pdf']=imagesToPdfTool({outName:'images',sub:'Batch many photos into one PDF — drag in as many as you like.'});

/* ---------- Scan to PDF (camera + files) -------------------------- */
var scanStop=null;
INIT['scan-to-pdf']=function(panel){
  panel.innerHTML='<div class="controls" id="cam"></div><div class="preview" id="pv"></div>'+
    '<div class="drop" id="d_drop"><input type="file" id="d_file" accept="image/*" multiple hidden><div class="di">'+UP+'</div><h3>Or drop image scans here</h3><p>JPG / PNG photos of your pages</p></div>'+
    '<div class="controls" id="opts"><div class="ctrl"><label for="ps">Page size</label><select id="ps"><option value="fit">Fit to image</option><option value="a4">A4</option><option value="letter">Letter</option></select></div><div class="ctrl-spacer"></div><button class="btn btn-primary" id="make" disabled>Create PDF</button></div>'+
    '<div class="results" id="d_results"></div><div class="status" id="st"></div>';
  const cam=$('#cam',panel),pv=$('#pv',panel),st=$('#st',panel),make=$('#make',panel),res=$('#d_results',panel);
  let files=[],stream=null,video=null;
  if(scanStop)scanStop();
  function refresh(){listRows(res,files,f=>f._nm||f.name||'scan');make.disabled=!files.length;}
  function stopCam(){if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}video=null;}
  /* Also released when the tool is reset or the page is left */
  scanStop=stopCam;window.addEventListener('pagehide',stopCam);
  function idle(){stopCam();pv.className='preview';pv.innerHTML='';
    cam.innerHTML='<button class="btn btn-ghost" id="open">Open camera</button><div class="ctrl-spacer"></div>';$('#open',cam).onclick=openCam;}
  async function openCam(){
    $('#open',cam).disabled=true;
    try{
      if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('unsupported');
      /* Ask for a sharp picture: the default is often only 640 x 480 */
      const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:2560},height:{ideal:1440}}});
      if(!panel.contains(cam)){s.getTracks().forEach(t=>t.stop());return;}
      stream=s;
      video=document.createElement('video');video.autoplay=true;video.muted=true;video.playsInline=true;video.srcObject=s;video.style.maxWidth='100%';
      pv.className='preview show';pv.innerHTML='';pv.appendChild(video);
      cam.innerHTML='<button class="btn btn-primary" id="snap">Capture page</button><button class="btn btn-ghost" id="stop">Stop camera</button><div class="ctrl-spacer"></div>';
      s.getVideoTracks()[0].addEventListener('ended',()=>{if(stream===s){idle();setStatus(st,'The camera was disconnected.',1);}});
      $('#snap',cam).onclick=()=>{
        if(!video||!video.videoWidth){setStatus(st,'The camera is still starting. Try again in a moment.',1);return;}
        const c=document.createElement('canvas');c.width=video.videoWidth;c.height=video.videoHeight;c.getContext('2d').drawImage(video,0,0);
        c.toBlob(b=>{if(!b){setStatus(st,'The picture could not be saved. Try again.',1);return;}b._nm='scan-'+(files.length+1)+'.jpg';files.push(b);refresh();setStatus(st,files.length+' page(s) captured.');},'image/jpeg',.9);};
      $('#stop',cam).onclick=()=>{idle();setStatus(st,'Camera stopped.');};
    }catch(e){idle();setStatus(st,e&&e.name==='NotAllowedError'?'Camera access was refused. Allow it for this site in your browser, or drop image scans below.':'Camera unavailable — drop image scans below instead.',1);}
  }
  idle();
  dropzone($('#d_drop',panel),$('#d_file',panel),fs=>{[...fs].forEach(f=>{if((f.type||'').startsWith('image/'))files.push(f);});refresh();});
  make.onclick=async()=>{if(!files.length)return;setStatus(st,'Building PDF…');make.disabled=true;
    try{download(await buildImagesPdf(files,$('#ps',panel).value),'scan.pdf');setStatus(st,'PDF created with '+files.length+' page(s).');}
    catch(e){setStatus(st,'Failed: '+(e.message||e),1);}finally{make.disabled=false;}};
};

INIT['pdf-reader']=function(panel){
  const u=dz(panel,{accept:'application/pdf',formats:['PDF'],title:'Drop a PDF here or click to browse',sub:'View any PDF right here — fit, zoom, jump and scan pages.'});
  dropzone(u.drop,u.file,async fs=>{const f=[...fs][0];if(!f)return;
    if(f.type&&f.type!=='application/pdf'&&!/\.pdf$/i.test(f.name||'')){setStatus(u.status,'That doesn\u2019t look like a PDF.',1);return;}
    setStatus(u.status,'Opening\u2026');
    let pdf;
    try{pdf=await pdfjsDoc(f);}
    catch(e){setStatus(u.status,'Could not open this PDF'+(/password/i.test(e.message||'')?' \u2014 it is password protected.':': '+(e.message||e)),1);return;}

    u.drop.style.display='none';
    const cur={n:1}, DPR=Math.min(window.devicePixelRatio||1,3);
    let mode='fitWidth', scale=1, renderTask=null, renderSeq=0;

    /* ── Toolbar ───────────────────────────────────────────────── */
    u.controls.className='controls';
    u.controls.innerHTML=
      '<div class="pdfr-bar" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;width:100%">'+
        '<button class="btn btn-ghost" id="prev" aria-label="Previous page">&#8592;</button>'+
        '<span style="display:inline-flex;align-items:center;gap:6px;font-size:13px">'+
          'Page <input id="pg" type="number" min="1" value="1" style="width:56px;text-align:center;padding:5px 6px;border:1px solid var(--border-2);border-radius:8px;background:var(--bg-2);color:var(--text)"> / <span id="pn">?</span>'+
        '</span>'+
        '<button class="btn btn-ghost" id="next" aria-label="Next page">&#8594;</button>'+
        '<div class="ctrl-spacer" style="flex:1"></div>'+
        '<button class="btn btn-ghost" id="zo" aria-label="Zoom out">&#8722;</button>'+
        '<span id="zlbl" style="min-width:48px;text-align:center;font-size:13px;font-variant-numeric:tabular-nums">Fit</span>'+
        '<button class="btn btn-ghost" id="zi" aria-label="Zoom in">+</button>'+
        '<select id="fit" aria-label="Fit mode" style="padding:6px 8px;border:1px solid var(--border-2);border-radius:8px;background:var(--bg-2);color:var(--text);font-size:13px">'+
          '<option value="fitWidth">Fit width</option>'+
          '<option value="fitPage">Fit page</option>'+
          '<option value="actual">Actual size</option>'+
        '</select>'+
        '<input id="find" type="search" placeholder="Search text\u2026" aria-label="Search PDF text" style="width:130px;padding:6px 10px;border:1px solid var(--border-2);border-radius:8px;background:var(--bg-2);color:var(--text);font-size:13px">'+
      '</div>';

    /* ── Layout: thumbnail rail + viewer ───────────────────────── */
    u.results.classList.add('show');u.results.innerHTML='';
    const shell=document.createElement('div');
    shell.style.cssText='display:flex;gap:14px;align-items:flex-start';
    const rail=document.createElement('div');
    rail.setAttribute('aria-label','Page thumbnails');
    rail.style.cssText='width:104px;flex-shrink:0;max-height:74vh;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:4px';
    const viewer=document.createElement('div');
    viewer.style.cssText='flex:1;min-width:0;max-height:78vh;overflow:auto;background:var(--bg-2);border:1px solid var(--border);border-radius:14px;padding:18px;display:flex;justify-content:center;align-items:flex-start';
    const canvas=document.createElement('canvas');
    canvas.style.cssText='box-shadow:0 6px 30px rgba(0,0,0,.35);max-width:100%;height:auto;background:#fff';
    viewer.appendChild(canvas);
    shell.appendChild(rail);shell.appendChild(viewer);u.results.appendChild(shell);
    if(window.matchMedia&&window.matchMedia('(max-width:640px)').matches)rail.style.display='none';

    const pn=$('#pn',panel),pgIn=$('#pg',panel),zlbl=$('#zlbl',panel),fitSel=$('#fit',panel);
    pn.textContent=pdf.numPages;pgIn.max=pdf.numPages;

    function fitScale(vp1){
      const avail=viewer.clientWidth-36||600;
      if(mode==='fitWidth')return avail/vp1.width;
      if(mode==='fitPage'){const availH=viewer.clientHeight-36||700;return Math.min(avail/vp1.width,availH/vp1.height);}
      return 1; /* actual */
    }

    async function render(){
      const seq=++renderSeq;
      const page=await pdf.getPage(cur.n);
      const vp1=page.getViewport({scale:1});
      const css=(mode==='actual')?scale:fitScale(vp1)*scale;
      const vp=page.getViewport({scale:css*DPR});
      if(seq!==renderSeq)return; /* a newer render superseded us */
      if(renderTask){try{renderTask.cancel();}catch(e){}}
      canvas.width=Math.floor(vp.width);canvas.height=Math.floor(vp.height);
      canvas.style.width=Math.floor(vp.width/DPR)+'px';
      canvas.style.height=Math.floor(vp.height/DPR)+'px';
      const cx=canvas.getContext('2d',{alpha:false});
      renderTask=page.render({canvasContext:cx,viewport:vp,intent:'display'});
      try{await renderTask.promise;}catch(e){if(e&&e.name==='RenderingCancelledException')return;}
      pgIn.value=cur.n;
      zlbl.textContent=(mode==='actual'||scale!==1)?Math.round(css*100)+'%':'Fit';
    }

    /* ── Thumbnails (lazy, low-res) ────────────────────────────── */
    function buildThumbs(){
      for(let i=1;i<=pdf.numPages;i++){
        (function(i){
          const cell=document.createElement('button');
          cell.className='pdfr-thumb';cell.setAttribute('aria-label','Go to page '+i);
          cell.style.cssText='border:2px solid transparent;border-radius:8px;padding:0;background:#fff;cursor:pointer;line-height:0;overflow:hidden;position:relative';
          const tc=document.createElement('canvas');tc.style.cssText='width:100%;height:auto;display:block';
          const num=document.createElement('span');num.textContent=i;
          num.style.cssText='position:absolute;bottom:2px;right:4px;font-size:10px;color:#333;background:rgba(255,255,255,.8);padding:0 4px;border-radius:4px';
          cell.appendChild(tc);cell.appendChild(num);cell.dataset.p=i;rail.appendChild(cell);
          cell.onclick=()=>{cur.n=i;paintActive();render();};
          pdf.getPage(i).then(p=>{
            const v1=p.getViewport({scale:1}),s=96/v1.width;
            const v=p.getViewport({scale:s});tc.width=v.width;tc.height=v.height;
            p.render({canvasContext:tc.getContext('2d'),viewport:v});
          }).catch(()=>{});
        })(i);
      }
      paintActive();
    }
    function paintActive(){
      $$('.pdfr-thumb',rail).forEach(c=>{
        const on=+c.dataset.p===cur.n;
        c.style.borderColor=on?'var(--p1)':'transparent';
        if(on)c.scrollIntoView({block:'nearest'});
      });
    }

    /* ── Navigation ────────────────────────────────────────────── */
    function go(n){n=Math.max(1,Math.min(pdf.numPages,n|0));if(n===cur.n)return;cur.n=n;paintActive();render();}
    $('#prev',panel).onclick=()=>go(cur.n-1);
    $('#next',panel).onclick=()=>go(cur.n+1);
    pgIn.onchange=()=>go(+pgIn.value);
    function zoom(dir){mode=(mode==='actual')?'actual':'actual';fitSel.value='actual';scale=Math.max(.25,Math.min(5,scale*(dir>0?1.2:1/1.2)));render();}
    $('#zi',panel).onclick=()=>zoom(1);
    $('#zo',panel).onclick=()=>zoom(-1);
    fitSel.onchange=()=>{mode=fitSel.value;scale=1;render();};

    /* Keyboard: arrows / PageUp / PageDown / Home / End */
    viewer.tabIndex=0;
    viewer.addEventListener('keydown',e=>{
      if(e.key==='ArrowRight'||e.key==='PageDown'){e.preventDefault();go(cur.n+1);}
      else if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();go(cur.n-1);}
      else if(e.key==='Home'){e.preventDefault();go(1);}
      else if(e.key==='End'){e.preventDefault();go(pdf.numPages);}
      else if((e.key==='+'||e.key==='=')){e.preventDefault();zoom(1);}
      else if(e.key==='-'){e.preventDefault();zoom(-1);}
    });

    /* Ctrl/Cmd + wheel = zoom; plain wheel scrolls the viewer normally */
    viewer.addEventListener('wheel',e=>{
      if(e.ctrlKey||e.metaKey){e.preventDefault();zoom(e.deltaY<0?1:-1);}
    },{passive:false});

    /* Pinch-zoom on touch devices */
    let pinchStart=0,pinchBase=1;
    viewer.addEventListener('touchstart',e=>{
      if(e.touches.length===2){pinchStart=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);pinchBase=(mode==='actual'?scale:1);fitSel.value='actual';mode='actual';}
    },{passive:true});
    viewer.addEventListener('touchmove',e=>{
      if(e.touches.length===2&&pinchStart){
        const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
        scale=Math.max(.25,Math.min(5,pinchBase*(d/pinchStart)));render();
      }
    },{passive:true});
    viewer.addEventListener('touchend',()=>{pinchStart=0;});

    /* Re-fit on container resize (fit modes only) */
    let rz;window.addEventListener('resize',()=>{if(mode!=='actual'&&scale===1){clearTimeout(rz);rz=setTimeout(render,150);}});

    /* ── Text search: jump to the first page containing the query ── */
    const findEl=$('#find',panel);let findTimer;
    findEl.addEventListener('input',()=>{
      clearTimeout(findTimer);const q=findEl.value.trim().toLowerCase();
      if(q.length<2){findEl.style.color='';return;}
      findTimer=setTimeout(async()=>{
        for(let i=1;i<=pdf.numPages;i++){
          try{const p=await pdf.getPage(i);const tc=await p.getTextContent();
            const txt=tc.items.map(it=>it.str).join(' ').toLowerCase();
            if(txt.indexOf(q)>-1){findEl.style.color='';go(i);return;}
          }catch(e){}
        }
        findEl.style.color='var(--err,#f87171)'; /* not found */
      },300);
    });

    buildThumbs();
    await render();
    setStatus(u.status,'Opened '+pdf.numPages+' page(s).');
  });
};

/* ═══════════════ PDF TO EXCEL CONVERTER ═══════════════════════════════
   Real text-position table reconstruction (or OCR for scanned pages) via
   /pdftoexcel-engine.js, XLSX written with SheetJS (lazy-loaded). See the
   engine file's own header comment for the honest technique explanation —
   this tool's copy below must stay consistent with it: real reconstruction
   from position data, not an ML table detector. */
INIT['pdf-to-excel']=function(panel){
  var MAX_BYTES=60*1024*1024, MAX_PAGES=60;
  var XLSX_CDN='https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  /* xlsx-js-style: a well-established fork that adds real cell-style
     WRITING (bold, borders, fills) on top of the same SheetJS API.
     The official "xlsx" package above is Community Edition, which
     explicitly does not support writing styles \u2014 SheetJS's own docs
     reserve that for their paid Pro tier. This isn't guessed at: styling
     genuinely requires this different library, not a config flag on the
     one already in use. If it fails to load for any reason, conversion
     falls back to the plain library and the tool says so honestly
     rather than silently shipping an unstyled file while claiming
     otherwise. */
  var XLSX_STYLED_CDN='https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
  var TESS_CDN='https://cdn.jsdelivr.net/npm/tesseract.js@4.1.2/dist/tesseract.min.js';
  var SENS={
    tight:{yTolerance:2,xTolerance:6,wordGap:2},
    balanced:{yTolerance:3,xTolerance:8,wordGap:3},
    loose:{yTolerance:5,xTolerance:14,wordGap:5}
  };

  var u=dz(panel,{accept:'application/pdf',formats:['PDF\u2192XLSX'],
    title:'Drop a PDF here or click to browse',
    sub:'Reconstructs tables from real text positions \u2014 works best on clean, evenly-spaced tabular PDFs.'});

  u.controls.className='controls';
  u.controls.innerHTML=
    '<div class="ctrl"><label for="pteMode">Reconstruction</label><select id="pteMode">'+
      '<option value="smart">Smart Auto (recommended)</option>'+
      '<option value="visual">Preserve Visual Layout</option>'+
      '<option value="grid">Editable Spreadsheet</option>'+
      '<option value="tables">Tables Only</option>'+
      '<option value="text">Text Only</option>'+
    '</select></div>'+
    '<div class="ctrl"><label>Table detection</label><div class="seg" id="pteSens" role="group" aria-label="Table detection sensitivity">'+
      '<button data-s="tight" aria-pressed="false">Tight</button>'+
      '<button data-s="balanced" class="active" aria-pressed="true">Balanced</button>'+
      '<button data-s="loose" aria-pressed="false">Loose</button>'+
    '</div></div>'+
    '<div class="ctrl"><label for="pteFmt">Output</label><select id="pteFmt">'+
      '<option value="xlsx-styled">Excel (.xlsx) \u2014 Preserve formatting</option>'+
      '<option value="xlsx-plain">Excel (.xlsx) \u2014 Data only</option>'+
      '<option value="csv">CSV \u2014 Plain data</option>'+
    '</select></div>'+
    '<div class="ctrl-spacer"></div>'+
    '<button class="btn btn-primary" id="pteRun" disabled>Convert to Excel</button>';
  var sensKey='balanced';
  $('#pteSens',panel).addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;sensKey=b.dataset.s;
    $$('#pteSens button',panel).forEach(function(x){var on=x===b;x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on));});});

  var file=null,running=null;

  dropzone(u.drop,u.file,function(fs){
    var f=[...fs][0];if(!f)return;
    if(!/pdf/i.test(f.type)&&!/\.pdf$/i.test(f.name||'')){setStatus(u.status,'That doesn\u2019t look like a PDF.',1);return;}
    if(f.size>MAX_BYTES){setStatus(u.status,'File is over '+Math.round(MAX_BYTES/1024/1024)+' MB \u2014 too large for browser processing. Try splitting it first with the PDF Splitter.',1);return;}
    file=f;u.results.innerHTML='';u.results.classList.remove('show');
    $('#pteRun',panel).disabled=false;
    setStatus(u.status,'Ready \u2014 '+f.name+' ('+fmtBytes(f.size)+').');
  });

  function loadLib(cdn,glob){return _loadScript(cdn,glob).catch(function(){return _loadScript(cdn+'?r='+Date.now(),glob);});}
  /* Version-pinned URL — same fix applied to the other three engines
     this session after a real, confirmed stale-cache incident: a cache
     serving old-but-valid content returns a normal 200, which never
     triggers a catch-only retry. Bump PTE_ENGINE_V whenever
     pdftoexcel-engine.js's own version bumps. */
  var PTE_ENGINE_V='e89083c288';
  function loadEngine(){return _loadScript('/pdftoexcel-engine.js?v='+PTE_ENGINE_V,'PdfToExcelEngine').catch(function(){return _loadScript('/pdftoexcel-engine.js?v='+PTE_ENGINE_V+'&r='+Date.now(),'PdfToExcelEngine');});}

  async function openPdf(buf,password){
    return await pdfjsLib.getDocument({data:buf,password:password}).promise;
  }

  $('#pteRun',panel).onclick=async function(){
    if(!file||running)return;
    var signal={cancelled:false};running=signal;
    var runBtn=$('#pteRun',panel);runBtn.disabled=true;
    setStatus(u.status,'Reading PDF\u2026');
    if(window.trackEvent)window.trackEvent('tool_process_started',{});

    var buf;
    try{buf=await file.arrayBuffer();}
    catch(e){setStatus(u.status,'Could not read this file.',1);runBtn.disabled=false;running=null;return;}

    var pdf;
    try{
      pdf=await openPdf(buf,undefined);
    }catch(e){
      if(/password/i.test(e.message||e.name||'')){
        running=null;runBtn.disabled=false;
        return promptForPassword();
      }
      setStatus(u.status,'Could not open this PDF \u2014 it may be corrupted or not a valid PDF file.',1);
      runBtn.disabled=false;running=null;return;
    }
    await convert(pdf,signal);
  };

  function promptForPassword(){
    var st=u.status;st.className='status show';st.setAttribute('role','status');st.setAttribute('aria-live','polite');
    st.innerHTML='This PDF is password protected. <input type="password" id="ptePw" placeholder="Enter password" aria-label="PDF password" style="margin-left:8px;padding:5px 8px;border:1px solid var(--border-2);border-radius:8px;background:var(--bg-2);color:var(--text)"> <button class="btn btn-primary" id="ptePwGo" style="padding:5px 14px;font-size:12.5px;margin-left:6px">Unlock</button>';
    $('#ptePwGo',panel).onclick=async function(){
      var pw=$('#ptePw',panel).value;
      if(!pw){return;}
      var signal={cancelled:false};running=signal;
      $('#pteRun',panel).disabled=true;
      setStatus(st,'Trying password\u2026');
      var buf;
      try{buf=await file.arrayBuffer();}catch(e){setStatus(st,'Could not read this file.',1);running=null;$('#pteRun',panel).disabled=false;return;}
      var pdf;
      try{pdf=await openPdf(buf,pw);}
      catch(e){setStatus(st,'Wrong password \u2014 try again.',1);running=null;$('#pteRun',panel).disabled=false;return;}
      await convert(pdf,signal);
    };
  }

  async function convert(pdf,signal){
    var runBtn=$('#pteRun',panel);
    var _t0=performance.now();
    if(pdf.numPages>MAX_PAGES){
      setStatus(u.status,'This PDF has '+pdf.numPages+' pages \u2014 the maximum for browser conversion is '+MAX_PAGES+'. Try splitting it first with the PDF Splitter.',1);
      runBtn.disabled=false;running=null;return;
    }
    var st=u.status;st.className='status show';st.setAttribute('role','status');st.setAttribute('aria-live','polite');
    st.innerHTML='<div class="tp-progress-wrap" style="max-width:480px"><div class="tp-progress-stage" id="pteStage">Preparing\u2026</div><div class="tp-progress-track"><div class="tp-progress-fill" id="pteBar"></div></div><div class="tp-progress-pct" id="ptePct">0%</div><button class="btn btn-ghost" id="pteCancel" style="margin-top:10px">Cancel</button></div>';
    $('#pteCancel',panel).onclick=function(){signal.cancelled=true;};
    var stageEl=$('#pteStage',panel),barEl=$('#pteBar',panel),pctEl=$('#ptePct',panel);
    function prog(p,msg){var pct=Math.round(p*100);if(barEl)barEl.style.width=pct+'%';if(pctEl)pctEl.textContent=pct+'%';if(msg&&stageEl)stageEl.textContent=msg;}

    var engine;
    try{ prog(0.02,'Loading table-reconstruction engine'); engine=await loadEngine(); }
    catch(e){setStatus(st,'Could not load the conversion engine. Refresh and try again.',1);runBtn.disabled=false;running=null;return;}

    /* ── Pass 1: real analysis, not a fake spinner ─────────────────────
       Reads each page's actual text content once (cheap \u2014 no OCR, no
       rendering yet) so we can tell the user something true about the
       document \u2014 page count, which pages are scanned \u2014 before the
       heavier work starts. The textContent fetched here is reused in
       pass 2, so this doesn't cost a second fetch per page. */
    prog(0.04,'Reading PDF\u2026');
    var pageInfos=[];
    for(var pi=1;pi<=pdf.numPages;pi++){
      if(signal.cancelled){setStatus(st,'Cancelled.');runBtn.disabled=false;running=null;return;}
      prog(0.04+(pi/pdf.numPages)*0.10,'Analyzing page '+pi+' of '+pdf.numPages);
      var pg=await pdf.getPage(pi);
      var tc=await pg.getTextContent();
      pageInfos.push({page:pg,textContent:tc,scanned:engine.isScannedPage(tc)});
    }
    var scannedCount=pageInfos.filter(function(p){return p.scanned;}).length;
    st.innerHTML='<div style="max-width:480px;margin:0 auto;text-align:left;font-size:13px;color:var(--text-dim)">'+
      '<div style="margin-bottom:4px">\u2713 '+pdf.numPages+' page'+(pdf.numPages===1?'':'s')+' detected</div>'+
      '<div style="margin-bottom:4px">\u2713 '+(scannedCount?scannedCount+' page'+(scannedCount===1?'':'s')+' will use OCR (scanned)':'No OCR needed \u2014 all pages have real text')+'</div>'+
      '<div style="margin-bottom:10px" id="pteAnalysisTables">\u2713 Reconstructing tables\u2026</div>'+
      '<div class="tp-progress-track"><div class="tp-progress-fill" id="pteBar" style="width:14%"></div></div>'+
      '<div class="tp-progress-pct" id="ptePct" style="text-align:left">14%</div>'+
      '</div>';
    barEl=$('#pteBar',panel);pctEl=$('#ptePct',panel);

    /* ── Pass 2: real reconstruction, page by page ─────────────────────
       Uses reconstructPageBlocks (not the older single-grid
       reconstructTable) so a page with two genuinely separate tables
       gets two blocks instead of one misaligned grid. */
    var sens=SENS[sensKey]||SENS.balanced;
    var reconMode=$('#pteMode',panel).value||'smart';
    var pageClassifications=[];
    var pageBlocks=[]; /* [{pageNum, blocks:[{grid,fmt,merges}], ocr}] */
    var anyTableFound=false,scannedPagesUsed=0,warnings=[];

    for(var i=0;i<pageInfos.length;i++){
      if(signal.cancelled){setStatus(st,'Cancelled.');runBtn.disabled=false;running=null;return;}
      var pnum=i+1;
      prog(0.14+(i/pageInfos.length)*0.55,'Detecting tables \u2014 page '+pnum+' of '+pdf.numPages);
      var info=pageInfos[i], items;
      if(info.scanned){
        scannedPagesUsed++;
        try{ if(!window.Tesseract){ prog(0.14+(i/pageInfos.length)*0.55,'Loading OCR engine'); await loadLib(TESS_CDN,'Tesseract'); } }
        catch(e){ pageBlocks.push({pageNum:pnum,blocks:[{grid:[['(OCR engine failed to load \u2014 no text extracted for this scanned page)']],fmt:[[{}]],merges:[]}]}); warnings.push('Page '+pnum+': OCR engine failed to load.'); continue; }
        var renderScale=2;
        var rp=await renderPage(pdf,pnum,renderScale);
        var ocrResult;
        try{
          ocrResult=await Tesseract.recognize(rp.canvas,'eng',{logger:function(m){
            if(m.status==='recognizing text'&&!signal.cancelled){prog(0.14+(i/pageInfos.length)*0.55,'OCR page '+pnum+' \u2014 '+Math.round((m.progress||0)*100)+'%');}
          }});
        }catch(e){ pageBlocks.push({pageNum:pnum,blocks:[{grid:[['(OCR failed for this page)']],fmt:[[{}]],merges:[]}]}); warnings.push('Page '+pnum+': OCR failed.'); continue; }
        if(signal.cancelled){setStatus(st,'Cancelled.');runBtn.disabled=false;running=null;return;}
        var words=(ocrResult.data&&ocrResult.data.words)||[];
        items=engine.fromOcrWords(words,renderScale);
      }else{
        var realFontNames={};
        try{
          await info.page.getOperatorList(); /* triggers pdf.js's own font resource loading into page.commonObjs */
          var seenAliases={};
          info.textContent.items.forEach(function(it){seenAliases[it.fontName]=true;});
          Object.keys(seenAliases).forEach(function(alias){
            try{
              var fontObj=info.page.commonObjs.get(alias);
              /* Defensive: pdf.js's internal Font object shape isn't
                 identically documented across versions. Try the fields
                 most consistently reported to carry the real PostScript
                 name; if none are usable, this alias just gets no
                 bold/italic detection rather than a guess or a crash. */
              var realName=(fontObj&&(fontObj.name||fontObj.fallbackName||fontObj.loadedName))||'';
              if(realName)realFontNames[alias]=realName;
            }catch(e){/* object not resolved for this alias — leave it out, honest no-detection fallback */}
          });
        }catch(e){/* getOperatorList failed — proceed without real names rather than fail the whole page */}
        items=engine.fromPdfTextContent(info.textContent,info.page.getViewport({scale:1}).height,realFontNames);
      }
      var pageWidth=info.page.getViewport({scale:1}).width;
      var realBlocks, pageClassification=null;
      if(reconMode==='text'){
        /* Text Only: the simplest path — no grid, no classification, just
           reading-order lines joined into one block per page. Genuinely
           different processing, not a relabeled table dump. */
        var rows=engine.mergeWordRuns(engine.clusterRows(items,sens.yTolerance||3),'auto');
        var lines=rows.map(function(r){return r.items.map(function(it){return it.text;}).join(' ');});
        realBlocks=lines.length?[{grid:lines.map(function(l){return [l];}),fmt:lines.map(function(){return [{}];}),merges:[]}]:[];
      }else if(reconMode==='grid'){
        /* Editable Spreadsheet: always the table-grid path, regardless of
           what the page looks like — optimized for editing/formulas, not
           visual fidelity. This is the tool's original, pre-v3.0 behavior. */
        var gblocks=engine.reconstructPageBlocks(items,sens);
        realBlocks=gblocks.filter(function(b){return b.grid.length;});
      }else{
        /* smart / visual / tables all go through classification. */
        var smart=engine.reconstructSmart(items,pageWidth,sens);
        pageClassification=smart.classification;
        if(reconMode==='tables'){
          /* Tables Only: keep exactly the result groups classification
             actually called 'table'; genuinely skip everything else
             rather than showing it anyway under a different label. */
          realBlocks=(smart.classification.type==='table')?smart.results.filter(function(b){return b.grid.length;}):[];
        }else if(reconMode==='visual'){
          /* Preserve Visual Layout: always the paragraph-block path,
             even on pages classifyPage would call borderline-table —
             this mode's entire point is prioritizing a readable,
             unsplit reconstruction over grid precision. */
          var visRows=engine.mergeWordRuns(engine.clusterRows(items,sens.yTolerance||3),'auto');
          var visBlocks=engine.groupIntoParagraphBlocks(visRows,sens);
          var vg=engine.blocksToGrid(visBlocks);
          realBlocks=vg.grid.length?[vg]:[];
        }else{
          /* smart: exactly what classification recommended. */
          realBlocks=smart.results.filter(function(b){return b.grid.length;});
        }
      }
      if(realBlocks.length)anyTableFound=true;
      if(!realBlocks.length)warnings.push('Page '+pnum+': no '+(reconMode==='tables'?'table-like ':'')+'content found.');
      if(pageClassification)pageClassifications.push({pageNum:pnum,classification:pageClassification});
      pageBlocks.push({pageNum:pnum,blocks:realBlocks.length?realBlocks:[{grid:[],fmt:[],merges:[]}]});
    }

    if(!anyTableFound){
      setStatus(st,'No tabular data was found in this PDF. If this is a scanned document, image quality may be too low for OCR \u2014 try a higher-resolution scan.',1);
      runBtn.disabled=false;running=null;return;
    }

    /* ── Repeated header/footer detection across the whole document ─── */
    prog(0.72,'Checking for repeated headers and footers');
    var firstLast=pageBlocks.map(function(pb){
      var firstBlock=pb.blocks[0],lastBlock=pb.blocks[pb.blocks.length-1];
      var firstRow=(firstBlock&&firstBlock.grid[0])?firstBlock.grid[0].join(' '):'';
      var lastRow=(lastBlock&&lastBlock.grid.length)?lastBlock.grid[lastBlock.grid.length-1].join(' '):'';
      return {first:firstRow,last:lastRow};
    });
    var furniture=engine.detectRepeatedFurniture(firstLast);
    var furnitureExcluded=0;
    if(furniture.headers.length||furniture.footers.length){
      pageBlocks.forEach(function(pb){
        pb.blocks.forEach(function(b){
          if(b.grid.length&&furniture.headers.indexOf(b.grid[0].join(' '))!==-1){b.grid.shift();b.fmt.shift();furnitureExcluded++;}
          if(b.grid.length&&furniture.footers.indexOf(b.grid[b.grid.length-1].join(' '))!==-1){b.grid.pop();b.fmt.pop();furnitureExcluded++;}
        });
      });
      warnings.push('Excluded '+furnitureExcluded+' repeated header/footer row(s) found on multiple pages.');
    }

    /* ── Load the output library the user's format choice actually needs.
       CSV needs no spreadsheet library at all. Styled XLSX tries
       xlsx-js-style first (real bold/border writing); if that fails to
       load for any reason, falls back to the plain library and the
       quality report says so honestly \u2014 it does not silently ship an
       unstyled file while claiming formatting was preserved. */
    var outFmt=$('#pteFmt',panel).value;
    var XLSXLib=null,stylesActuallyApplied=false;
    if(outFmt!=='csv'){
      prog(0.78,'Loading spreadsheet engine');
      if(outFmt==='xlsx-styled'){
        try{ XLSXLib=await loadLib(XLSX_STYLED_CDN,'XLSX'); stylesActuallyApplied=true; }
        catch(e){
          warnings.push('Formatting engine failed to load \u2014 exported without bold/border styling.');
          try{ XLSXLib=await loadLib(XLSX_CDN,'XLSX'); }
          catch(e2){setStatus(st,'Could not load the spreadsheet engine. Refresh and try again.',1);runBtn.disabled=false;running=null;return;}
        }
      } else {
        try{ XLSXLib=await loadLib(XLSX_CDN,'XLSX'); }
        catch(e){setStatus(st,'Could not load the spreadsheet engine. Refresh and try again.',1);runBtn.disabled=false;running=null;return;}
      }
    }

    prog(0.88,'Reconstructing spreadsheet');
    var totalTables=0,totalMerges=0;
    pageBlocks.forEach(function(pb){pb.blocks.forEach(function(b){if(b.grid.length){totalTables++;totalMerges+=(b.merges||[]).length;}});});

    var wbBlob,outName,baseName=(file.name||'document').replace(/\.pdf$/i,'');

    if(outFmt==='csv'){
      /* CSV: one file, blocks/pages joined with a blank line \u2014 no
         formatting concept applies, so no library, no styling questions. */
      prog(0.95,'Generating CSV');
      var csvLines=[];
      pageBlocks.forEach(function(pb){
        pb.blocks.forEach(function(b){
          if(!b.grid.length)return;
          b.grid.forEach(function(row){csvLines.push(row.map(function(cell){
            var c=String(cell==null?'':cell);
            return /[",\n]/.test(c) ? '"'+c.replace(/"/g,'""')+'"' : c;
          }).join(','));});
          csvLines.push('');
        });
      });
      wbBlob=new Blob([csvLines.join('\n')],{type:'text/csv'});
      outName=baseName+'.csv';
    } else {
      var wb=XLSXLib.utils.book_new();
      pageBlocks.forEach(function(pb){
        var combinedGrid=[],combinedFmt=[],merges=[];
        pb.blocks.forEach(function(b,bi){
          if(!b.grid.length)return;
          if(combinedGrid.length){ combinedGrid.push([]); combinedFmt.push([]); } /* blank-row gap between separate tables on one page */
          var rowOffset=combinedGrid.length;
          b.grid.forEach(function(row,r){combinedGrid.push(row);combinedFmt.push(b.fmt[r]||[]);});
          (b.merges||[]).forEach(function(m){merges.push({row:m.row+rowOffset,fromCol:m.fromCol,toCol:m.toCol});});
        });
        if(!combinedGrid.length)combinedGrid=[['(No table detected on this page)']];
        var ws=XLSXLib.utils.aoa_to_sheet(combinedGrid.map(function(row){return row.map(function(cellText){
          var c=engine.classifyCell(cellText);return c.value;
        });}));
        combinedGrid.forEach(function(row,r){row.forEach(function(cellText,c){
          var cls=engine.classifyCell(cellText);
          var addr=XLSXLib.utils.encode_cell({r:r,c:c});
          var fmtCell=(combinedFmt[r]||[])[c]||{};
          var cellObj=ws[addr]||{t:'s',v:''};
          if(cls.type==='n'){cellObj={t:'n',v:cls.value};}
          if(stylesActuallyApplied&&(fmtCell.bold||fmtCell.italic)){
            cellObj.s={font:{bold:!!fmtCell.bold,italic:!!fmtCell.italic},border:{top:{style:'thin',color:{rgb:'DDDDDD'}},bottom:{style:'thin',color:{rgb:'DDDDDD'}},left:{style:'thin',color:{rgb:'DDDDDD'}},right:{style:'thin',color:{rgb:'DDDDDD'}}}};
          } else if(stylesActuallyApplied&&cellText){
            cellObj.s={border:{top:{style:'thin',color:{rgb:'EEEEEE'}},bottom:{style:'thin',color:{rgb:'EEEEEE'}},left:{style:'thin',color:{rgb:'EEEEEE'}},right:{style:'thin',color:{rgb:'EEEEEE'}}}};
          }
          ws[addr]=cellObj;
        });});
        merges.forEach(function(m){ws['!merges']=ws['!merges']||[];ws['!merges'].push({s:{r:m.row,c:m.fromCol},e:{r:m.row,c:m.toCol}});});
        var colCount=combinedGrid.reduce(function(mx,row){return Math.max(mx,row.length);},1);
        var widths=[];
        for(var c=0;c<colCount;c++){
          var maxLen=4;
          combinedGrid.forEach(function(row){if(row[c]&&String(row[c]).length>maxLen)maxLen=String(row[c]).length;});
          widths.push({wch:Math.min(40,maxLen+2)});
        }
        ws['!cols']=widths;
        var safeName=('Page '+pb.pageNum).slice(0,31).replace(/[\\/*?:\[\]]/g,'-');
        XLSXLib.utils.book_append_sheet(wb,ws,safeName);
      });

      prog(0.97,'Optimizing formatting');
      try{
        var wbArr=XLSXLib.write(wb,{bookType:'xlsx',type:'array'});
        wbBlob=new Blob([wbArr],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
      }catch(e){setStatus(st,'Failed to build the spreadsheet file: '+(e.message||e),1);runBtn.disabled=false;running=null;return;}
      outName=baseName+'.xlsx';
    }

    prog(1,'Preparing download');
    running=null;runBtn.disabled=false;
    var elapsed=Math.round((performance.now()-_t0)/100)/10;

    /* ── Document-type summary: honest and qualitative. No fabricated
       precision like "98% confidence" — this is rule-based structural
       analysis (see classifyPage's own comments), not a trained
       classifier, so it reports what it actually measured: which type
       most pages matched, how confident that call is (High/Medium/Low,
       based on how many signals agreed), and the real reasons why —
       shown to the user, not hidden behind an invented number. */
    var classificationSummaryHTML='';
    if(pageClassifications.length){
      var typeCounts={};
      pageClassifications.forEach(function(pc){typeCounts[pc.classification.type]=(typeCounts[pc.classification.type]||0)+1;});
      var majorityType=Object.keys(typeCounts).sort(function(a,b){return typeCounts[b]-typeCounts[a];})[0];
      var majorityEntry=pageClassifications.filter(function(pc){return pc.classification.type===majorityType;})[0];
      var typeLabels={card:'Short document / card-style layout',table:'Table-structured document',report:'Long-form / prose document',mixed:'Mixed layout (no single pattern dominated)'};
      var confLabels={high:'High',medium:'Medium',low:'Low'};
      var varied=Object.keys(typeCounts).length>1;
      classificationSummaryHTML='<div style="margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid var(--border)">'+
        '<div>Detected type: <b style="color:var(--text)">'+(typeLabels[majorityType]||majorityType)+'</b></div>'+
        '<div>Confidence: '+(confLabels[majorityEntry.classification.confidence]||majorityEntry.classification.confidence)+
          (varied?' (varied across pages \u2014 showing the majority)':'')+'</div>'+
        '<div style="font-size:12px;color:var(--text-faint);margin-top:4px">'+majorityEntry.classification.reasons.join(' ')+'</div>'+
      '</div>';
    }

    /* ── Quality report: real numbers only, no invented statistics ───── */
    u.results.classList.add('show');
    u.results.innerHTML=
      '<div style="max-width:460px;margin:0 auto 14px;padding:14px 16px;border:1px solid var(--border-2);border-radius:14px;background:var(--bg-2);font-size:13px;color:var(--text-dim)">'+
        '<div style="font-weight:700;color:var(--text);margin-bottom:8px">Conversion report</div>'+
        classificationSummaryHTML+
        '<div>Pages processed: '+pdf.numPages+'</div>'+
        '<div>Tables extracted: '+totalTables+'</div>'+
        '<div>Worksheets created: '+(outFmt==='csv'?'(single CSV file)':pageBlocks.length)+'</div>'+
        '<div>OCR used: '+(scannedPagesUsed?'Yes ('+scannedPagesUsed+' page'+(scannedPagesUsed===1?'':'s')+')':'No')+'</div>'+
        '<div>Formatting preserved: '+(outFmt==='csv'?'N/A (plain data format)':stylesActuallyApplied?'Yes':'No')+'</div>'+
        '<div>Merged cells recreated: '+totalMerges+'</div>'+
        (warnings.length?'<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border)"><b style="color:var(--text)">Notes</b><br>'+warnings.join('<br>')+'</div>':'')+
      '</div>'+
      '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">'+
        '<button class="btn btn-primary" id="pteDl">Download '+outName.split('.').pop().toUpperCase()+'</button>'+
        '<button class="btn btn-ghost" id="pteReset">Start over</button>'+
      '</div>';
    $('#pteDl',panel).onclick=function(){
      download(wbBlob,outName);
      if(window.trackEvent)window.trackEvent('tool_process_completed',{pages:pdf.numPages,tables:totalTables,ocr_used:!!scannedPagesUsed,formatting_preserved:stylesActuallyApplied,processing_time:elapsed});
      setStatus(st,'Saved '+outName+'.');
    };
    $('#pteReset',panel).onclick=function(){
      file=null;u.results.innerHTML='';u.results.classList.remove('show');
      u.drop.style.display='';$('#pteRun',panel).disabled=true;setStatus(u.status,'');
    };
    setStatus(st,'Converted '+pdf.numPages+' page(s), '+totalTables+' table(s) found.');
  }
};

/* ---------- Sign PDF ---------------------------------------------------
   UI and PDF writing live in signpdf-engine.js, fetched only on this page.
   It uses pdf-lib to write and PDF.js to display, and @cantoo/pdf-lib
   (loadPdfCrypto) for password-protected files. */
var SPE_V='2eb9cfc3bc';
INIT['sign-pdf']=function(panel){
  panel.innerHTML='<div class="status show">Loading the signing tool\u2026</div>';
  ensurePdfWorker();
  if(typeof PDFLib==='undefined'||!PDFLib.PDFDocument||typeof pdfjsLib==='undefined'||!pdfjsLib.getDocument){
    panel.innerHTML='<div class="status show err">The PDF libraries could not be loaded. Check your connection and reload the page.</div>';return;}
  _loadScript('/signpdf-engine.js?v='+SPE_V,'TarumakSignPdf').then(function(fn){
    if(!fn)throw new Error('missing');
    fn(panel,{PDFLib:PDFLib,pdfjsLib:pdfjsLib,loadPdfCrypto:loadPdfCrypto,ensurePdfWorker:ensurePdfWorker,download:download,fmtBytes:fmtBytes,dropzone:dropzone,UP:UP,accept:'application/pdf'});
  }).catch(function(){panel.innerHTML='<div class="status show err">The signing tool could not be loaded. Check your connection and reload the page.</div>';});
};

/* ---------- Add Page Numbers & Watermark to PDF ------------------------
   UI and PDF writing live in pagemark-engine.js, fetched only on this page.
   pdf-lib writes, PDF.js renders the live preview, @cantoo/pdf-lib
   (loadPdfCrypto) handles password-protected files. */
var PNW_V='a9ecc06fb8';
INIT['add-page-numbers-watermark-pdf']=function(panel){
  panel.innerHTML='<div class="status show">Loading the tool\u2026</div>';
  ensurePdfWorker();
  if(typeof PDFLib==='undefined'||!PDFLib.PDFDocument||typeof pdfjsLib==='undefined'||!pdfjsLib.getDocument){
    panel.innerHTML='<div class="status show err">The PDF libraries could not be loaded. Check your connection and reload the page.</div>';return;}
  _loadScript('/pagemark-engine.js?v='+PNW_V,'TarumakPageMark').then(function(fn){
    if(!fn)throw new Error('missing');
    fn(panel,{PDFLib:PDFLib,pdfjsLib:pdfjsLib,loadPdfCrypto:loadPdfCrypto,ensurePdfWorker:ensurePdfWorker,download:download,fmtBytes:fmtBytes,dropzone:dropzone,UP:UP,accept:'application/pdf'});
  }).catch(function(){panel.innerHTML='<div class="status show err">The tool could not be loaded. Check your connection and reload the page.</div>';});
};

/* ---------- Edit PDF (PDF Editor) ---------------------------------------
   UI lives in pdfeditor-engine.js and the content-stream text engine in
   pdfeditor-core.js, both fetched only on this page. pdf-lib writes,
   PDF.js renders, @cantoo/pdf-lib (loadPdfCrypto) opens protected files. */
var PDE_V='adc77b3b3b';
var PDC_V='cb8a9b8598';
INIT['edit-pdf']=function(panel){
  panel.innerHTML='<div class="status show">Loading the editor…</div>';
  ensurePdfWorker();
  if(typeof PDFLib==='undefined'||!PDFLib.PDFDocument||typeof pdfjsLib==='undefined'||!pdfjsLib.getDocument){
    panel.innerHTML='<div class="status show err">The PDF libraries could not be loaded. Check your connection and reload the page.</div>';return;}
  Promise.all([_loadScript('/pdfeditor-core.js?v='+PDC_V,'TarumakPdfCore'),_loadScript('/pdfeditor-engine.js?v='+PDE_V,'TarumakPdfEditor')]).then(function(r){
    if(!r[0]||!r[1])throw new Error('missing');
    r[1](panel,{PDFLib:PDFLib,pdfjsLib:pdfjsLib,core:r[0],loadPdfCrypto:loadPdfCrypto,ensurePdfWorker:ensurePdfWorker,download:download,fmtBytes:fmtBytes,dropzone:dropzone,UP:UP,toast:typeof toast==='function'?toast:null});
  }).catch(function(){panel.innerHTML='<div class="status show err">The editor could not be loaded. Check your connection and reload the page.</div>';});
};

/* ---------- Invoice Generator (PDF) ---------------------------------------
   Editor and preview live in invoice-engine.js, maths, layout and the PDF
   writer in invoice-core.js, both fetched only on this page. pdf-lib writes
   the PDF with embedded fonts; nothing is uploaded. */
var INV_V='256dc23db2';
var INC_V='7e16b0bc09';
INIT['invoice-generator']=function(panel){
  panel.innerHTML='<div class="status show">Loading the invoice generator…</div>';
  if(typeof PDFLib==='undefined'||!PDFLib.PDFDocument){
    panel.innerHTML='<div class="status show err">The PDF library could not be loaded. Check your connection and reload the page.</div>';return;}
  Promise.all([_loadScript('/invoice-core.js?v='+INC_V,'TarumakInvoiceCore'),_loadScript('/invoice-engine.js?v='+INV_V,'TarumakInvoice')]).then(function(r){
    if(!r[0]||!r[1])throw new Error('missing');
    r[1](panel,{PDFLib:PDFLib,core:r[0],download:download,toast:typeof toast==='function'?toast:null});
  }).catch(function(){panel.innerHTML='<div class="status show err">The invoice generator could not be loaded. Check your connection and reload the page.</div>';});
};

/* ---------- PDF to Word (DOCX) Converter ---------------------------------
   Layout analysis, OCR and the DOCX writer live in pdf2word-engine.js,
   fetched only on this page. PDF.js reads text, lines and images;
   Tesseract.js (loaded only when a scanned page needs it) does OCR. */
var P2W_V='eb59feb064';
INIT['pdf-to-word']=function(panel){
  panel.innerHTML='<div class="status show">Loading the tool\u2026</div>';
  ensurePdfWorker();
  if(typeof pdfjsLib==='undefined'||!pdfjsLib.getDocument){
    panel.innerHTML='<div class="status show err">The PDF library could not be loaded. Check your connection and reload the page.</div>';return;}
  _loadScript('/pdf2word-engine.js?v='+P2W_V,'TarumakPdfToWord').then(function(fn){
    if(!fn)throw new Error('missing');
    fn(panel,{pdfjsLib:pdfjsLib,ensurePdfWorker:ensurePdfWorker,loadScript:_loadScript,download:download,fmtBytes:fmtBytes,dropzone:dropzone,UP:UP,accept:'application/pdf'});
  }).catch(function(){panel.innerHTML='<div class="status show err">The tool could not be loaded. Check your connection and reload the page.</div>';});
};
