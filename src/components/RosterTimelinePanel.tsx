/** ROSTER-FAST-02B.3 — locked staging, no Firebase reads or writes. */
import React, {useState} from 'react';
import {prepareRosterSavePlan} from '../utils/rosterPersistence';
import type {StudentRecord,ClassConfig} from '../types/gvcn';
import {assessRosterAtDate,getStudentStudyIntervals,isValidDateString,type StudentProfile,type RosterEvent,type RosterEventType,type RosterTimelineContext} from '../utils/rosterTimeline';
import {convertStudentRecordToProfile,validateBaselineConfirmation,validatePreviewEvent,rosterBaselineKey,getPreviewRows,pendingArrivalProfiles,type BaselineChoice} from '../utils/rosterPreviewHelper';
interface Props {ownerUid:string;classWorkspaceId:string;academicYearId:string;isTeacherApproved:boolean;activeRoleId:string;isRealOfficer?:boolean;classConfig:ClassConfig;students:StudentRecord[]}
const input='w-full border border-slate-200 rounded-lg bg-white px-3 py-2 text-sm text-slate-800';
const btn='rounded-lg bg-[#0C9BA6] text-white px-4 py-2 text-sm font-semibold disabled:opacity-40';
const section='bg-white border border-slate-200 rounded-2xl p-4 space-y-3';
const labels:Record<string,string>={enrolled:'Ghi danh',active:'Đang học',transferred_in:'Chuyển đến',transferred_out:'Chuyển đi',dropped_out:'Thôi học',returned:'Quay lại học',team_changed:'Đổi tổ',not_yet_enrolled:'Chưa vào học',unknown:'Chưa xác nhận'};
export function RosterTimelinePanel(props:Props){
  if(props.isRealOfficer||props.activeRoleId!=='gvcn'||!props.isTeacherApproved||!props.ownerUid.trim()||!props.classWorkspaceId.trim()||!props.academicYearId.trim()) return <div className={section}>Chỉ GVCN đã xác thực, đúng lớp và năm học mới được xem biến động sĩ số.</div>;
  const raw=props.students.map(s=>convertStudentRecordToProfile(s,props.classWorkspaceId,props.academicYearId));
  const identity=rosterBaselineKey(props.ownerUid,{workspaceId:props.classWorkspaceId,academicYearId:props.academicYearId,academicYearStart:'',academicYearEnd:''},raw);
  return <RosterPreview key={identity} {...props} raw={raw}/>;
}
function RosterPreview({ownerUid,classWorkspaceId,academicYearId,classConfig,raw}:Props&{raw:StudentProfile[]}){
  const [start,setStart]=useState(''),[end,setEnd]=useState(''),[target,setTarget]=useState('');
  const [choices,setChoices]=useState<Record<string,BaselineChoice>>({});
  const [teams,setTeams]=useState<Record<string,number|undefined>>({});
  const [confirmed,setConfirmed]=useState(''),[events,setEvents]=useState<RosterEvent[]>([]);
  const [errors,setErrors]=useState<string[]>([]),[ack,setAck]=useState(false);
  const [studentId,setStudentId]=useState(''),[eventType,setEventType]=useState<RosterEventType>('dropped_out');
  const [date,setDate]=useState(''),[reason,setReason]=useState(''),[newTeam,setNewTeam]=useState<number|undefined>();
  const [filterTeam,setFilterTeam]=useState('all'),[filterStatus,setFilterStatus]=useState('all');
  const context: RosterTimelineContext={workspaceId:classWorkspaceId,academicYearId,academicYearStart:start,academicYearEnd:end};
  const profiles=raw.map(p=>({...p,initialStatus:choices[p.id]??'unknown',initialTeam:Object.prototype.hasOwnProperty.call(teams,p.id)?teams[p.id]:p.initialTeam}));
  const key=rosterBaselineKey(ownerUid,context,profiles);
  const ready=confirmed!==''&&confirmed===key;
  const assessment=ready?assessRosterAtDate(profiles,events,target,context):null;
  const complete=assessment?.readyForOfficialUse===true;
  const pending=ready?pendingArrivalProfiles(profiles,events):[];
  const rows=ready&&complete?getPreviewRows(profiles,events,target,context,filterTeam,filterStatus):[];
  function invalidate(){setConfirmed('');setEvents([]);setAck(false);setErrors([]);}
  function confirm(){const v=validateBaselineConfirmation(profiles,start,end,classWorkspaceId,academicYearId);if(!ack||!v.valid){setErrors([...v.errors,...(!ack?['Cần xác nhận đã đối chiếu danh sách và tổ.']:[])]);return;}setConfirmed(key);setEvents([]);setTarget(start);setDate('');setStudentId('');setErrors([]);}
  function add(e:React.FormEvent){e.preventDefault();if(!ready)return;const p=profiles.find(x=>x.id===studentId);if(!p){setErrors(['Chọn học sinh.']);return;}
    if(!isValidDateString(date)){setErrors(['Chọn ngày hiệu lực hợp lệ.']);return;}
    if((eventType==='team_changed'||eventType==='transferred_in'||eventType==='returned')&&!newTeam){setErrors(['Chọn tổ tại ngày hiệu lực.']);return;}
    const item:RosterEvent={id:crypto.randomUUID(),studentId:p.id,studentCode:p.code,eventType,effectiveDate:date,reason:reason.trim(),workspaceId:classWorkspaceId,academicYearId,adjustedBy:ownerUid,adjustedAt:new Date().toISOString(),...(['team_changed','transferred_in','returned'].includes(eventType)?{newTeam}:{})};
    const v=validatePreviewEvent(item,events,profiles,context);if(!v.valid){setErrors([v.error||'Biến động không hợp lệ.']);return;}setEvents(prev=>[...prev,item]);setErrors([]);setReason('');setNewTeam(undefined);
  }
  function checkPlan(){
    if(!ready)return;
    try {const plan=prepareRosterSavePlan(profiles,events,context,ownerUid,0);setErrors([]);alert(`Kiểm tra cục bộ đạt: ${plan.baseline.studentsCount} hồ sơ, ${plan.newEvents.length} biến động. Chưa đọc/ghi máy chủ; chưa xác minh phiên bản máy chủ.`);}
    catch(e){setErrors([e instanceof Error?e.message:String(e)]);}
  }
  return <div className="space-y-4 text-slate-800">
    <div className={section}><h2 className="text-xl font-bold text-[#102744]">Biến động sĩ số – Lớp {classConfig.className}</h2><p className="text-sm text-slate-600">Năm học {academicYearId} · Chế độ xem trước trong phiên, chưa lưu Firebase, chưa sử dụng để tính điểm. Tổng hồ sơ hiện có: {raw.length}.</p><p className="text-sm text-amber-700">Khóa lưu máy chủ: chưa nghiệm thu transaction, Rules và danh sách máy chủ. Không tải dữ liệu đã lưu ở bản thử nghiệm này. Dữ liệu xem trước sẽ mất khi rời màn hình.</p><div className="flex flex-wrap gap-2"><button type="button" className={btn} disabled={!ready} onClick={checkPlan}>Kiểm tra dữ liệu trước khi lưu (cục bộ)</button><button type="button" className={btn} disabled>Lưu dữ liệu chính thức — đang khóa</button></div></div>
    <div className={section}><h3 className="font-bold">1. Đối chiếu danh sách gốc</h3><p className="text-xs text-slate-500">Chọn mốc năm học, xác định từng học sinh có học từ đầu năm hay chuyển đến sau đó; tổ hiện có chỉ là gợi ý, cần đối chiếu lại. Sửa danh sách gốc sẽ hủy xác nhận và các biến động xem trước.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="text-sm">Ngày bắt đầu<input className={input} type="date" value={start} onChange={e=>{invalidate();setStart(e.target.value)}}/></label><label className="text-sm">Ngày kết thúc<input className={input} type="date" value={end} onChange={e=>{invalidate();setEnd(e.target.value)}}/></label></div>
      <button type="button" className="border rounded-lg px-3 py-2 text-sm" onClick={()=>{invalidate();setChoices(Object.fromEntries(raw.map(p=>[p.id,'enrolled' as const])))}}>Đánh dấu tất cả học từ đầu năm (sau khi đối chiếu)</button>
      <div className="max-h-96 overflow-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-50 sticky top-0"><tr>{['STT','ID / Mã','Họ tên','Tổ đã đối chiếu','Trạng thái đầu năm'].map(t=><th key={t} className="p-2">{t}</th>)}</tr></thead><tbody>{profiles.map((p,i)=><tr key={`${p.id}-${i}`} className="border-t"><td className="p-2">{i+1}</td><td className="p-2 break-all"><div>{p.id||'Thiếu ID'}</div><div className="text-teal-700">{p.code||'Thiếu mã'}</div></td><td className="p-2">{p.fullName||'Thiếu họ tên'}</td><td className="p-2"><select className={input} value={p.initialTeam??''} onChange={e=>{invalidate();setTeams(x=>({...x,[p.id]:e.target.value?Number(e.target.value):undefined}))}}><option value="">Chưa xác định</option>{[1,2,3,4].map(n=><option key={n} value={n}>Tổ {n}</option>)}</select></td><td className="p-2"><select className={input} value={p.initialStatus} onChange={e=>{invalidate();setChoices(x=>({...x,[p.id]:e.target.value as BaselineChoice}))}}><option value="unknown">Chưa xác nhận</option><option value="enrolled">Học từ đầu năm</option><option value="transferred_in">Chuyển đến sau</option></select></td></tr>)}</tbody></table></div>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={ack} onChange={e=>{if(!e.target.checked)invalidate();else setAck(true)}}/> Tôi đã đối chiếu danh sách, trạng thái đầu năm và tổ của từng học sinh.</label><button className={btn} disabled={!ack||ready} onClick={confirm}>{ready?'Đã xác nhận mốc gốc xem trước':'Xác nhận mốc gốc xem trước'}</button>
    </div>
    {errors.length>0&&<div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{errors.map((x,i)=><div key={i}>{x}</div>)}</div>}
    {!ready?<div className={section}>Chưa xác nhận mốc gốc. Chưa có số liệu sĩ số theo ngày.</div>:<>
      <div className={section}><h3 className="font-bold">2. Thêm biến động xem trước</h3><form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label>Học sinh<select className={input} value={studentId} onChange={e=>setStudentId(e.target.value)}><option value="">Chọn học sinh</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.code} – {p.fullName}</option>)}</select></label>
        <label>Loại biến động<select className={input} value={eventType} onChange={e=>{setEventType(e.target.value as RosterEventType);setNewTeam(undefined)}}>{['dropped_out','transferred_out','transferred_in','returned','team_changed'].map(t=><option key={t} value={t}>{labels[t]}</option>)}</select></label>
        <label>Ngày hiệu lực<input className={input} type="date" min={start} max={end} value={date} onChange={e=>setDate(e.target.value)}/></label>
        {['team_changed','transferred_in','returned'].includes(eventType)&&<label>Tổ tại ngày hiệu lực<select className={input} value={newTeam??''} onChange={e=>setNewTeam(e.target.value?Number(e.target.value):undefined)}><option value="">Chọn tổ</option>{[1,2,3,4].map(n=><option key={n} value={n}>Tổ {n}</option>)}</select></label>}
        <label>Lý do<input className={input} value={reason} onChange={e=>setReason(e.target.value)} required/></label><div className="flex items-end"><button type="submit" className={btn}>Thêm biến động xem trước</button></div>
      </form></div>
      <div className={section}><h3 className="font-bold">3. Sĩ số và danh sách theo ngày (xem trước)</h3><label>Ngày cần xem<input className={input} type="date" min={start} max={end} value={target} onChange={e=>setTarget(e.target.value)}/></label>
        {pending.length>0&&<p className="text-amber-700 text-sm">Còn {pending.length} học sinh chuyển đến chưa có ngày vào học: {pending.map(p=>p.fullName).join(', ')}.</p>}
        {!complete?<div className="text-amber-800 text-sm">Chưa đủ dữ liệu để xác định sĩ số. {assessment?.anomalies.map((a,i)=><div key={i}>{a.studentName}: {a.description}</div>)}</div>:<>
          <div className="grid grid-cols-2 gap-3"><div className="p-3 rounded-lg bg-slate-50">Đầu năm <strong className="block text-2xl">{assessRosterAtDate(profiles,events,start,context).activeStudents.length}</strong></div><div className="p-3 rounded-lg bg-teal-50">Tại ngày chọn <strong className="block text-2xl">{assessment?.activeStudents.length}</strong></div></div>
          <div className="grid grid-cols-2 gap-3"><select aria-label="Lọc tổ" className={input} value={filterTeam} onChange={e=>setFilterTeam(e.target.value)}><option value="all">Tất cả tổ</option>{[1,2,3,4].map(n=><option key={n} value={n}>Tổ {n}</option>)}</select><select aria-label="Lọc trạng thái" className={input} value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}><option value="all">Tất cả trạng thái</option>{['active','transferred_in','transferred_out','dropped_out','returned','not_yet_enrolled'].map(t=><option key={t} value={t}>{labels[t]}</option>)}</select></div>
          <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr>{['Mã','Họ tên','Tổ tại ngày chọn','Trạng thái','Khoảng thời gian học'].map(t=><th key={t} className="p-2">{t}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.profile.id} className="border-t"><td className="p-2">{r.profile.code}</td><td className="p-2">{r.profile.fullName}</td><td className="p-2">{r.team?`Tổ ${r.team}`:'—'}</td><td className="p-2">{labels[r.status]}</td><td className="p-2">{getStudentStudyIntervals(r.profile,events,start,end,context).map(i=>`${i.startDate} – ${i.endDate}`).join('; ')||'—'}</td></tr>)}</tbody></table>{rows.length===0&&<p className="text-sm text-slate-500">Không có hồ sơ phù hợp bộ lọc.</p>}</div>
        </>}
      </div>
      <div className={section}><h3 className="font-bold">4. Lịch sử biến động xem trước ({events.length})</h3>{events.length===0?<p className="text-sm text-slate-500">Chưa thêm biến động.</p>:events.map(e=><div key={e.id} className="flex gap-3 items-center border-t pt-2 text-sm"><div className="flex-1">{profiles.find(p=>p.id===e.studentId)?.fullName} · {labels[e.eventType]} · {e.effectiveDate} · {e.reason}{e.newTeam?` · Tổ ${e.newTeam}`:''}</div><button className="text-rose-700" onClick={()=>{setEvents(v=>v.filter(x=>x.id!==e.id));setErrors([])}}>Bỏ xem trước</button></div>)}</div>
    </>}
  </div>;
}
