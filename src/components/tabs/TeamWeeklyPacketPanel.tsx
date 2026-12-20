import React, {useEffect, useState} from 'react';
import {collection, doc, getDocsFromServer, onSnapshot, query, runTransaction, serverTimestamp, where} from 'firebase/firestore';
import {auth, db} from '../../firebase';
import type {FlexibleEmulationRecord} from '../../types/gvcn';
import {packetCanTransition, packetContent, packetDigest, packetRecords, packetResolved, requirePacketMatch, teamPacketId, labels, type PacketScope, type TeamWeeklyPacket, type PacketStatus} from '../../utils/teamWeeklyPacket';

type Props = PacketScope & {role:'leader'|'monitor'|'teacher'; records:FlexibleEmulationRecord[]; weekNumber:number; teamId?:number; preview?:boolean; actingByTeacher?:boolean; isWeekLocked?:(week:number)=>boolean; onEntryState?:(key:string,allowed:boolean)=>void; busyEntry?:boolean; ruleReady?:boolean; onPacketsStatus?:(count:number)=>void; onToast:(message:string,type?:'success'|'error')=>void};

export function TeamWeeklyPacketPanel({ownerUid,workspaceId,academicYearId,role,records,weekNumber,teamId,preview=false,actingByTeacher=false,isWeekLocked,onEntryState,busyEntry=false,ruleReady=true,onPacketsStatus,onToast}:Props) {
  const [week,setWeek] = useState(weekNumber);
  const activeWeek = role === 'leader' ? weekNumber : week;
  const locked = !!isWeekLocked?.(activeWeek);
  const teams = role === 'leader' ? [teamId || 1] : [1,2,3,4];
  const scope={ownerUid,workspaceId,academicYearId};
  const key=`${ownerUid}/${workspaceId}/${academicYearId}/${activeWeek}/${role}/${teamId||0}`;
  const [live,setLive] = useState<{key:string;items:Record<number,TeamWeeklyPacket|null>;error:string}>({key:'',items:{},error:''});
  const [busy,setBusy]=useState(false);
  const [confirmed,setConfirmed]=useState('');
  const [note,setNote]=useState<Record<number,string>>({});
  useEffect(()=>{setWeek(weekNumber)},[weekNumber]);
  useEffect(()=>{
    setConfirmed(''); setNote({});
    setLive({key,items:{},error:''});
    if (!ownerUid || !workspaceId || !academicYearId || preview) return;
    const stop=teams.map(t=>onSnapshot(doc(db,'users',ownerUid,'workspaces',workspaceId,'flexible_emulation_team_packets',teamPacketId(activeWeek,t)),{includeMetadataChanges:true},s=>{
      if(s.metadata.fromCache || s.metadata.hasPendingWrites) return;
      setLive(prev=>prev.key!==key?prev:{...prev,items:{...prev.items,[t]:s.exists()?s.data() as TeamWeeklyPacket:null}});
    },()=>setLive(prev=>prev.key!==key?prev:{...prev,error:'Không đọc được phiếu tuần trên máy chủ. Kiểm tra quy tắc Firestore mới, không gửi lại nhiều lần.'})));
    return ()=>stop.forEach(f=>f());
  },[key,preview]);
  useEffect(()=>{
    if(role!=='leader'||!onEntryState) return;
    const p=live.key===key?live.items[teamId||1]:undefined;
    onEntryState(key,!locked&&!live.error&&p!==undefined&&(!p||p.status==='returned'||p.status==='monitor_requested_revision'));
  },[key,live,locked,role,teamId,onEntryState]);
  const confirmKey=(rows:FlexibleEmulationRecord[])=>key+'|'+packetContent(rows);
  async function change(t:number,next:PacketStatus) {
    if (preview || busy || busyEntry || locked || !ruleReady || live.key!==key || live.error || !(t in live.items) || !auth.currentUser) return;
    const current=live.items[t];
    if(!packetCanTransition(current?.status,role,next)) return;
    if((next==='returned'||next==='monitor_requested_revision') && !note[t]?.trim()) {onToast('Cần ghi rõ lý do hoặc nội dung cần bổ sung.','error');return;}
    const uid=auth.currentUser.uid;
    const ref=doc(db,'users',ownerUid,'workspaces',workspaceId,'flexible_emulation_team_packets',teamPacketId(activeWeek,t));
    const col=collection(db,'users',ownerUid,'workspaces',workspaceId,'flexible_emulation_records');
    setBusy(true);
    try {
      const server=next==='returned'||next==='monitor_requested_revision'?null:await getDocsFromServer(query(col,where('teamId','==',t)));
      if (server && (server.metadata.fromCache || server.metadata.hasPendingWrites)) throw new Error('Chưa xác minh được dữ liệu máy chủ.');
      const rows=server?packetRecords(server.docs.map(d=>({...d.data(),id:d.id} as FlexibleEmulationRecord)),scope,activeWeek,t):[];
      if(rows.length>300) throw new Error('Phiếu vượt 300 bản ghi. Cần GVCN kiểm tra riêng.');
      const digest=server?await packetDigest(rows):'';
      if(next==='submitted'){
        const shown=packetRecords(records,scope,activeWeek,t);
        if(confirmed!==confirmKey(shown)) throw new Error('Hãy xác nhận lại nội dung phiếu tổng kết.');
        if(await packetDigest(shown)!==digest) throw new Error('Chi tiết vừa thay đổi. Đợi đồng bộ rồi xác nhận lại.');
      }
      await runTransaction(db,async tx=>{
        const fresh=await tx.get(ref);
        const p=fresh.exists()?fresh.data() as TeamWeeklyPacket:undefined;
        if(!packetCanTransition(p?.status,role,next) || p?.revision!==current?.revision || p?.status!==current?.status)
          throw new Error('Phiếu vừa được cập nhật; hãy kiểm tra lại.');
        if(p && (p.ownerUid!==ownerUid || p.workspaceId!==workspaceId || p.academicYearId!==academicYearId || p.weekNumber!==activeWeek || p.teamId!==t))
          throw new Error('Phiếu không đúng phạm vi.');
        const checked=await Promise.all(rows.map(r=>tx.get(doc(col,r.id))));
        if(checked.some(d=>!d.exists())) throw new Error('Bản ghi đã thay đổi.');
        const verified=packetRecords(checked.map(d=>({...d.data(),id:d.id} as FlexibleEmulationRecord)),scope,activeWeek,t);
        if(next!=='returned'&&next!=='monitor_requested_revision' && await packetDigest(verified)!==digest) throw new Error('Chi tiết vừa thay đổi; hãy thử lại.');
        if(next==='submitted'){
          const payload:TeamWeeklyPacket={...scope,weekNumber:activeWeek,weekId:`week_${activeWeek}`,teamId:t,status:next,revision:(p?.revision||0)+1,recordIds:verified.map(r=>r.id),contentDigest:digest,noEvents:verified.length===0,submittedByUid:uid,reviewedByUid:'',reviewNote:''};
          if(p) tx.update(ref,{...payload,updatedAt:serverTimestamp()});
          else tx.set(ref,{...payload,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
        } else {
          if(!p) throw new Error('Chưa có phiếu.');
          if(role==='monitor' && !actingByTeacher && p.submittedByUid===uid) throw new Error('Không tự rà soát phiếu do mình gửi.');
          if(next==='approved') requirePacketMatch(p,verified,digest);
          if(next==='approved' && !packetResolved(verified)) throw new Error('Còn bản ghi chưa xử lý. Duyệt hoặc từ chối chi tiết ở phần dưới trước.');
          tx.update(ref,{status:next,reviewedByUid:uid,reviewNote:(note[t]||'').trim().slice(0,600),updatedAt:serverTimestamp()});
        }
      });
      setConfirmed(''); onToast(next==='submitted'?'Đã gửi phiếu tổng kết tổ. Không tự tính điểm.':labels[next]);
    }catch(e){setConfirmed('');onToast(e instanceof Error?e.message:'Không thực hiện được.','error');}
    finally{setBusy(false);}
  }

  // Count submitted/approved for quick progress badge
  const submittedCount = teams.filter(t => {
    const p = live.items[t];
    return p && ['submitted', 'monitor_reviewed', 'monitor_requested_revision', 'returned', 'approved', 'prechecked'].includes(p.status);
  }).length;
  React.useEffect(() => {
    onPacketsStatus?.(submittedCount);
  }, [submittedCount, onPacketsStatus]);

  return <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-3">
        <h3 className="font-bold text-[#102744]">Phiếu tổng hợp tuần 4 Tổ — Tuần {activeWeek}</h3>
        <span className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-bold">
          Đã nộp: {submittedCount}/4 tổ
        </span>
      </div>
      {role!=='leader'&&<select aria-label="Tuần tổng kết tổ" className="border rounded-lg p-2 text-sm" value={week} onChange={e=>setWeek(+e.target.value)}>{Array.from({length:35},(_,i)=><option key={i} value={i+1}>Tuần {i+1}</option>)}</select>}
    </div>
    <p className="text-xs text-slate-600">
      {role==='leader'
        ? 'Ghi nhận chi tiết trong tuần; cuối tuần gửi một phiếu cho cả tổ, kể cả khi không có sự việc.'
        : role==='monitor'
        ? 'Lớp trưởng rà soát, xác nhận hoặc đề nghị tổ trưởng sửa kèm lý do.'
        : 'GVCN có toàn quyền xem và duyệt hoặc yêu cầu sửa bất kỳ lúc nào, không bị chặn bởi lớp trưởng.'}
    </p>
    {actingByTeacher && !preview && (
      <p className="text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-3 py-2">
        GVCN đang thao tác thay cán bộ lớp — phiếu gửi/rà soát sẽ được lưu thật lên máy chủ.
      </p>
    )}
    {preview?<p className="text-sm text-amber-700">Chế độ xem trước: không ghi dữ liệu thật.</p>:live.error?<p className="text-sm text-rose-700">{live.error}</p>:teams.map(t=>{
      const ready=live.key===key && t in live.items;
      const p=ready?live.items[t]:null;
      let list:FlexibleEmulationRecord[]=[]; let scopeError='';
      try{list=packetRecords(records,scope,activeWeek,t)}catch(e){scopeError=(e as Error).message}
      const disabled=busy||busyEntry||locked||!ruleReady||!ready||!!scopeError;
      return <div key={t} className="border rounded-xl p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <strong>Tổ {t}</strong>
          <span className="rounded-lg bg-slate-100 px-2 py-1 font-semibold text-xs">
            {!ready ? 'Đang xác minh máy chủ' : p ? labels[p.status] || p.status : 'Chưa gửi phiếu tuần'}
          </span>
          <span className="text-xs text-slate-500">{list.length} ghi nhận chi tiết</span>
          {p&&<span className="text-xs text-slate-500">Lần gửi {p.revision} · {p.recordIds.length} ghi nhận{p.noEvents?' · Không có sự việc':''}</span>}
        </div>
        {scopeError&&<p className="text-xs text-rose-700">{scopeError}</p>}
        {p?.reviewNote&&<p className="text-xs text-slate-700 bg-slate-50 p-2 rounded-lg border">Phản hồi: {p.reviewNote}</p>}
        {locked&&<p className="text-xs text-amber-700">Tuần đã chốt.</p>}

        {/* Role: Leader */}
        {role==='leader'&&(!p||p.status==='returned'||p.status==='monitor_requested_revision')&&<>
          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={confirmed===confirmKey(list)} disabled={disabled} onChange={e=>setConfirmed(e.target.checked?confirmKey(list):'')}/>
            {list.length?'Tôi đã rà soát đủ các thành viên và ghi nhận trong tuần.':'Tôi xác nhận đã rà soát tất cả thành viên, không có sự việc cần ghi nhận.'}
          </label>
          <button type="button" disabled={disabled||confirmed!==confirmKey(list)} className="bg-teal-700 text-white rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 shadow-xs" onClick={()=>void change(t,'submitted')}>
            {p?.status === 'returned' || p?.status === 'monitor_requested_revision' ? 'Gửi lại phiếu tổng kết tổ' : 'Gửi phiếu tổng kết tổ'}
          </button>
        </>}

        {/* Role: Monitor (Class Monitor) */}
        {role==='monitor'&&!!p&&p.status==='submitted'&&<>
          <input className="border rounded-lg p-2 text-xs w-full bg-white" maxLength={600} value={note[t]||''} onChange={e=>setNote(v=>({...v,[t]:e.target.value}))} placeholder="Nhập lý do khi đề nghị sửa (ví dụ: Tổ 2 còn sót lỗi đi muộn...)" />
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" disabled={disabled} className="bg-teal-700 text-white rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 shadow-xs" onClick={()=>void change(t,'monitor_reviewed')}>
              Xác nhận đã rà soát
            </button>
            <button type="button" disabled={disabled||!note[t]?.trim()} className="bg-amber-100 text-amber-900 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 shadow-xs" onClick={()=>void change(t,'monitor_requested_revision')}>
              Đề nghị sửa (Trả về)
            </button>
          </div>
        </>}

        {/* Role: Teacher (GVCN - highest authority, not blocked by monitor) */}
        {role==='teacher'&&!!p&&<>
          <input className="border rounded-lg p-2 text-xs w-full bg-white" maxLength={600} value={note[t]||''} onChange={e=>setNote(v=>({...v,[t]:e.target.value}))} placeholder="Ghi chú hoặc lý do yêu cầu bổ sung..." />
          <div className="flex flex-wrap gap-2 pt-1">
            {p.status!=='approved'&&(
              <button type="button" disabled={disabled||!packetResolved(list)} className="bg-teal-700 text-white rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 shadow-xs" onClick={()=>void change(t,'approved')}>
                Duyệt phiếu tuần
              </button>
            )}
            <button type="button" disabled={disabled||!note[t]?.trim()} className="bg-amber-100 text-amber-900 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 shadow-xs" onClick={()=>void change(t,'returned')}>
              Yêu cầu sửa / Trả về
            </button>
          </div>
        </>}
      </div>
    })}
  </section>
}

