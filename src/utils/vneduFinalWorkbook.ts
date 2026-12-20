// GRADE-SUMMARY-02: prepare a read-only preview from the exported vnEdu grid.
// The existing final-result validator and transactional writer remain authoritative.
import { extractVerifiedLinkEntry, normalizeNameForCompare, parseFinalResultGrid, type VneduMergeSpan, type VneduSemester, type VneduVerifiedLinkStore } from './vneduScoreImport';
import type { ClassConfig, StudentRecord, SubjectScoreRecord } from '../types/gvcn';

export type FinalLinkCandidate = { vneduCode: string; studentId: string; studentName: string };
type Scope = Pick<ClassConfig,'schoolName'|'className'|'schoolYear'>;
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\b(hoc|giua|cuoi) ki\b/g,'$1 ky');
const codeKey=(s:string)=>s.trim().toUpperCase();
const codeValid=(s:string)=>/^[A-Z0-9_-]{1,64}$/.test(s);
const codeHeaders=['ma hs','ma hoc sinh','mahs','ma vnedu','ma hs vnedu','ma hoc sinh vnedu','ma moet','ma dinh danh','ma dinh danh hoc sinh','ma hoc sinh bo gd dt'];
const nameHeaders=['ho va ten','ho ten','ho ten hoc sinh','ho va ten hoc sinh','ho ten hs','ho va ten hs'];
const lastHeaders=['ho va dem','ho dem','ho lot'];
const firstHeaders=['ten','ten hs','ten hoc sinh'];
const metadata=['stt','so thu tu','tt','ngay sinh','gioi tinh','lop','ma lop','nam sinh','ghi chu','nhan xet','ket qua hoc tap','ket qua ren luyen','hoc luc','hanh kiem','danh hieu','khen thuong','so buoi nghi','vang','so ngay nghi','nghi co phep','nghi khong phep','xep loai','xl','kqht','kqrl'];
const aliasGroups: Record<string,string[]> = {
  'toan':['toan hoc'], 'ngu van':['van'], 'ngoai ngu':['tieng anh','ngoai ngu 1','nn','anh','anh van'],
  'lich su':['su'], 'dia li':['dia ly','dia'], 'vat li':['vat ly','ly','li'], 'hoa hoc':['hoa'], 'sinh hoc':['sinh'],
  'giao duc quoc phong va an ninh':['gdqp an','gd qp an','gdqp an ninh','gdqpan','gdqp','quoc phong an ninh'],
  'giao duc kinh te va phap luat':['gdkt pl','gd kt pl','gdktpl','gdk t pl','kinh te phap luat','giao duc kinh te phap luat'],
  'giao duc the chat':['gdtc','the duc','the chat'], 'hoat dong trai nghiem huong nghiep':['hdtn hn','hdtnhn','hdtn','trai nghiem huong nghiep','hoat dong trai nghiem va huong nghiep'],
  'noi dung giao duc dia phuong':['ndgddp','gddp','gd dia phuong','giao duc dia phuong'], 'mi thuat':['my thuat'], 'giao duc cong dan':['gdcd'],
};
const periodOf=(s:string):VneduSemester|null=>{
  if(/\b(ca nam|cn|dtbcn)\b/.test(s))return 'Cả năm';
  if(/\b(hoc ky ii|hoc ky 2|hk ii|hk 2|hkii|hk2|dtbhk2|dtbhkii)\b/.test(s))return 'Học kỳ II';
  if(/\b(hoc ky i|hoc ky 1|hk i|hk 1|hki|hk1|dtbhk1|dtbhki)\b/.test(s))return 'Học kỳ I';
  return null;
};
const detailLabel=(s:string)=>/\b(tx\s*\d*|gk|ck|kt tx|kt gk|kt ck|thuong xuyen|giua ky|cuoi ky|diem thi|nhan xet)\b/.test(s);
const finalLabel=(s:string)=>/\b(dtb\w*|diem trung binh|trung binh|tbm|tong ket|ket qua|danh gia|dat chua dat|tb)\b/.test(s) || !!periodOf(s);
const stripFinal=(s:string)=>s.replace(/\b(dtbcn|dtbhkii|dtbhki|dtbhk2|dtbhk1|dtbhk|dtb hk|dtb|diem trung binh mon|diem trung binh|trung binh mon|trung binh|tbm|tong ket|ket qua|danh gia|dat chua dat|tb|hoc ky ii|hoc ky i|hoc ky 2|hoc ky 1|hk ii|hk i|hk 2|hk 1|hkii|hki|hk2|hk1|ca nam|cn|mon)\b/g,' ').replace(/\s+/g,' ').trim();
const sameName=(a:string,b:string)=>normalizeNameForCompare(a)===normalizeNameForCompare(b);
export function previewFinalWorkbook(matrix:string[][], merges:VneduMergeSpan[], subjects:readonly string[], students:StudentRecord[], scores:Record<string,SubjectScoreRecord>, semester:VneduSemester, slug:(s:string)=>string, links:VneduVerifiedLinkStore, scope:Scope, resolutions:Record<string,string>={}, mode:'results'|'links'='results'){
  const linksOnly=mode==='links';
  const errors:string[]=[], mappings:{column:number;label:string;subject:string}[]=[], pending:{code:string;name:string;row:number;candidates:StudentRecord[]}[]=[], candidates:FinalLinkCandidate[]=[];
  let matchedCount=0;
  const result=(entries:ReturnType<typeof parseFinalResultGrid>['entries']=[],grid='')=>({entries,errors,mappings,pending,candidates,grid,matchedCount});
  if(!matrix.length||matrix.length>3000||matrix.some(r=>r.length>300)){errors.push('Tệp trống hoặc vượt giới hạn 3.000 dòng / 300 cột.');return result();}
  const width=Math.max(...matrix.map(r=>r.length));
  const at=(r:number,c:number)=>String(matrix[r]?.[c]??'').trim();
  const headerAt=(r:number,c:number)=>at(r,c)||merges.find(m=>m.sr<=r&&m.er>=r&&m.sc<=c&&m.ec>=c)?.text||'';
  const identity=(r:number)=>{const h=Array.from({length:width},(_,c)=>norm(headerAt(r,c)));return {code:h.map((s,i)=>codeHeaders.includes(s)?i:-1).filter(i=>i>=0),full:h.map((s,i)=>nameHeaders.includes(s)?i:-1).filter(i=>i>=0),last:h.map((s,i)=>lastHeaders.includes(s)?i:-1).filter(i=>i>=0),first:h.map((s,i)=>firstHeaders.includes(s)?i:-1).filter(i=>i>=0)};};
  const header=matrix.slice(0,40).findIndex((_,r)=>{const i=identity(r);return i.code.length>0&&(i.full.length>0||(i.last.length>0&&i.first.length>0));});
  if(header<0){errors.push('Không tìm thấy hàng tiêu đề Mã HS và Họ tên (hoặc Họ đệm + Tên). Chọn đúng sheet bảng tổng hợp vnEdu.');return result();}
  const titlePeriods=new Set(matrix.slice(0,header).flatMap(row=>row.map(v=>periodOf(norm(v))).filter(Boolean)));
  if(!linksOnly&&titlePeriods.size===1&&!titlePeriods.has(semester)){errors.push(`Tiêu đề tệp ghi ${[...titlePeriods][0]}, không đúng kỳ đang chọn ${semester}.`);return result();}
  const ids=identity(header);
  if(ids.code.length!==1||ids.full.length>1||ids.last.length>1||ids.first.length>1||(ids.full.length&& (ids.last.length||ids.first.length))){errors.push('Tiêu đề mã/họ tên không duy nhất. Chỉ giữ một bộ cột nhận diện.');return result();}
  const [codeCol]=ids.code, [fullCol]=ids.full,[lastCol]=ids.last,[firstCol]=ids.first;
  const idCols=new Set([...ids.code,...ids.full,...ids.last,...ids.first]);
  const lookup=new Map<string,string[]>();
  for(const sub of subjects){for(const a of [norm(sub),...(aliasGroups[norm(sub)]||[])])lookup.set(a,[...(lookup.get(a)||[]),sub]);}
  const twoRows=header+1<matrix.length && !at(header+1,codeCol) && (!linksOnly||[...ids.full,...ids.last,...ids.first].every(c=>!at(header+1,c))) && Array.from({length:width},(_,c)=>c).some(c=>!idCols.has(c)&&!!at(header+1,c)&&(detailLabel(norm(at(header+1,c)))||finalLabel(norm(at(header+1,c)))));
  const dataStart=header+(twoRows?2:1);
  const used=new Set<string>();
  const otherPeriods=new Set<VneduSemester>();
  if(!linksOnly) for(let c=0;c<width;c++){
    if(idCols.has(c))continue;
    const top=headerAt(header,c), bottom=twoRows?at(header+1,c):'';
    const main=norm(top), second=norm(bottom), combined=norm([top,bottom].filter(Boolean).join(' '));
    if(metadata.includes(main)||metadata.includes(combined)||detailLabel(combined))continue;
    const direct=lookup.get(main)||lookup.get(stripFinal(main))||lookup.get(stripFinal(combined))||[];
    const period=periodOf(second)||periodOf(main);
    if(period&&period!==semester){otherPeriods.add(period);continue;}
    if(twoRows&&bottom&&norm(top)!==second&&!finalLabel(second)&&!lookup.has(second)) {
      if(matrix.slice(dataStart).some(r=>String(r[c]??'').trim()))errors.push(`Cột ${c+1} "${top} / ${bottom}": chưa nhận diện cột tổng kết.`);
      continue;
    }
    // Under a grouped header, only explicit summary subcolumns are accepted.
    if(twoRows&&merges.some(m=>m.sr===header&&m.sc<=c&&m.ec>=c&&m.ec>m.sc)&&!finalLabel(second))continue;
    if(direct.length!==1){
      if(matrix.slice(dataStart).some(r=>String(r[c]??'').trim()))errors.push(`Cột ${c+1} "${top} ${bottom}": chưa nhận diện môn. Hãy dùng tên môn chuẩn hoặc bỏ cột không cần nhập.`);
      continue;
    }
    const subject=direct[0];if(used.has(subject)){errors.push(`Có nhiều cột kết quả cho môn ${subject}. Chỉ giữ cột tổng kết đúng kỳ.`);continue;}
    used.add(subject);mappings.push({column:c,label:[top,bottom].filter(Boolean).join(' / '),subject});
  }
  if(!linksOnly&&!mappings.length){errors.push(otherPeriods.size?`Tệp có cột kỳ khác (${[...otherPeriods].join(', ')}), không có kết quả cho ${semester}.`:'Không tìm thấy cột tổng kết môn học.');return result();}
  // If the file explicitly identifies a different period, unlabelled subject columns are ambiguous.
  if(!linksOnly&&otherPeriods.size && mappings.some(m=>!periodOf(norm(m.label))))errors.push('Tệp có nhiều dấu kỳ khác nhau; cột không ghi kỳ không được tự suy đoán.');
  const seenCode=new Set<string>(), seenStudent=new Set<string>();
  const lines=[['Mã HS','Họ và tên',...mappings.map(m=>m.subject)].join('\t')];
  for(let r=dataStart;r<matrix.length;r++){
    if(!matrix[r].some(x=>String(x??'').trim()))continue;
    const key=codeKey(at(r,codeCol)), name=fullCol!==undefined?at(r,fullCol):[at(r,lastCol),at(r,firstCol)].filter(Boolean).join(' ');
    const values=mappings.map(m=>at(r,m.column));
    if(!key&&!name&&!values.some(Boolean))continue;
    if(!key||!name||!codeValid(key)||seenCode.has(key)){errors.push(`Dòng ${r+1}: mã/tên thiếu, không hợp lệ hoặc mã trùng.`);continue;}
    seenCode.add(key);
    const codeMatches=students.filter(st=>codeKey(st.code)===key||!!st.moetCode&&codeKey(st.moetCode)===key);
    const named=students.filter(st=>sameName(st.fullName,name));
    const saved=Object.hasOwn(links,key)?links[key]:undefined;
    const entry=extractVerifiedLinkEntry(saved);
    let st:StudentRecord|undefined;
    if(saved){
      const exact=students.filter(s=>s.id===entry?.studentId);
      if(exact.length!==1||!sameName(exact[0].fullName,name)||(entry?.savedStudentName&&!sameName(entry.savedStudentName,name))||(typeof saved==='object'&&(saved.schoolName!==scope.schoolName||saved.className!==scope.className||saved.schoolYear!==scope.schoolYear))||codeMatches.some(s=>s.id!==exact[0].id)){
        errors.push(`Dòng ${r+1}: liên kết mã vnEdu xung đột; kiểm tra bảng liên kết trong phần nhập chi tiết.`);continue;
      }
      st=exact[0];
    }else if(codeMatches.length){
      if(codeMatches.length!==1||!sameName(codeMatches[0].fullName,name)){errors.push(`Dòng ${r+1}: mã HS/MOET và họ tên không khớp duy nhất.`);continue;}
      st=codeMatches[0];
    }else{
      const chosen=Object.hasOwn(resolutions,key)?resolutions[key]:'';
      st=named.find(s=>s.id===chosen);
      if(!st){if(named.length)pending.push({code:key,name,row:r+1,candidates:named});else errors.push(`Dòng ${r+1}: không tìm thấy học sinh khớp họ tên trong lớp.`);continue;}
    }
    if(seenStudent.has(st.id)){errors.push(`Dòng ${r+1}: hai mã trong tệp cùng trỏ tới một hồ sơ.`);continue;}
    if(linksOnly&&(students.filter(s=>codeKey(s.code)===codeKey(st.code)).length!==1||students.filter(s=>s.id===st.id).length!==1)){errors.push(`Dòng ${r+1}: định danh hồ sơ nội bộ không duy nhất.`);continue;}
    seenStudent.add(st.id);
    matchedCount++;
    if(!saved)candidates.push({vneduCode:key,studentId:st.id,studentName:st.fullName});
    // Tabs/newlines inside a cell must never change the grid's column/row structure.
    if([st.code,st.fullName,...values].some(v=>/[\t\r\n]/.test(v))){errors.push(`Dòng ${r+1}: ô có ký tự xuống dòng hoặc Tab.`);continue;}
    lines.push([st.code,st.fullName,...values].join('\t'));
  }
  if(errors.length||pending.length)return result();
  // LINK-ONLY: no score parsing, no score entries, even when file contains grades.
  if(linksOnly){
    if(!matchedCount)errors.push('Không có dòng học sinh hợp lệ để liên kết.');
    return result();
  }
  const grid=lines.join('\n');
  const parsed=parseFinalResultGrid(grid,subjects,students,scores,semester,slug);
  errors.push(...parsed.errors);
  return result(parsed.entries,grid);
}
