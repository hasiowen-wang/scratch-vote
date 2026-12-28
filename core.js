export const MAX_BYTES=10*1024*1024, CHUNK_BYTES=512*1024, PAGE_SIZE=6;
export function seat(v){let s=String(v).trim();if(!/^\d{1,6}$/.test(s)||Number(s)<1)throw Error('座號須為 1 至 999999 的整數');return String(Number(s))}
// ID 與 Firebase Authentication 的虛擬信箱一一對應，大小寫不區分。
export function normalizeLoginId(value){
 const id=String(value??'').trim().toLowerCase();
 if(!/^[a-z0-9][a-z0-9_-]{2,31}$/.test(id))throw Error('登入 ID 須為 3–32 字元，以英文字母或數字開頭，可含底線或連字號');
 return id;
}
export function studentEmail(value){return normalizeLoginId(value)+'@student.example.invalid'}
export function rosterEntry(number,account='',code=''){
 number=seat(number);account=String(account??'').trim();code=String(code??'').trim();
 if(account)account=normalizeLoginId(account);
 if(code&&(code.length<8||code.length>128||/[\x00-\x1f\x7f]/.test(code)||/^[=+\-@]/.test(code)))throw Error('座號 '+number+'：代碼須為 8–128 字元、不得含控制字元或以 = + - @ 開頭');
 return {number,account,code};
}
// CSV 支援雙引號與跳脫雙引號；Excel 複製貼上可用 TSV。
function splitRow(line,delimiter){
 const fields=[];let value='',quoted=false,closed=false;
 for(let i=0;i<line.length;i++){
   const c=line[i];
   if(quoted){if(c==='"'){if(line[i+1]==='"'){value+='"';i++}else{quoted=false;closed=true}}else value+=c;continue}
   if(c===delimiter){fields.push(value.trim());value='';closed=false;continue}
   if(closed){if(c===' ')continue;throw Error('CSV 引號後有不合法文字')}
   if(c==='"'){if(value.trim())throw Error('CSV 引號格式不正確');value='';quoted=true;continue}
   value+=c;
 }
 if(quoted)throw Error('CSV 引號未結束（不支援跨列欄位）');
 fields.push(value.trim());return fields;
}
export function parseRoster(raw){
 const lines=String(raw??'').replace(/^\uFEFF/,'').split(/\r\n|\n|\r/).filter(s=>s.trim());
 if(!lines.length)return [];
 const delimiter=lines[0].includes('\t')?'\t':',',seenSeats=new Set(),seenIds=new Set();
 const headerMap=new Map([['座號','number'],['number','number'],['seat','number'],['登入id','account'],['學生登入id','account'],['loginid','account'],['account','account'],['id','account'],['代碼','code'],['登入代碼','code'],['code','code'],['password','code']]);
 let headers=null;
 return lines.flatMap((line,i)=>{
   try{
     const fields=splitRow(line,delimiter);
     if(i===0&&headerMap.get(fields[0].toLowerCase().replace(/\s/g,''))==='number'){
       headers=fields.map(f=>headerMap.get(f.toLowerCase().replace(/\s/g,'')));
       if(headers.some(h=>!h)||new Set(headers).size!==headers.length)throw Error('標題請使用：座號,登入ID,代碼（或舊版：座號,代碼）');
       return [];
     }
     let entry;
     if(headers){if(fields.length>headers.length)throw Error('欄位數超過標題');const row=Object.fromEntries(headers.map((h,j)=>[h,fields[j]||'']));entry=rosterEntry(row.number,row.account,row.code);}
     else{if(fields.length>3)throw Error('每列最多三欄：座號,登入ID,代碼');entry=fields.length===3?rosterEntry(...fields):rosterEntry(fields[0],'',fields[1]);}
     if(seenSeats.has(entry.number))throw Error('重複座號：'+entry.number);
     if(entry.account&&seenIds.has(entry.account))throw Error('重複登入 ID：'+entry.account);
     seenSeats.add(entry.number);if(entry.account)seenIds.add(entry.account);return [entry];
   }catch(e){throw Error('第 '+(i+1)+' 列：'+e.message)}
 });
}
export function matchSeat(name,students){const m=name.replace(/\.sb3$/i,'').match(/^(\d+)(?:[ _-]+|$)/);if(!m)return '';return students.find(s=>Number(s.number)===Number(m[1]))?.id||'';}
export function csv(rows){return rows.map(r=>r.map(x=>{let s=String(x??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}).join(',')).join('\r\n')}
export function stats(students,works,votes){const tally=new Map();for(const b of votes)for(const id of b.choices)tally.set(id,(tally.get(id)||0)+1);let rank=0,last=-1;const ranking=works.filter(w=>w.ready).map(w=>({id:w.id,title:w.title,number:students.find(s=>s.id===w.studentId)?.number||'',votes:tally.get(w.id)||0})).sort((a,b)=>b.votes-a.votes||Number(a.number)-Number(b.number)||a.title.localeCompare(b.title)).map((w,i)=>{if(w.votes!==last){rank=i+1;last=w.votes}return {...w,rank}});return {ranking,totalStudents:students.length,voted:votes.length,unvoted:Math.max(0,students.length-votes.length),totalVotes:votes.reduce((n,v)=>n+v.choices.length,0)}}
