import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const db = window.__elmagikSupabase || createClient(
  'https://ehswwhonicinexutzruo.supabase.co',
  'sb_publishable_bTedgB2z-k0bFylHHRucTw_1nE6eESZ',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'elmagik-cool-auth' } }
);
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statuses = {
  received: 'تم الاستلام', diagnosing: 'جاري الفحص', awaiting_customer: 'بانتظار موافقة العميل',
  approved: 'العميل وافق على الإصلاح', repairing: 'جاري الإصلاح', ready: 'جاهز للاستلام',
  delivered: 'تم التسليم', cancelled: 'ملغي'
};
let adminMounted = false, techMounted = false, customerMounted = false;

function style() {
  if ($('repairCenterStyles')) return;
  const s = document.createElement('style'); s.id = 'repairCenterStyles';
  s.textContent = '.rc-wrap{margin-top:18px}.rc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.rc-field{display:flex;flex-direction:column;gap:5px}.rc-field.wide{grid-column:1/-1}.rc-field input,.rc-field select,.rc-field textarea{width:100%;padding:10px;border:1px solid #3379a8;border-radius:9px;background:#031a39;color:#fff}.rc-card{background:#031a39;border:1px solid #126eaa;border-radius:12px;padding:13px;margin:10px 0}.rc-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}.rc-actions button{flex:1;min-width:125px}.rc-muted{color:#bed6eb;font-size:12px;line-height:1.7}.rc-timeline{border-right:2px solid #08c9f2;padding-right:12px;margin:12px 0}.rc-event{margin:9px 0}.rc-event b{color:#08c9f2}.rc-tag{display:inline-block;background:#0b4775;border-radius:20px;padding:5px 9px;font-size:12px}@media(max-width:600px){.rc-grid{grid-template-columns:1fr}.rc-field.wide{grid-column:auto}}';
  document.head.appendChild(s);
}
function ticketCode(){return 'REP-'+new Date().getFullYear()+'-'+Array.from(crypto.getRandomValues(new Uint8Array(3))).map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();}
function money(v){return v==null?'—':Number(v).toLocaleString('ar-EG')+' جنيه';}
function phoneForWa(v){let n=String(v||'').replace(/\D/g,'');if(n.startsWith('00'))n=n.slice(2);if(n.startsWith('0'))n='20'+n.slice(1);if(!n.startsWith('20'))n='20'+n;return n;}
async function logEvent(ticketId, actorId, role, eventType, message){
  const {error}=await db.from('repair_ticket_events').insert({ticket_id:ticketId,actor_id:actorId,actor_role:role,event_type:eventType,message});
  if(error) console.warn('Repair event was not saved:',error.message);
}
function printDoc(ticket, label=false){
  const w=window.open('','_blank','width=720,height=760');
  if(!w){alert('اسمح بفتح نافذة الطباعة من المتصفح ثم حاول مرة أخرى.');return;}
  const title=label?'ملصق الجهاز':'إيصال استلام جهاز';
  w.document.write('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>'+title+'</title><style>body{font-family:Arial,sans-serif;padding:22px;color:#111}h1{text-align:center} .code{font-size:24px;font-weight:bold;text-align:center;border:2px dashed #333;padding:12px;margin:16px 0}p{line-height:1.7;border-bottom:1px solid #ddd;padding:5px}small{color:#555}@media print{button{display:none}}</style><h1>ELmagik Cool</h1><h2 style="text-align:center">'+title+'</h2><div class="code">'+esc(ticket.ticket_code)+'</div><p><b>العميل:</b> '+esc(ticket.customer_name)+'</p><p><b>الهاتف:</b> '+esc(ticket.customer_phone)+'</p><p><b>الجهاز:</b> '+esc(ticket.device_type)+' '+esc(ticket.device_model||'')+'</p><p><b>العطل:</b> '+esc(ticket.reported_issue)+'</p><p><b>الملحقات:</b> '+esc(ticket.accessories||'لا يوجد')+'</p><p><b>الحالة:</b> '+esc(statuses[ticket.status]||ticket.status)+'</p><p><b>تاريخ الاستلام:</b> '+esc(new Date(ticket.created_at).toLocaleString('ar-EG'))+'</p><p><b>المبلغ المقدر:</b> '+money(ticket.estimated_cost)+' | <b>العربون:</b> '+money(ticket.deposit_amount)+'</p><small>يرجى الاحتفاظ بهذا الإيصال عند الاستلام.</small><script>window.onload=()=>window.print()<\/script></html>');
  w.document.close();
}
function whatsapp(ticket){
  const msg='أهلاً '+ticket.customer_name+'، تحديث طلب الصيانة '+ticket.ticket_code+': '+(statuses[ticket.status]||ticket.status)+'. جهازك: '+ticket.device_type+' '+(ticket.device_model||'')+'. شركة ELmagik Cool';
  window.open('https://wa.me/'+phoneForWa(ticket.customer_phone)+'?text='+encodeURIComponent(msg),'_blank','noopener');
}
function mountAdmin(){
  const root=$('managerDashboard'); if(!root||$('repairAdminSection'))return;
  const section=document.createElement('section');section.id='repairAdminSection';section.className='panel rc-wrap';
  section.innerHTML='<h2>مركز استلام وإصلاح الأجهزة</h2><p class="sub">سجّل الأجهزة المستلمة في الورشة، تابع الفحص وموافقة العميل وتكاليف القطع والمصنعية، واطبع الإيصال والملصق.</p><form id="repairCreateForm" class="rc-grid"><div class="rc-field"><label>اسم العميل *</label><input id="rcName" required maxlength="100"></div><div class="rc-field"><label>رقم الموبايل *</label><input id="rcPhone" required type="tel" maxlength="30" placeholder="01xxxxxxxxx"></div><div class="rc-field"><label>نوع الجهاز *</label><input id="rcDevice" required maxlength="100" placeholder="ثلاجة / تكييف / فريزر..."></div><div class="rc-field"><label>الموديل</label><input id="rcModel" maxlength="120"></div><div class="rc-field"><label>الرقم المسلسل</label><input id="rcSerial" maxlength="120"></div><div class="rc-field"><label>الملحقات المستلمة</label><input id="rcAccessories" maxlength="300" placeholder="ريموت، كابل، رفوف..."></div><div class="rc-field wide"><label>العطل الذي أبلغ عنه العميل *</label><textarea id="rcIssue" required maxlength="2000"></textarea></div><div class="rc-field wide"><label>حالة الجهاز عند الاستلام</label><textarea id="rcCondition" maxlength="1000"></textarea></div><div class="rc-field"><label>الفني المسؤول</label><select id="rcTechnician"><option value="">لم يحدد بعد</option></select></div><div class="rc-field"><label>ميعاد التسليم المتوقع</label><input id="rcDue" type="datetime-local"></div><div class="rc-field"><label>التكلفة المتوقعة (جنيه)</label><input id="rcEstimate" type="number" min="0" step="0.01"></div><div class="rc-field"><label>العربون (جنيه)</label><input id="rcDeposit" type="number" min="0" step="0.01" value="0"></div><div class="rc-field wide"><button class="btn" type="submit">تسجيل استلام الجهاز</button></div><div id="rcCreateMsg" class="rc-field wide rc-muted" aria-live="polite"></div></form><hr style="border-color:#126eaa;margin:20px 0"><h3>سجل الأجهزة وطلبات الإصلاح</h3><div class="rc-actions"><button class="btn alt" type="button" id="rcReload">تحديث القائمة</button></div><div id="rcAdminList"></div>';
  root.appendChild(section);
  $('repairCreateForm').addEventListener('submit',createTicket);
  $('rcReload').addEventListener('click',loadAdminTickets);
  loadTechnicianOptions().then(loadAdminTickets);
}
async function loadTechnicianOptions(){
  const select=$('rcTechnician');if(!select)return;
  const {data,error}=await db.from('technicians').select('user_id,display_name,active').eq('active',true).order('display_name');
  if(error){select.innerHTML='<option value="">تعذر تحميل الفنيين</option>';return;}
  select.innerHTML='<option value="">لم يحدد بعد</option>'+(data||[]).map(t=>'<option value="'+esc(t.user_id)+'">'+esc(t.display_name)+'</option>').join('');
}
async function createTicket(e){
  e.preventDefault();const msg=$('rcCreateMsg');msg.textContent='جارٍ تسجيل الجهاز...';
  const {data:{user}}=await db.auth.getUser();if(!user){msg.textContent='انتهت جلسة الإدارة.';return;}
  const estimate=$('rcEstimate').value,deposit=$('rcDeposit').value;
  const payload={ticket_code:ticketCode(),customer_name:$('rcName').value.trim(),customer_phone:$('rcPhone').value.trim(),device_type:$('rcDevice').value.trim(),device_model:$('rcModel').value.trim()||null,serial_number:$('rcSerial').value.trim()||null,accessories:$('rcAccessories').value.trim()||null,reported_issue:$('rcIssue').value.trim(),intake_condition:$('rcCondition').value.trim()||null,assigned_technician:$('rcTechnician').value||null,promised_at:$('rcDue').value?new Date($('rcDue').value).toISOString():null,estimated_cost:estimate===''?null:Number(estimate),deposit_amount:deposit===''?0:Number(deposit),status:'received',created_by:user.id};
  if(payload.estimated_cost!==null&&(!Number.isFinite(payload.estimated_cost)||payload.estimated_cost<0)||!Number.isFinite(payload.deposit_amount)||payload.deposit_amount<0){msg.textContent='راجع قيمة التكلفة والعربون.';return;}
  const {data,error}=await db.from('repair_tickets').insert(payload).select('*').single();
  if(error){msg.textContent='تعذر تسجيل الجهاز: '+error.message;return;}
  await logEvent(data.id,user.id,'admin','received','تم استلام الجهاز وتسجيل بياناته');
  $('repairCreateForm').reset();$('rcDeposit').value='0';msg.textContent='تم تسجيل الجهاز بنجاح. رقم التذكرة: '+data.ticket_code;
  await loadAdminTickets();
}
async function loadAdminTickets(){
  const root=$('rcAdminList');if(!root)return;root.textContent='جارٍ تحميل السجل...';
  const {data,error}=await db.from('repair_tickets').select('*').order('created_at',{ascending:false}).limit(200);
  if(error){root.textContent='تعذر تحميل السجل: '+error.message;return;}
  if(!data?.length){root.textContent='لا توجد أجهزة مسجلة حتى الآن.';return;}
  root.innerHTML=data.map(t=>'<article class="rc-card" data-rc-card="'+esc(t.id)+'"><div class="order-head"><b>'+esc(t.ticket_code)+' · '+esc(t.customer_name)+'</b><span class="rc-tag">'+esc(statuses[t.status]||t.status)+'</span></div><p>'+esc(t.device_type)+' '+esc(t.device_model||'')+' · '+esc(t.customer_phone)+'</p><p class="rc-muted">العطل: '+esc(t.reported_issue)+'<br>الفني: '+esc(techNames.get(t.assigned_technician)||'لم يحدد')+' · التكلفة المتوقعة: '+money(t.estimated_cost)+' · العربون: '+money(t.deposit_amount)+'<br>القطع: '+money(t.parts_cost)+' · المصنعية: '+money(t.labor_cost)+'</p><div class="rc-grid"><div class="rc-field"><label>حالة الإصلاح</label><select data-rc-status><option value="received">تم الاستلام</option><option value="diagnosing">جاري الفحص</option><option value="awaiting_customer">بانتظار موافقة العميل</option><option value="approved">العميل وافق على الإصلاح</option><option value="repairing">جاري الإصلاح</option><option value="ready">جاهز للاستلام</option><option value="delivered">تم التسليم</option><option value="cancelled">ملغي</option></select></div><div class="rc-field"><label>الفني المسؤول</label><select data-rc-tech><option value="">لم يحدد</option></select></div><div class="rc-field"><label>التشخيص</label><textarea data-rc-diagnosis maxlength="2000">'+esc(t.diagnosis||'')+'</textarea></div><div class="rc-field"><label>ملاحظات الإدارة</label><textarea data-rc-note maxlength="2000">'+esc(t.admin_note||'')+'</textarea></div><div class="rc-field"><label>التكلفة المتوقعة</label><input data-rc-estimate type="number" min="0" step="0.01" value="'+(t.estimated_cost??'')+'"></div><div class="rc-field"><label>العربون</label><input data-rc-deposit type="number" min="0" step="0.01" value="'+(t.deposit_amount??0)+'"></div><div class="rc-field"><label>تكلفة القطع</label><input data-rc-parts type="number" min="0" step="0.01" value="'+(t.parts_cost??0)+'"></div><div class="rc-field"><label>المصنعية</label><input data-rc-labor type="number" min="0" step="0.01" value="'+(t.labor_cost??0)+'"></div></div><div class="rc-actions"><button class="btn" type="button" data-rc-save>حفظ التحديث</button><button class="btn alt" type="button" data-rc-receipt>طباعة إيصال الاستلام</button><button class="btn alt" type="button" data-rc-label>طباعة ملصق الجهاز</button><button class="btn green" type="button" data-rc-wa>إبلاغ العميل واتساب</button></div><div class="rc-muted" data-rc-msg></div></article>').join('');
  const {data:techs}=await db.from('technicians').select('user_id,display_name,active').eq('active',true);
  const techNames=new Map((techs||[]).map(x=>[x.user_id,x.display_name]));
  root.querySelectorAll('[data-rc-card]').forEach(card=>{
    const t=data.find(x=>x.id===card.dataset.rcCard);
    const status=card.querySelector('[data-rc-status]');status.value=t.status;
    const tech=card.querySelector('[data-rc-tech]');tech.innerHTML='<option value="">لم يحدد</option>'+(techs||[]).map(x=>'<option value="'+esc(x.user_id)+'">'+esc(x.display_name)+'</option>').join('');tech.value=t.assigned_technician||'';
    card.querySelector('[data-rc-save]').addEventListener('click',()=>saveAdminTicket(t,card));
    card.querySelector('[data-rc-receipt]').addEventListener('click',()=>printDoc(t,false));
    card.querySelector('[data-rc-label]').addEventListener('click',()=>printDoc(t,true));
    card.querySelector('[data-rc-wa]').addEventListener('click',()=>whatsapp({...t,status:status.value}));
  });
}
async function saveAdminTicket(ticket,card){
  const msg=card.querySelector('[data-rc-msg]');msg.textContent='جارٍ حفظ التحديث...';
  const {data:{user}}=await db.auth.getUser();if(!user){msg.textContent='انتهت جلسة الإدارة.';return;}
  const val=(sel)=>card.querySelector(sel).value;
  const nums=['[data-rc-estimate]','[data-rc-deposit]','[data-rc-parts]','[data-rc-labor]'].map(s=>val(s)===''?0:Number(val(s)));
  if(nums.some(n=>!Number.isFinite(n)||n<0)){msg.textContent='كل مبالغ التكلفة يجب أن تكون أرقامًا موجبة أو صفرًا.';return;}
  const patch={status:val('[data-rc-status]'),assigned_technician:val('[data-rc-tech]')||null,diagnosis:val('[data-rc-diagnosis]').trim()||null,admin_note:val('[data-rc-note]').trim()||null,estimated_cost:val('[data-rc-estimate]')===''?null:nums[0],deposit_amount:nums[1],parts_cost:nums[2],labor_cost:nums[3],updated_at:new Date().toISOString()};
  const {data,error}=await db.from('repair_tickets').update(patch).eq('id',ticket.id).select('*').single();
  if(error){msg.textContent='تعذر حفظ التحديث: '+error.message;return;}
  const changed=[];
  if(ticket.status!==patch.status)changed.push('الحالة: '+(statuses[patch.status]||patch.status));
  if(ticket.assigned_technician!==patch.assigned_technician)changed.push('تم تحديث الفني المسؤول');
  if(ticket.estimated_cost!==patch.estimated_cost||ticket.deposit_amount!==patch.deposit_amount||ticket.parts_cost!==patch.parts_cost||ticket.labor_cost!==patch.labor_cost)changed.push('تم تحديث التكاليف');
  if(ticket.diagnosis!==patch.diagnosis)changed.push('تم تحديث نتيجة الفحص');
  await logEvent(ticket.id,user.id,'admin','update',changed.join('، ')||'تم تحديث بيانات الإصلاح');
  msg.textContent='تم حفظ التحديث.';
  await loadAdminTickets();
}
function mountTechnician(){
  const root=$('techDashboard');if(!root||$('repairTechSection'))return;
  const section=document.createElement('section');section.id='repairTechSection';section.className='panel rc-wrap';
  section.innerHTML='<h3>أجهزة الورشة المسندة إليك</h3><p class="rc-muted">حدّث مرحلة الفحص والإصلاح، واكتب التشخيص والملاحظات حتى تتابع الإدارة والعميل حالة الجهاز.</p><div id="rcTechList"></div>';
  root.appendChild(section);loadTechnicianTickets();
}
async function loadTechnicianTickets(){
  const root=$('rcTechList');if(!root)return;
  const {data:{user}}=await db.auth.getUser();if(!user)return;
  const {data,error}=await db.from('repair_tickets').select('*').eq('assigned_technician',user.id).order('created_at',{ascending:false});
  if(error){root.textContent='تعذر تحميل الأجهزة: '+error.message;return;}
  if(!data?.length){root.textContent='لا توجد أجهزة ورشة مسندة إليك حاليًا.';return;}
  root.innerHTML=data.map(t=>'<article class="rc-card" data-rc-tech-card="'+esc(t.id)+'"><b>'+esc(t.ticket_code)+' · '+esc(t.device_type)+' '+esc(t.device_model||'')+'</b><p>العميل: '+esc(t.customer_name)+' · '+esc(t.customer_phone)+'<br>العطل: '+esc(t.reported_issue)+'</p><div class="rc-grid"><div class="rc-field"><label>حالة الإصلاح</label><select data-rc-tech-status><option value="diagnosing">جاري الفحص</option><option value="awaiting_customer">بانتظار موافقة العميل</option><option value="repairing">جاري الإصلاح</option><option value="ready">جاهز للاستلام</option></select></div><div class="rc-field"><label>نتيجة الفحص والتشخيص</label><textarea data-rc-tech-diagnosis maxlength="2000">'+esc(t.diagnosis||'')+'</textarea></div><div class="rc-field wide"><label>ملاحظات الفني</label><textarea data-rc-tech-note maxlength="2000">'+esc(t.technician_note||'')+'</textarea></div></div><div class="rc-actions"><button class="btn" type="button" data-rc-tech-save>حفظ الحالة والتشخيص</button></div><p class="rc-muted" data-rc-tech-msg></p></article>').join('');
  root.querySelectorAll('[data-rc-tech-card]').forEach(card=>{
    const t=data.find(x=>x.id===card.dataset.rcTechCard);const s=card.querySelector('[data-rc-tech-status]');
    s.value=['diagnosing','awaiting_customer','repairing','ready'].includes(t.status)?t.status:'diagnosing';
    card.querySelector('[data-rc-tech-save]').addEventListener('click',()=>saveTechTicket(t,card));
  });
}
async function saveTechTicket(ticket,card){
  const msg=card.querySelector('[data-rc-tech-msg]');msg.textContent='جارٍ الحفظ...';
  const {data:{user}}=await db.auth.getUser();if(!user)return;
  const status=card.querySelector('[data-rc-tech-status]').value,diagnosis=card.querySelector('[data-rc-tech-diagnosis]').value.trim()||null,technician_note=card.querySelector('[data-rc-tech-note]').value.trim()||null;
  const {error}=await db.from('repair_tickets').update({status,diagnosis,technician_note,updated_at:new Date().toISOString()}).eq('id',ticket.id);
  if(error){msg.textContent='تعذر الحفظ: '+error.message;return;}
  await logEvent(ticket.id,user.id,'technician','update','الفني حدّث الحالة إلى '+statuses[status]+' وأضاف تحديثًا فنيًا');
  msg.textContent='تم تحديث الحالة.';
  await loadTechnicianTickets();
}
function mountCustomer(){
  const root=$('customerView');if(!root||$('repairCustomerSection'))return;
  const section=document.createElement('section');section.id='repairCustomerSection';section.className='panel rc-wrap';
  section.innerHTML='<h2>متابعة الأجهزة المستلمة في الورشة</h2><p class="sub">بعد تسجيل الدخول برقم الموبايل المسجل لدى الشركة ستظهر لك حالة جهازك وتحديثات الفحص والإصلاح.</p><div id="rcCustomerList" class="rc-muted">سجّل الدخول برقم الموبايل لعرض طلبات الإصلاح.</div>';
  root.appendChild(section);
}
async function loadCustomerTickets(){
  const root=$('rcCustomerList');if(!root)return;
  const {data:{user}}=await db.auth.getUser();if(!user?.phone){root.textContent='سجّل الدخول برقم الموبايل أولًا.';return;}
  const {data,error}=await db.from('repair_tickets').select('id,ticket_code,customer_name,customer_phone,device_type,device_model,reported_issue,status,diagnosis,estimated_cost,deposit_amount,parts_cost,labor_cost,promised_at,created_at').order('created_at',{ascending:false});
  if(error){root.textContent='تعذر تحميل طلبات الإصلاح: '+error.message;return;}
  if(!data?.length){root.textContent='لا توجد أجهزة مسجلة بهذا الرقم حتى الآن.';return;}
  const ids=data.map(t=>t.id);
  const {data:events}=await db.from('repair_ticket_events').select('ticket_id,event_type,message,created_at').in('ticket_id',ids).order('created_at',{ascending:true});
  const byTicket=new Map();(events||[]).forEach(e=>{if(!byTicket.has(e.ticket_id))byTicket.set(e.ticket_id,[]);byTicket.get(e.ticket_id).push(e);});
  root.innerHTML=data.map(t=>'<article class="rc-card"><div class="order-head"><b>'+esc(t.ticket_code)+' · '+esc(t.device_type)+' '+esc(t.device_model||'')+'</b><span class="rc-tag">'+esc(statuses[t.status]||t.status)+'</span></div><p>العطل المسجل: '+esc(t.reported_issue)+'<br>التشخيص: '+esc(t.diagnosis||'لم ينتهِ الفحص بعد')+'<br>التكلفة المتوقعة: '+money(t.estimated_cost)+' · العربون: '+money(t.deposit_amount)+'<br>القطع: '+money(t.parts_cost)+' · المصنعية: '+money(t.labor_cost)+(t.promised_at?'<br>ميعاد التسليم المتوقع: '+esc(new Date(t.promised_at).toLocaleString('ar-EG')):'')+'</p><div class="rc-timeline">'+((byTicket.get(t.id)||[]).map(e=>'<div class="rc-event"><b>'+esc(new Date(e.created_at).toLocaleString('ar-EG'))+'</b><br>'+esc(e.message)+'</div>').join('')||'<p class="rc-muted">تم تسجيل الجهاز، وسيظهر هنا كل تحديث جديد.</p>')+'</div></article>').join('');
}
async function syncMounts(){
  style();
  if($('managerDashboard')&&!$('managerDashboard').classList.contains('hide')){
    const {data:{user}}=await db.auth.getUser();
    if(user){const {data:admin}=await db.from('admins').select('user_id').eq('user_id',user.id).maybeSingle();if(admin){mountAdmin();adminMounted=true;}}
  }
  if($('techDashboard')&&!$('techDashboard').classList.contains('hide')){
    const {data:{user}}=await db.auth.getUser();
    if(user){const {data:tech}=await db.from('technicians').select('user_id,active').eq('user_id',user.id).maybeSingle();if(tech?.active){mountTechnician();techMounted=true;}}
  }
  mountCustomer();
  const {data:{user}}=await db.auth.getUser();
  if(user?.phone)loadCustomerTickets();
}
function boot(){
  style();mountCustomer();
  const observer=new MutationObserver(()=>{syncMounts();});
  ['managerDashboard','techDashboard'].forEach(id=>{const el=$(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['class']});});
  db.auth.onAuthStateChange(()=>setTimeout(syncMounts,0));
  syncMounts();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
