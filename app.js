import {firebaseConfig} from './firebase-config.js';
import {MAX_BYTES,CHUNK_BYTES,PAGE_SIZE,seat,parseRoster,rosterEntry,studentEmail,matchSeat,csv,stats} from './core.js?v=9.2';
const SDK='https://www.gstatic.com/firebasejs/13.5.1/';
const $=id=>document.getElementById(id);
const teacher=document.body.dataset.view==='teacher';
let app,auth,db,provisionAuth,F,A,D,user=null,member=null,cid='',cls=null,classes=[],students=[],works=[],votes=[],voted=false,selected=new Set(),page=0,busy=false,queue=[],codes=[],epoch=0,currentTab='manage';
const status=t=>$('status').textContent=t||'';
const fail=e=>status(authMessage(e));
function authMessage(e){const code=e?.code;const hints={'auth/invalid-credential':'電子郵件或密碼不符，請確認 Authentication 中已建立正確帳號。','auth/wrong-password':'密碼不符。','auth/user-not-found':'找不到登入帳號。','auth/email-already-in-use':'此登入 ID 已被使用（包含其他班級或舊帳號），請改用其他 ID。','auth/weak-password':'代碼不符合 Firebase 專案密碼政策。','auth/invalid-email':'電子郵件格式不符。','auth/operation-not-allowed':'Firebase Authentication 尚未啟用電子郵件／密碼登入。','auth/unauthorized-domain':'請確認 Firebase Authentication 授權網域包含本網站主機名稱。','auth/network-request-failed':'Firebase 網路連線失敗，請確認網路後重試。','permission-denied':'Firestore 權限不足。教師請確認 admins／教師 UID 文件的 enabled 為布林值 true，且已發布安全規則。'};return hints[code]||e?.message||String(e)}
const html=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const button=(text,fn,cls='ghost')=>{const b=html('button',text,cls);b.onclick=fn;return b};
const ref=(...p)=>D.doc(db,...p);
const col=(...p)=>D.collection(db,...p);
const get=async(...p)=>{const x=await D.getDocFromServer(ref(...p));return x.exists()?{id:x.id,...x.data()}:null};
const list=async(q)=>(await D.getDocsFromServer(q)).docs.map(x=>({id:x.id,...x.data()}));
const classRef=()=>ref('classes',cid);
const classCol=n=>col('classes',cid,n);
const save=(r,v)=>D.setDoc(r,v);
const change=(r,v)=>D.updateDoc(r,v);
const del=r=>D.deleteDoc(r);
function run(fn){return async(e)=>{e?.preventDefault?.();if(busy)return;busy=true;$('classes').disabled=true;try{await fn()}catch(err){fail(err)}finally{busy=false;$('classes').disabled=false;}}}
function displayTitle(t){$('eventTitle').textContent=t||'Scratch 作品展示與票選';document.title=(teacher?'教師端｜':'學生端｜')+$('eventTitle').textContent;$('titleInput').value=$('eventTitle').textContent}
async function loadTitle(){displayTitle((await get('publicSettings','main'))?.title)}
function download(name,data){const url=URL.createObjectURL(new Blob(['\uFEFF'+data],{type:'text/csv;charset=utf-8'}));const a=html('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function options(el,items,label){el.replaceChildren(...items.map(x=>{const o=html('option',label(x));o.value=x.id;return o}))}
function current(){if(!cls||cls.deleting)throw Error('請選擇可用班級');return cls}
function editable(){current();if(cls.open||votes.length)throw Error('請先結束投票、匯出統計並清除選票')}
async function freshEditable(){const c=await get('classes',cid),v=await list(classCol('votes'));if(!c||c.deleting||c.open||v.length)throw Error('班級投票狀態已變更，請更新資料')}
async function confirmClass(action){const c=current(),v=prompt(action+'\n請輸入完整班級名稱「'+c.name+'」確認：');return v===c.name}
function clearView(){stopPlayers();user=null;member=null;cid='';cls=null;classes=[];students=[];works=[];votes=[];queue=[];codes=[];clearRosterInputs();selected.clear();page=0;$('wall').replaceChildren();$('batchList').replaceChildren();$('codes').textContent='';$('downloadCodes').disabled=true;$('roster').value='';$('files').value='';$('login').hidden=false;$('admin').hidden=true;$('gallery').hidden=true;$('logout').hidden=true;}
async function boot(){
 $('loginTitle').textContent=teacher?'教師管理登入':'學生觀賞與票選登入';
 $('loginLabel').textContent=teacher?'教師電子郵件':'學生登入 ID';
 $('account').placeholder=teacher?'teacher@school.edu.tw':'教師發給的登入 ID';
 $('loginHint').textContent=teacher?'使用 Firebase Authentication 建立且已授權的教師帳號。':'使用教師發給的登入 ID（不分英文字母大小寫）及代碼，不需個人電子郵件。';
 const note=$('connectionNote'),loginBtn=$('loginBtn');
 if(!firebaseConfig?.apiKey||firebaseConfig.apiKey.startsWith('YOUR_')||!firebaseConfig.projectId||firebaseConfig.projectId==='YOUR_PROJECT_ID'){loginBtn.disabled=true;loginBtn.textContent='尚未設定 Firebase';note.textContent='請保留並確認 firebase-config.js 中已填入正確 Web SDK 設定。';return}
 try{[F,A,D]=await Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-auth.js'),import(SDK+'firebase-firestore.js')]);app=F.initializeApp(firebaseConfig);auth=A.getAuth(app);db=D.getFirestore(app);if(teacher)provisionAuth=A.getAuth(F.initializeApp(firebaseConfig,'student-provision'));await Promise.all([A.setPersistence(auth,A.inMemoryPersistence),...(teacher?[A.setPersistence(provisionAuth,A.inMemoryPersistence)]:[])])}catch(e){loginBtn.disabled=true;loginBtn.textContent='連線失敗';note.textContent='Firebase 初始化失敗：'+authMessage(e);return}
 loginBtn.disabled=false;loginBtn.textContent='登入';note.textContent='Firebase 初始化完成，請登入。';
 loadTitle().catch(e=>{if(!user)note.textContent='可以登入；活動名稱暫時無法讀取：'+authMessage(e);});
 $('loginForm').onsubmit=run(async()=>{const account=$('account').value.trim(),pwd=$('password').value;try{const cred=await A.signInWithEmailAndPassword(auth,teacher?account:studentEmail(account),pwd);user=cred.user;if(teacher){if((await get('admins',user.uid))?.enabled!==true)throw Error('此帳號未獲授權為教師：請由 Firebase 專案管理者在 admins 集合建立此教師 UID 文件，enabled 設為 boolean true。');await refreshAdmin()}else{member=await get('members',user.uid);if(!member)throw Error('登入 ID 已停用或尚未建立班級資料');cid=member.classId;await refreshStudent(false)}
 $('password').value='';$('login').hidden=true;$('admin').hidden=!teacher;$('gallery').hidden=teacher&&currentTab!=='projects';$('logout').hidden=false;status(teacher?'教師登入成功':'登入成功');if(!teacher||currentTab==='projects')renderGallery();}catch(e){await A.signOut(auth);clearView();throw e}});
}
$('logout').onclick=run(async()=>{if(auth)await A.signOut(auth);clearView();status('已登出')});
async function refreshAdmin(){
 const old=cid;classes=await list(col('classes'));classes.sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant'));options($('classes'),classes,c=>c.name+(c.deleting?'（刪除待完成）':c.open?'（投票中）':''));
 cid=classes.some(c=>c.id===old)?old:classes[0]?.id||'';$('classes').value=cid;if(old!==cid){clearRosterInputs();clearRosterResult();queue=[];page=0;$('files').value='';$('uploadStatus').textContent='';}
 cls=classes.find(c=>c.id===cid)||null;
 if(cid){[students,works,votes]=await Promise.all([list(classCol('students')),list(classCol('works')),list(classCol('votes'))]);students.sort((a,b)=>Number(a.number)-Number(b.number));}
 else{students=[];works=[];votes=[]}
 renderAdmin();if(currentTab==='projects'&&!$('admin').hidden)renderGallery();
}
function renderAdmin(){
 $('classInfo').textContent=cls?cls.name+'｜'+(cls.deleting?'刪除待完成':cls.open?'投票中':'投票已關閉')+'｜'+students.length+' 人':'請新增班級';
 const blocked=!cls||cls.deleting;
 const rosterBlocked=blocked||cls?.open;
 for(const id of ['openVote','closeVote','exportVotes','clearVotes','upload','deleteAll'])$(id).disabled=blocked;
 $('deleteClass').disabled=!cls||cls.open;
 for(const id of ['addStudent','importRoster','singleNumber','singleAccount','singleCode','roster','rosterFile','resetExisting'])$(id).disabled=rosterBlocked;
 $('openVote').disabled=blocked||cls?.open||!works.some(w=>w.ready)||works.some(w=>!w.ready);
 $('closeVote').disabled=blocked||!cls?.open;
 $('clearVotes').disabled=blocked||cls?.open||!votes.length;
 $('upload').disabled=blocked||cls?.open||!!votes.length;
 $('deleteAll').disabled=blocked||cls?.open||!!votes.length||!works.length;
 $('rosterRows').replaceChildren(...students.map(s=>{const tr=html('tr'),manage=html('td');const edit=button('換發帳號',()=>{if(busy)return;$('singleNumber').value=s.number;$('singleAccount').value='';$('singleCode').value='';$('resetExisting').checked=true;$('singleAccount').focus()});edit.disabled=rosterBlocked;manage.append(edit);tr.append(html('td',s.number),html('td',s.account),manage);return tr}));
 drawQueue();drawWorks();drawStats();
}
function drawWorks(){const t=html('table'),head=html('tr');for(const x of ['座號','作品名稱','狀態','管理'])head.append(html('th',x));const th=html('thead');th.append(head);t.append(th);const tb=html('tbody');for(const w of works){const r=html('tr'),controls=html('td'),rename=button('改名',run(async()=>{editable();const n=prompt('作品新名稱',w.title);if(n===null)return;await freshEditable();await change(ref('classes',cid,'works',w.id),{title:validText(n)});await refreshAdmin()})),remove=button('刪除',run(async()=>{editable();if(!confirm('刪除「'+w.title+'」？'))return;await freshEditable();await removeWork(cid,w.id);await refreshAdmin()}),'danger');rename.disabled=remove.disabled=!cls||cls.deleting||cls.open||!!votes.length;controls.append(rename,remove);r.append(html('td',students.find(s=>s.id===w.studentId)?.number||'—'),html('td',w.title),html('td',w.ready?'可展示':'上傳未完成／待清理'),controls);tb.append(r)}t.append(tb);$('workList').replaceChildren(t)}
function drawStats(){const x=stats(students,works,votes);const metrics=[['學生人數',x.totalStudents],['已投票',x.voted],['未投票',x.unvoted],['總票數',x.totalVotes],['投票完成率',x.totalStudents?(x.voted/x.totalStudents*100).toFixed(1)+'%':'0%']];$('statsCards').replaceChildren(...metrics.map(([n,v])=>{const d=html('div',null,'metric');d.append(html('span',n),html('strong',v));return d}));$('rankChart').replaceChildren(...x.ranking.map(r=>{const d=html('div',null,'rankrow'),track=html('div',null,'track'),fill=html('div',null,'fill');fill.style.width=(x.ranking[0]?.votes?100*r.votes/x.ranking[0].votes:0)+'%';track.append(fill);d.append(html('div',r.rank+' 名｜座號 '+r.number+'｜'+r.title+'｜'+r.votes+' 票'),track);return d}))}
function validText(v){v=String(v).trim();if(!v||v.length>80||/[\x00-\x1f\x7f]/.test(v))throw Error('請輸入 1 至 80 字的單行名稱');return v}
$('classes').onchange=run(async()=>{cid=$('classes').value;clearRosterInputs();clearRosterResult();queue=[];page=0;$('files').value='';await refreshAdmin()});
$('refresh').onclick=run(async()=>{await refreshAdmin();await loadTitle();status('已更新')});
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{if(busy)return;currentTab=b.dataset.tab;for(const t of document.querySelectorAll('.tab'))t.hidden=t.id!==currentTab;for(const x of document.querySelectorAll('[data-tab]'))x.classList.toggle('active',x===b);$('gallery').hidden=currentTab!=='projects';if(currentTab==='projects')renderGallery();else stopPlayers()};
document.querySelector('[data-tab="manage"]').classList.add('active');
$('addClass').onclick=run(async()=>{const name=validText($('className').value);const all=await list(col('classes'));if(all.some(x=>x.name===name))throw Error('班級名稱已存在');const r=D.doc(col('classes'));await save(r,{name,open:false,round:1,deleting:false});cid=r.id;$('className').value='';await refreshAdmin();status('已新增班級')});
function clearRosterInputs(){for(const id of ['singleNumber','singleAccount','singleCode','roster','rosterFile'])$(id).value='';$('resetExisting').checked=false}
function clearRosterResult(){codes=[];$('codes').textContent='';$('downloadCodes').disabled=true}
$('rosterFile').onchange=async()=>{const f=$('rosterFile').files[0],target=cid;if(!f||busy)return;try{const value=await f.text();if(cid===target&&!busy&&$('rosterFile').files[0]===f)$('roster').value=value}catch(e){fail(e)}};
function randomCode(){return crypto.randomUUID().replace(/-/g,'').slice(0,20)}
async function provision(classId,entry,old){
 const account=entry.account||randomCode(),code=entry.code||randomCode(),sid=entry.number;
 if(old&&String(old.account).toLowerCase()===account)throw Error('換發帳號必須指定新的登入 ID（或留空自動產生）');
 let cred;
 try{
   // 使用獨立 Auth 實例，不會登出目前教師。
   cred=await A.createUserWithEmailAndPassword(provisionAuth,studentEmail(account),code);
   const sr=ref('classes',classId,'students',sid);
   // 交易內再次驗證班級與舊帳號，避免匯入期間被其他教師更新。
   await D.runTransaction(db,async tx=>{
     const cl=await tx.get(ref('classes',classId)),record=await tx.get(sr);
     if(!cl.exists()||cl.data().deleting||cl.data().open)throw Error('請先結束投票再變更學生帳號');
     const live=record.exists()?record.data():null;
     if((live?.uid||null)!==(old?.uid||null))throw Error('此座號資料已變更，請更新後重試');
     if(old?.uid)tx.delete(ref('members',old.uid));
     tx.set(ref('members',cred.user.uid),{classId,studentId:sid,number:entry.number});
     tx.set(sr,{number:entry.number,account,uid:cred.user.uid});
   });
   return {number:entry.number,account,code};
 }catch(e){
   if(cred){try{const s=await get('classes',classId,'students',entry.number);if(s?.uid===cred.user.uid)return {number:entry.number,account,code};await A.deleteUser(cred.user)}catch{/* 若無法判定資料庫狀態，不冒險刪除有效帳號 */}}
   throw e;
 }finally{await A.signOut(provisionAuth).catch(()=>{})}
}
async function importEntries(entries){
 const c=current(),target=cid;
 if(!entries.length||entries.length>100)throw Error('每批限 1 至 100 人');
 const live=await get('classes',target);if(!live||live.deleting||live.open)throw Error('請先結束投票再變更學生帳號');
 const update=$('resetExisting').checked;
 if(!confirm('建立／換發 '+entries.length+' 筆學生帳號至「'+c.name+'」？'+(update?'\n同座號換發時，舊帳號將失去班級存取權，作品及選票保留。':'')))return false;
 clearRosterResult();
 let errors=[];
 for(const id of ['addStudent','importRoster','singleNumber','singleAccount','singleCode','roster','rosterFile','resetExisting'])$(id).disabled=true;
 try{
   for(const [i,x] of entries.entries()){
     try{const old=await get('classes',target,'students',x.number);if(old&&!update)throw Error('座號已存在；若需換發，請勾選更新既有學生');codes.push(await provision(target,x,old))}
     catch(e){errors.push('座號 '+x.number+'：'+authMessage(e))}
     $('codes').textContent=codes.map(x=>x.number+' | '+x.account+' | '+x.code).join('\n')+(errors.length?'\n\n失敗：\n'+errors.join('\n'):'');
     $('downloadCodes').disabled=!codes.length;
     status('處理中 '+(i+1)+' / '+entries.length);
   }
 }finally{await refreshAdmin()}
 status('成功 '+codes.length+' 筆，失敗 '+errors.length+' 筆。'+(codes.length?'請立即下載登入資料並個別發放。':'請依失敗原因修正後重試。'));
 return errors.length===0;
}
$('addStudent').onclick=run(async()=>{
 const entry=rosterEntry($('singleNumber').value,$('singleAccount').value,$('singleCode').value);
 if(await importEntries([entry])){for(const id of ['singleNumber','singleAccount','singleCode'])$(id).value='';$('resetExisting').checked=false;}
});
$('importRoster').onclick=run(async()=>{if(await importEntries(parseRoster($('roster').value))){$('roster').value='';$('rosterFile').value='';$('resetExisting').checked=false;}});
$('downloadCodes').onclick=()=>{if(codes.length)download('學生登入資料.csv',csv([['座號','登入ID','代碼'],...codes.map(x=>[x.number,x.account,x.code])]))};
$('downloadTemplate').onclick=()=>download('學生登入名單範例.csv',csv([['座號','登入ID','代碼'],['1','501-01','Tree7sun!'],['2','501-02','Star9moon!'],['3','','']]));
$('saveTitle').onclick=run(async()=>{const title=validText($('titleInput').value);await save(ref('publicSettings','main'),{title});displayTitle(title);status('票選名稱已更新')});
$('changePassword').onclick=run(async()=>{const old=$('oldPassword').value,n=$('newPassword').value;if(n.length<12||n!==$('confirmPassword').value)throw Error('新密碼須至少12字元且兩次相同');await A.reauthenticateWithCredential(user,A.EmailAuthProvider.credential(user.email,old));await A.updatePassword(user,n);for(const id of ['oldPassword','newPassword','confirmPassword'])$(id).value='';status('教師密碼已更新')});
$('files').onchange=()=>{if(busy)return;queue=[...$('files').files].map(file=>({file,sid:matchSeat(file.name,students),title:file.name.replace(/\.sb3$/i,''),message:'待上傳',done:false}));drawQueue()};
function drawQueue(){const box=$('batchList');box.replaceChildren();for(const x of queue){const row=html('div',null,'batchrow'),sel=html('select'),title=html('input'),msg=html('span',x.message);options(sel,[{id:'',number:'請選擇座號'},...students],s=>s.id?'座號 '+s.number:s.number);sel.value=x.sid;sel.onchange=()=>x.sid=sel.value;title.value=x.title;title.oninput=()=>x.title=title.value;title.disabled=sel.disabled=!!x.done;row.append(html('span',x.file.name),sel,title,msg);box.append(row)}}
async function uploadOne(x){const data=new Uint8Array(await x.file.arrayBuffer());if(data.length<4||data[0]!==80||data[1]!==75||data[2]!==3||data[3]!==4)throw Error('檔案不是有效的 SB3 ZIP 開頭');const w=D.doc(classCol('works')),count=Math.ceil(data.length/CHUNK_BYTES);await save(w,{studentId:x.sid,title:validText(x.title),ready:false,byteLength:data.length,count});try{for(let i=0;i<count;i+=10){const b=D.writeBatch(db);for(let j=i;j<Math.min(i+10,count);j++)b.set(D.doc(w,'chunks',String(j).padStart(4,'0')),{index:j,bytes:D.Bytes.fromUint8Array(data.slice(j*CHUNK_BYTES,(j+1)*CHUNK_BYTES))});await b.commit()}await change(w,{ready:true});return w.id}catch(e){try{await removeWork(cid,w.id)}catch{}throw e}}
$('upload').onclick=run(async()=>{editable();await freshEditable();const pending=queue.filter(x=>!x.done);if(!pending.length)throw Error('請先選擇作品');for(const x of pending){if(!students.some(s=>s.id===x.sid)||!x.file.name.toLowerCase().endsWith('.sb3')||x.file.size<4||x.file.size>MAX_BYTES)throw Error('請檢查作者、檔案格式與大小：'+x.file.name);validText(x.title)}if(!confirm('上傳 '+pending.length+' 件作品至 '+cls.name+'？'))return;let ok=0;$('files').disabled=true;const jobs=pending.map(x=>({...x,original:x}));try{for(const x of jobs){try{await freshEditable();await uploadOne(x);x.original.done=true;x.original.message='成功';ok++}catch(e){x.original.message='失敗：'+e.message}drawQueue();$('uploadStatus').textContent='已成功 '+ok+' / '+pending.length}await refreshAdmin()}finally{$('files').disabled=false;$('uploadStatus').textContent='成功 '+ok+' 件，失敗 '+(pending.length-ok)+' 件；可修正後重試。'}});
async function deleteDocs(q){const docs=await D.getDocsFromServer(q);for(let i=0;i<docs.docs.length;i+=400){const b=D.writeBatch(db);for(const x of docs.docs.slice(i,i+400))b.delete(x.ref);await b.commit()}}
async function removeWork(classId,wid){const w=ref('classes',classId,'works',wid);await change(w,{ready:false});await deleteDocs(col('classes',classId,'works',wid,'chunks'));await del(w)}
$('deleteAll').onclick=run(async()=>{editable();await freshEditable();if(!works.length)return;if(!await confirmClass('刪除本班所有 '+works.length+' 件作品及分段檔案？不可從本系統復原。'))return;const now=await list(classCol('works'));if(now.map(w=>w.id).sort().join(',')!==works.map(w=>w.id).sort().join(','))throw Error('作品清單已變更，請先更新');stopPlayers();let done=0;for(const w of now){try{await freshEditable();await removeWork(cid,w.id);done++}catch(e){status('刪除中斷，已移除 '+done+' 件；'+e.message);await refreshAdmin();return}}queue=[];$('files').value='';await refreshAdmin();status('已刪除 '+done+' 件作品，班級與學生帳號保留')});
$('openVote').onclick=run(async()=>{current();if(!works.some(w=>w.ready)||works.some(w=>!w.ready))throw Error('請先完成作品上傳或清理失敗作品');await change(classRef(),{open:true});await refreshAdmin();status('已開啟投票')});
$('closeVote').onclick=run(async()=>{current();await change(classRef(),{open:false});await refreshAdmin();status('已結束投票')});
$('exportVotes').onclick=()=>{if(!cls)return;const x=stats(students,works,votes);download('票選統計.csv',csv([['班級','名次','座號','作品','票數'],...x.ranking.map(w=>[cls.name,w.rank,w.number,w.title,w.votes])]))};
$('clearVotes').onclick=run(async()=>{current();const c=await get('classes',cid);if(c.open)throw Error('請先結束投票');const currentVotes=await list(classCol('votes'));if(currentVotes.length!==votes.length)throw Error('資料已變更，請更新統計');if(!await confirmClass('永久清除本班 '+votes.length+' 筆選票？請先匯出統計。'))return;await deleteDocs(classCol('votes'));await change(classRef(),{round:c.round+1});await refreshAdmin();status('選票已清除；班級維持關閉，重新開啟後可投票')});
$('deleteClass').onclick=run(async()=>{if(!cls)throw Error('請選擇班級');const c=await get('classes',cid);if(c.open)throw Error('請先結束投票');if(prompt('將移除 '+cls.name+' 的學生登入權限、作品與選票，不可復原。\n輸入完整班級名稱確認：')!==cls.name)return;const target=cid;await change(ref('classes',target),{open:false,deleting:true});stopPlayers();try{for(const w of await list(col('classes',target,'works')))await removeWork(target,w.id);await deleteDocs(col('classes',target,'votes'));for(const s of await list(col('classes',target,'students'))){const b=D.writeBatch(db);b.delete(ref('members',s.uid));b.delete(ref('classes',target,'students',s.id));await b.commit()}await del(ref('classes',target));cid='';queue=[];clearRosterInputs();clearRosterResult();await refreshAdmin();status('班級已刪除，原學生登入權限已撤銷。Authentication 中的舊帳號可由專案管理員清理。')}catch(e){await refreshAdmin();throw Error('班級已停止使用；刪除未完成，請重試：'+e.message)}});
async function refreshStudent(render=true){const m=await get('members',user.uid);if(!m||m.classId!==cid)throw Error('學生登入權限已變更，請重新登入');member=m;const before=cls?.round;cls=await get('classes',cid);if(!cls||cls.deleting)throw Error('班級已停用');works=await list(D.query(classCol('works'),D.where('ready','==',true)));const ballot=await get('classes',cid,'votes',member.studentId);voted=!!ballot;const allowed=new Set(works.filter(w=>w.studentId!==member.studentId).map(w=>w.id));selected=new Set([...selected].filter(id=>allowed.has(id)));if(voted||!cls.open||(before!=null&&before!==cls.round))selected.clear();if(render)renderGallery()}
$('refreshGallery').onclick=run(async()=>{if(teacher)await refreshAdmin();else await refreshStudent();await loadTitle();status('作品清單已更新')});
function galleryWorks(){return works.filter(w=>w.ready).sort((a,b)=>Number(a.studentId)-Number(b.studentId)||a.title.localeCompare(b.title))}
function stopPlayers(){epoch++;for(const s of document.querySelectorAll('.stage')){s.replaceChildren(html('span','動畫已停止'))}}
async function loadBytes(classId,w){const chunks=await list(col('classes',classId,'works',w.id,'chunks'));chunks.sort((a,b)=>a.index-b.index);if(chunks.length!==w.count||!Number.isInteger(w.byteLength)||w.byteLength>MAX_BYTES)throw Error('作品資料不完整');const out=new Uint8Array(w.byteLength);let offset=0;for(let i=0;i<chunks.length;i++){if(chunks[i].index!==i)throw Error('作品分段缺失');const b=chunks[i].bytes.toUint8Array();out.set(b,offset);offset+=b.length}if(offset!==out.length)throw Error('作品大小不符');return out.buffer}
async function playPage(){stopPlayers();const g=epoch,classId=cid;for(const s of document.querySelectorAll('.stage')){if(g!==epoch)return;const w=works.find(w=>w.id===s.dataset.id);try{s.textContent='正在讀取作品…';const bytes=await loadBytes(classId,w);if(g!==epoch)return;const frame=html('iframe');frame.title=w.title;frame.setAttribute('sandbox','allow-scripts');frame.src='./player.html';frame.onload=()=>{if(g===epoch&&frame.isConnected)frame.contentWindow.postMessage({type:'LOAD',bytes},'*',[bytes])};s.replaceChildren(frame)}catch(e){if(g===epoch)s.textContent='作品載入失敗：'+e.message}}}
function updateSelection(){const eligible=!teacher&&cls?.open&&!voted;$('selectedCount').textContent=teacher?'':'已選 '+selected.size+' / 3';$('submitVote').hidden=!eligible;$('submitVote').disabled=!selected.size;for(const b of document.querySelectorAll('[data-choose]')){const id=b.dataset.choose,chosen=selected.has(id);b.textContent=chosen?'♥ 已選擇':'♡ 選擇作品';b.disabled=!eligible||(!chosen&&selected.size>=3);b.closest('.work').classList.toggle('chosen',chosen)}}
function renderGallery(){stopPlayers();const all=galleryWorks();page=Math.max(0,Math.min(page,Math.ceil(all.length/PAGE_SIZE)-1));$('page').textContent=(page+1)+' / '+Math.max(1,Math.ceil(all.length/PAGE_SIZE));$('prev').disabled=page<=0;$('next').disabled=(page+1)*PAGE_SIZE>=all.length;$('galleryTitle').textContent=(cls?.name||'')+'｜作品展示';$('voteState').textContent=teacher?'教師預覽 · '+all.length+' 件作品':(voted?'已完成投票':cls?.open?'投票開放：選擇 1 至 3 件，送出後不能修改':'目前未開放投票')+'｜座號 '+(member?.number||'');$('wall').replaceChildren();for(const w of all.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE)){const a=html('article',null,'work'),s=html('div','等待播放','stage');s.dataset.id=w.id;const actions=html('div',null,'inline');actions.append(button('放大',()=>a.requestFullscreen?.().catch(fail)));if(!teacher){if(w.studentId===member.studentId)actions.append(html('span','自己的作品'));else{const b=button('選擇作品',()=>{if(selected.has(w.id))selected.delete(w.id);else if(selected.size<3)selected.add(w.id);updateSelection()},'');b.dataset.choose=w.id;actions.append(b)}}a.append(s,html('h3',w.title),actions);$('wall').append(a)}if(!all.length)$('wall').append(html('p','本班目前沒有可展示作品','muted'));updateSelection();if(all.length)playPage()}
$('prev').onclick=()=>{if(!busy){page--;renderGallery()}};$('next').onclick=()=>{if(!busy){page++;renderGallery()}};$('play').onclick=()=>{if(!busy)playPage()};$('stop').onclick=stopPlayers;$('cols').onchange=()=>{$('wall').style.setProperty('--cols',$('cols').value)};
$('submitVote').onclick=run(async()=>{if(teacher||!cls?.open||voted||!selected.size)return;const ids=[...selected],round=cls.round;if(!confirm('確定送出 '+ids.length+' 票？送出後不可修改。'))return;try{await save(ref('classes',cid,'votes',member.studentId),{choices:ids,round,createdAt:D.serverTimestamp()});selected.clear();await refreshStudent();status('投票成功！')}catch(e){await refreshStudent();if(voted)status('已完成投票，不能再次送出');else throw Error('投票未成功，請確認活動狀態並重試：'+e.message)}});
await boot();
