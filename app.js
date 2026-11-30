import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const SUPABASE_URL='https://ehswwhonicinexutzruo.supabase.co';
const SUPABASE_KEY='sb_publishable_bTedgB2z-k0bFylHHRucTw_1nE6eESZ';
const db=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'elmagik-cool-auth'}});
window.__elmagikSupabase=db;
const $=id=>document.getElementById(id);
const catalog={
 'التكييف والتبريد':['صيانة وتركيب التكييف المنزلي','صيانة التكييف المركزي والدكت','صيانة أنظمة VRV / VRF','غرف التبريد والتجميد','الثلاجات التجارية والفريزرات','سيارات النقل المبردة','مصانع الثلج ومعدات التبريد'],
 'الأجهزة المنزلية':['صيانة الثلاجات المنزلية','صيانة الغسالات','صيانة البوتاجاز','صيانة السخان الغاز','صيانة السخان الكهربائي'],
 'المصانع والأنظمة الصناعية':['صيانة مصانع الأغذية والتجميد','صيانة مصانع الثلج','صيانة غرف التجميد الصناعية','صيانة معدات المطاعم والفنادق'],
 'الكهرباء والكنترول':['صيانة الأعطال الكهربائية','لوحات الكنترول و PLC','أنظمة التحكم والحماية','توصيلات وفحص الدوائر الكهربائية'],
 'خدمات الورش والمعدات':['لف وإصلاح المحركات الكهربائية','عمرات وصيانة الكباسات','صيانة المضخات والمعدات']
};
const statusNames={new:'طلب جديد',assigned:'تم إسناد فني',accepted:'الفني وافق على الطلب',in_progress:'جارٍ التنفيذ',completed:'تم الإنجاز',cancelled:'ملغي'};
let activeUser=null,activeRole=null,technicians=[];
let technicianApplicationsChannel=null;
function showMessage(id,msg,type=''){const el=$(id);el.className=type?'notice '+type:'small';el.textContent=msg;}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function code(){return 'EM-'+Array.from(crypto.getRandomValues(new Uint8Array(4))).map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();}
const orderChatChannels=new Map();
async function loadOrderChatMessages(orderId){
 const log=$('chat-log-'+orderId);if(!log)return;
 const {data,error}=await db.from('order_messages').select('id,sender_id,sender_role,body,created_at').eq('order_id',orderId).order('created_at',{ascending:true}).limit(100);
 if(error){log.textContent='تعذر تحميل المحادثة: '+error.message;return;}
 log.innerHTML=(data||[]).map(m=>'<div class="order-card"><div class="order-head"><b>'+esc(m.sender_role==='admin'?'الإدارة':m.sender_role==='technician'?'الفني':'العميل')+'</b><small class="small">'+esc(new Date(m.created_at).toLocaleString('ar-EG'))+'</small></div><p style="white-space:pre-wrap">'+esc(m.body)+'</p></div>').join('')||'<p class="small">لا توجد رسائل في هذه المحادثة بعد.</p>';
 log.scrollTop=log.scrollHeight;
}
function closeOrderChat(orderId){
 $('chat-panel-'+orderId)?.classList.add('hide');
 const channel=orderChatChannels.get(orderId);
 if(channel){db.removeChannel(channel);orderChatChannels.delete(orderId);}
}
async function openOrderChat(orderId){
 const panel=$('chat-panel-'+orderId);if(!panel)return;
 panel.classList.remove('hide');
 await loadOrderChatMessages(orderId);
 if(!orderChatChannels.has(orderId)){
  const channel=db.channel('elmagik-order-chat-'+orderId).on('postgres_changes',{event:'INSERT',schema:'public',table:'order_messages',filter:'order_id=eq.'+orderId},()=>loadOrderChatMessages(orderId)).subscribe();
  orderChatChannels.set(orderId,channel);
 }
}
async function sendOrderChatMessage(event,orderId){
 event.preventDefault();
 const input=$('chat-input-'+orderId),notice=$('chat-notice-'+orderId),body=input?.value.trim();
 if(!body||body.length>2000){if(notice)notice.textContent='اكتب رسالة من حرف واحد إلى 2000 حرف.';return;}
 if(!activeUser||!['admin','technician'].includes(activeRole)){if(notice)notice.textContent='سجّل الدخول بحساب الإدارة أو الفني أولًا.';return;}
 const form=document.querySelector('[data-chat-form="'+orderId+'"]'),button=form?.querySelector('button[type="submit"]');
 if(button){button.disabled=true;button.textContent='جارٍ الإرسال...';}
 try{
  const {error}=await db.from('order_messages').insert({order_id:orderId,sender_id:activeUser.id,sender_role:activeRole,body});
  if(error)throw error;
  input.value='';if(notice)notice.textContent='تم إرسال الرسالة.';
  await loadOrderChatMessages(orderId);
 }catch(err){if(notice)notice.textContent='تعذر إرسال الرسالة: '+(err.message||'حاول مرة أخرى.');}
 finally{if(button){button.disabled=false;button.textContent='إرسال الرسالة';}}
}

const pageParams=new URLSearchParams(window.location.search);
const adminPortalRequested=pageParams.get('portal')==='admin'||pageParams.get('recovery_role')==='admin'||(window.location.pathname.endsWith('/admin.html')||window.location.pathname.endsWith('/manager.html'));
function setManagerTabVisible(visible){
 const tab=$('managerTab');if(!tab)return;
 tab.classList.toggle('hide',!visible);tab.setAttribute('aria-hidden',visible?'false':'true');
 if(!visible&&document.querySelector('.tab.active')?.dataset.view==='manager')setView('customer');
}
function selectedType(){return document.querySelector('input[name="requestType"]:checked')?.value||'immediate';}
function setView(name){
 if(name==='manager'&&!adminPortalRequested&&activeRole!=='admin')name='customer';
 document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.view===name));
 ['customer','technician','manager','join'].forEach(v=>$(v+'View').classList.toggle('hide',v!==name));
}
setManagerTabVisible(false);
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
// الإدارة لا تظهر في واجهة العميل أو الفني. الدخول الأول للإدارة يكون عبر رابط البوابة المخصص.
if(adminPortalRequested)setView('manager');
// بعد تأكيد بريد الفني، أعده مباشرة إلى نموذج الانضمام بدل صفحة طلب خدمة العملاء.
if(pageParams.get('view')==='join')setView('join');
$('category').addEventListener('change',()=>{
 const list=catalog[$('category').value]||[];const select=$('serviceName');select.innerHTML='<option value="">اختر نوع الخدمة</option>'+list.map(x=>'<option>'+esc(x)+'</option>').join('');select.disabled=!list.length;
});
document.querySelectorAll('input[name="requestType"]').forEach(x=>x.addEventListener('change',()=>{
 const scheduled=selectedType()==='scheduled';$('scheduleFields').classList.toggle('hide',!scheduled);$('scheduleDate').required=scheduled;$('scheduleTime').required=scheduled;
}));
$('orderForm').addEventListener('submit',async e=>{
 e.preventDefault();const btn=$('submitOrder');btn.disabled=true;btn.textContent='جارٍ إرسال الطلب...';
 try{
  const address=$('address').value.trim();
  if(address.length<5)throw new Error('من فضلك أدخل عنوانًا تفصيليًا لا يقل عن 5 أحرف.');
  if(address.length>300)throw new Error('العنوان طويل جدًا. الحد الأقصى 300 حرف.');
  const type=selectedType();let scheduled_for=null;
  if(type==='scheduled'){
   const date=$('scheduleDate').value,time=$('scheduleTime').value;
   if(!date||!time)throw new Error('اختر تاريخ ووقت الموعد المطلوب.');
   const local=new Date(date+'T'+time);
   if(Number.isNaN(local.getTime())||local.getTime()<Date.now()-60000)throw new Error('موعد الحجز يجب أن يكون في المستقبل.');
   scheduled_for=local.toISOString();
  }
  const display_code=code();
  const payload={display_code,customer_name:$('customerName').value.trim(),customer_phone:$('customerPhone').value.trim(),category:$('category').value,service_name:$('serviceName').value,request_type:type,scheduled_for,address,details:$('details').value.trim()||null,payment_method:$('paymentMethod').value,status:'new'};
  const {error}=await db.from('service_orders').insert(payload);
  if(error)throw error;
  $('orderForm').reset();$('serviceName').innerHTML='<option value="">اختر مجال الخدمة أولًا</option>';$('serviceName').disabled=true;$('scheduleFields').classList.add('hide');$('scheduleDate').required=false;$('scheduleTime').required=false;
  showMessage('orderMessage','تم استلام طلبك بنجاح. رقم الطلب: '+display_code+' – احتفظ بالرقم، وسيتواصل معك فريق ELmagik Cool لتأكيد التفاصيل.','ok');
 }catch(err){showMessage('orderMessage','لم نتمكن من إرسال الطلب: '+(err.message||'تحقق من الاتصال وحاول مرة أخرى.'),'err');}
 finally{btn.disabled=false;btn.innerHTML='إرسال طلب الصيانة ←';}
});
$('technicianApplicationForm').addEventListener('submit',async e=>{
 e.preventDefault();const btn=$('joinSubmit');btn.disabled=true;btn.textContent='جارٍ إرسال الطلب...';
 try{
  const email=$('joinEmail').value.trim().toLowerCase(),password=$('joinPassword').value;
  const specialties=Array.from($('joinSpecialties').selectedOptions).map(o=>o.value);
  if(!specialties.length)throw new Error('اختر تخصصًا واحدًا على الأقل.');
  const idFront=$('joinIdFront').files[0]||null,idBack=$('joinIdBack').files[0]||null;
  if(!$('joinIdConsent').checked)throw new Error('وافق على سياسة خصوصية الصور لإكمال الطلب.');
  const images=[idFront,idBack].filter(Boolean);
  for(const f of images){if(!f.type.startsWith('image/'))throw new Error('الملف المرفق يجب أن يكون صورة.');if(f.size>10*1024*1024)throw new Error('حجم كل صورة يجب ألا يتجاوز 10 ميجابايت.');}
  const experience=Number($('joinExperience').value);
  if(!Number.isInteger(experience)||experience<0||experience>60)throw new Error('أدخل عدد سنوات خبرة صحيحًا.');
  let {data:{session}}=await db.auth.getSession();
  // لو فيه جلسة محفوظة لحساب آخر (مثلاً المدير) لا نستخدمها لتقديم طلب الفني.
  if(session&&session.user?.email?.toLowerCase()!==email){await db.auth.signOut();session=null;}
  if(!session){
   const signup=await db.auth.signUp({email,password,options:{data:{display_name:$('joinName').value.trim()},emailRedirectTo:'https://elmagikcool.vercel.app/app.html?view=join'}});
   if(signup.error){
    const msg=String(signup.error.message||'');
    const alreadyRegistered=/already registered|already exists|user exists/i.test(msg);
    if(!alreadyRegistered)throw signup.error;
    const login=await db.auth.signInWithPassword({email,password});
    if(login.error)throw new Error('هذا البريد لديه حساب بالفعل، لكن كلمة المرور المدخلة غير صحيحة أو لم يتم تأكيد البريد. استخدم زر «لدي حساب بالفعل / نسيت كلمة المرور» لاستعادة كلمة المرور، ثم أعد إرسال الطلب. لا تنشئ حسابًا جديدًا.');
    session=login.data.session;
   }else if(!signup.data.session){
    // Supabase may return a successful-looking empty signup response for an email that already exists.
    // Try signing in with the supplied password before treating this as a brand-new unconfirmed account.
    const login=await db.auth.signInWithPassword({email,password});
    if(!login.error&&login.data?.session){
     session=login.data.session;
    }else if(String(login.error?.message||'').toLowerCase().includes('email not confirmed')){
     const resend=await db.auth.resend({type:'signup',email,options:{emailRedirectTo:'https://elmagikcool.vercel.app/app.html?view=join'}});
     if(resend.error)throw new Error('الحساب موجود لكن لم يتم تأكيد البريد، وتعذر إعادة إرسال رسالة التأكيد: '+resend.error.message);
     showMessage('joinMessage','الحساب موجود لكن البريد لم يتم تأكيده. أعدنا إرسال رسالة التأكيد الآن. افحص الوارد والرسائل غير المرغوب فيها، ثم ارجع لنفس النموذج بعد الضغط على رابط التأكيد.','ok');
     return;
    }else{
     throw new Error('هذا البريد لديه حساب بالفعل. استخدم كلمة المرور الحالية أو استعدها من زر «لدي حساب بالفعل / نسيت كلمة المرور»، ثم أرسل طلب الانضمام. لا تنشئ حسابًا جديدًا.');
    }
   }else session=signup.data.session;
  }
  if(!session?.user?.id)throw new Error('تعذر تأكيد حسابك. سجّل الدخول بعد تأكيد البريد الإلكتروني ثم أعد إرسال الطلب.');
  const {data:existing}=await db.from('technician_applications').select('status').eq('user_id',session.user.id).maybeSingle();
  if(existing){await db.auth.signOut();showMessage('joinMessage',existing.status==='pending'?'طلبك موجود بالفعل وهو بانتظار مراجعة الإدارة.':existing.status==='approved'?'تم قبول طلبك بالفعل. استخدم بوابة دخول الفني.':'سبق مراجعة طلبك. تواصل مع الإدارة إذا أردت إعادة التقديم.','ok');return;}
  const bucket=db.storage.from('technician-id-documents');
  const stamp=Date.now();
  const ext=f=>{const match=(f.name||'').match(/\\.([a-zA-Z0-9]{2,8})$/);return match?match[1].toLowerCase():(f.type==='image/jpeg'?'jpg':f.type==='image/png'?'png':f.type==='image/webp'?'webp':'img');};
  let idFrontPath=null,idBackPath=null;
  const uploaded=[];
  try{
   if(idFront){idFrontPath=session.user.id+'/front-'+stamp+'.'+ext(idFront);const r=await bucket.upload(idFrontPath,idFront,{contentType:idFront.type||undefined,upsert:false});if(r.error)throw new Error('تعذر رفع الصورة الأولى: '+r.error.message);uploaded.push(idFrontPath);}
   if(idBack){idBackPath=session.user.id+'/back-'+stamp+'.'+ext(idBack);const r=await bucket.upload(idBackPath,idBack,{contentType:idBack.type||undefined,upsert:false});if(r.error)throw new Error('تعذر رفع الصورة الإضافية: '+r.error.message);uploaded.push(idBackPath);}
   const payload={user_id:session.user.id,display_name:$('joinName').value.trim(),email,phone:$('joinPhone').value.trim(),governorate:$('joinGovernorate').value.trim(),area:$('joinArea').value.trim(),specialties,years_experience:experience,notes:$('joinNotes').value.trim()||null,id_front_path:idFrontPath,id_back_path:idBackPath,status:'pending'};
   const {error}=await db.from('technician_applications').insert(payload);
   if(error)throw error;
  }catch(uploadOrInsertError){if(uploaded.length)await bucket.remove(uploaded);throw uploadOrInsertError;}
  await db.auth.signOut();
  $('technicianApplicationForm').reset();
  showMessage('joinMessage','وصل طلب انضمامك بنجاح. حسابك الآن بانتظار مراجعة الإدارة، ولن تتمكن من استقبال الطلبات إلا بعد الموافقة.','ok');
 }catch(err){showMessage('joinMessage','تعذر إرسال الطلب: '+(err.message||'حاول مرة أخرى.'),'err');}
 finally{btn.disabled=false;btn.textContent='إرسال طلب الانضمام';}
});
$('joinForgotPasswordBtn').addEventListener('click',async()=>{
 const email=$('joinEmail').value.trim().toLowerCase();
 if(!email){showMessage('joinMessage','اكتب البريد الإلكتروني أولًا ثم اضغط استعادة كلمة المرور.','err');$('joinEmail').focus();return;}
 const btn=$('joinForgotPasswordBtn');btn.disabled=true;btn.textContent='جارٍ إرسال رابط الاستعادة...';
 try{
  localStorage.setItem('elmagik-recovery-role','technician');
  const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:'https://elmagikcool.vercel.app/app.html?recovery_role=technician'});
  if(error)throw error;
  showMessage('joinMessage','تم طلب رابط استعادة كلمة المرور للبريد '+email+'. افتح الرسالة، أنشئ كلمة مرور جديدة، ثم ارجع إلى نموذج الانضمام وأكمل إرسال بياناتك وصور البطاقة.','ok');
 }catch(err){showMessage('joinMessage','تعذر إرسال رابط الاستعادة: '+(err.message||'حاول مرة أخرى بعد قليل.'),'err');}
 finally{btn.disabled=false;btn.textContent='لدي حساب بالفعل / نسيت كلمة المرور';}
});
let technicianApplicationPoll=null;
let lastTechnicianApplicationSeenAt=null;
function notifyNewTechnicianApplication(application){
 if(activeRole!=='admin'||!application)return;
 const name=application.display_name||'فني جديد';
 showMessage('managerMessage','🔔 وصل طلب انضمام جديد من '+name+' — افتح قسم «طلبات الفنيين» لمراجعته.','ok');
 loadManagerApplications();
}
async function pollTechnicianApplications(){
 if(activeRole!=='admin')return;
 try{
  let query=db.from('technician_applications').select('id,display_name,created_at').order('created_at',{ascending:true}).limit(25);
  if(lastTechnicianApplicationSeenAt)query=query.gt('created_at',lastTechnicianApplicationSeenAt);
  const {data,error}=await query;
  if(error)throw error;
  if(!data?.length)return;
  lastTechnicianApplicationSeenAt=data[data.length-1].created_at;
  data.forEach(notifyNewTechnicianApplication);
 }catch(error){
  console.warn('Technician application notification polling failed:',error);
 }
}
async function watchTechnicianApplications(){
 if(technicianApplicationsChannel)return;
 const {data:latest,error}=await db.from('technician_applications').select('created_at').order('created_at',{ascending:false}).limit(1);
 if(!error&&latest?.[0])lastTechnicianApplicationSeenAt=latest[0].created_at;
 technicianApplicationsChannel=db.channel('elmagik-manager-technician-applications')
  .on('postgres_changes',{event:'INSERT',schema:'public',table:'technician_applications'},payload=>{
   const createdAt=payload.new?.created_at;
   if(createdAt&&lastTechnicianApplicationSeenAt&&createdAt<=lastTechnicianApplicationSeenAt)return;
   if(createdAt)lastTechnicianApplicationSeenAt=createdAt;
   notifyNewTechnicianApplication(payload.new);
  })
  .subscribe((status,error)=>{
   if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'){
    showMessage('managerMessage','تعذر الاتصال الفوري بإشعارات الفنيين؛ تم تفعيل الفحص الاحتياطي التلقائي.','err');
    console.warn('Technician Realtime status:',status,error);
   }
  });
 if(!technicianApplicationPoll)technicianApplicationPoll=setInterval(pollTechnicianApplications,15000);
}
async function login(email,password,messageId,requestedRole){
 const {data,error}=await db.auth.signInWithPassword({email:email.trim(),password});
 if(error)throw new Error('بيانات الدخول غير صحيحة أو الحساب غير مفعل.');
 activeUser=data.user;
 if(requestedRole==='admin'){
  const {data:admin,error:roleError}=await db.from('admins').select('user_id').eq('user_id',activeUser.id).maybeSingle();
  if(roleError)throw roleError;
  if(admin){activeRole='admin';localStorage.setItem('elmagik-last-role','admin');return 'admin';}
 }else if(requestedRole==='technician'){
  const {data:tech,error:roleError}=await db.from('technicians').select('user_id,display_name,active').eq('user_id',activeUser.id).maybeSingle();
  if(roleError)throw roleError;
  if(tech?.active){activeRole='technician';localStorage.setItem('elmagik-last-role','technician');return 'technician';}
 }
 await db.auth.signOut();activeUser=null;activeRole=null;
 throw new Error(requestedRole==='technician'?'هذا الحساب غير مسجل كفني معتمد أو أن تفعيله غير نشط.':'هذا الحساب غير مسجل كمدير.');
}
// استعادة/إنشاء كلمة مرور حساب المدير الأساسي عبر رابط آمن على البريد المسجل.
$('managerForgotBtn').addEventListener('click',async()=>{
 const btn=$('managerForgotBtn');btn.disabled=true;btn.textContent='جارٍ إرسال الرابط...';
 try{
  const email='elmagikcool@gmail.com';
  localStorage.setItem('elmagik-recovery-role','admin');
  const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:'https://elmagikcool.vercel.app/app.html?recovery_role=admin'});
  if(error)throw error;
  showMessage('managerMessage','تم طلب رابط إنشاء كلمة مرور جديدة. افحص صندوق الوارد والرسائل غير المرغوب فيها للبريد '+email+'. افتح الرابط من نفس الجهاز لإكمال تعيين كلمة المرور.','ok');
 }catch(err){showMessage('managerMessage','تعذر إرسال رابط الاستعادة: '+(err.message||'حاول لاحقًا. إذا ظهر حدّ الإرسال، انتظر قليلًا قبل إعادة المحاولة.'),'err');}
 finally{btn.disabled=false;btn.textContent='إنشاء / استعادة كلمة المرور';}
});
let recoveryRole='unknown';
const recoveryParams=new URLSearchParams(window.location.search);
const recoveryRoleHint=recoveryParams.get('recovery_role')||localStorage.getItem('elmagik-recovery-role');
const recoveryUrlMarker=recoveryParams.has('recovery_role')||new URLSearchParams(window.location.hash.slice(1)).get('type')==='recovery';
let recoveryFormShown=false;
async function showRecoveryForm(session){
 if(recoveryFormShown||!session?.user)return;
 let role=recoveryRoleHint==='technician'?'technician':recoveryRoleHint==='admin'?'admin':'unknown';
 if(role==='unknown'){
  const uid=session.user.id;
  const [{data:admin},{data:tech}]=await Promise.all([
   db.from('admins').select('user_id').eq('user_id',uid).maybeSingle(),
   db.from('technicians').select('user_id,active').eq('user_id',uid).maybeSingle()
  ]);
  role=admin?'admin':tech?'technician':'unknown';
 }
 if(role==='unknown'){
  showMessage('techMessage','تم التحقق من رابط الاستعادة، لكن تعذر تحديد بوابة الحساب. ارجع إلى صفحة الدخول التي طلبت منها الرابط.','err');
  return;
 }
 recoveryRole=role;
 recoveryFormShown=true;
 if(role==='technician'){
  setView('technician');
  $('techResetPanel').classList.remove('hide');
  $('techLogin').classList.add('hide');
  showMessage('techResetMessage','تم التحقق من رابط استعادة حساب الفني. أدخل كلمة المرور الجديدة.','ok');
 }else{
  setManagerTabVisible(true);
  setView('manager');
  $('managerResetPanel').classList.remove('hide');
  $('managerLogin').classList.add('hide');
  showMessage('managerResetMessage','تم التحقق من رابط استعادة حساب الإدارة. أدخل كلمة المرور الجديدة.','ok');
 }
}
db.auth.onAuthStateChange((event,session)=>{
 if(event==='PASSWORD_RECOVERY'||(event==='INITIAL_SESSION'&&recoveryUrlMarker&&session?.user)){
  Promise.resolve().then(()=>showRecoveryForm(session)).catch(err=>showMessage('techMessage','تعذر فتح نموذج الاستعادة: '+(err.message||'حاول مرة أخرى.'),'err'));
 }
});
// احتياطًا: قد يصل حدث الاستعادة قبل تسجيل المستمع؛ افحص الجلسة الموجودة مع رابط الاستعادة.
if(recoveryUrlMarker){
 db.auth.getSession().then(({data,error})=>{
  if(error)throw error;
  if(data?.session) return showRecoveryForm(data.session);
 }).catch(err=>showMessage('techMessage','تعذر التحقق من رابط الاستعادة: '+(err.message||'اطلب رابطًا جديدًا.'),'err'));
}
async function saveRecoveryPassword(formId,newId,confirmId,buttonId,messageId){
 const password=$(newId).value,confirm=$(confirmId).value,btn=$(buttonId);
 if(password.length<8){showMessage(messageId,'كلمة المرور يجب ألا تقل عن 8 أحرف.','err');return;}
 if(password!==confirm){showMessage(messageId,'تأكيد كلمة المرور غير مطابق.','err');return;}
 btn.disabled=true;btn.textContent='جارٍ حفظ كلمة المرور...';
 try{
  const {data:{user},error}=await db.auth.getUser();
  if(error||!user)throw new Error('رابط الاستعادة غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.');
  const {error:updateError}=await db.auth.updateUser({password});
  if(updateError)throw updateError;
  await db.auth.signOut();
  localStorage.setItem('elmagik-last-role',recoveryRole);
  localStorage.removeItem('elmagik-recovery-role');
  $(formId).reset();
  if(recoveryRole==='admin'){
   $('managerResetPanel').classList.add('hide');$('managerLogin').classList.remove('hide');
   showMessage('managerMessage','تم حفظ كلمة مرور المدير. يمكنك تسجيل الدخول إلى الإدارة.','ok');
  }else{
   $('techResetPanel').classList.add('hide');$('techLogin').classList.remove('hide');
   if(recoveryRole==='technician')showMessage('techMessage','تم حفظ كلمة مرور الفني. سجّل الدخول الآن بالبريد وكلمة المرور الجديدة.','ok');
   else showMessage('techMessage','تم حفظ كلمة المرور، لكن الحساب غير معتمد بعد. لن تتمكن من دخول لوحة الفني قبل موافقة الإدارة.','err');
  }
 }catch(err){showMessage(messageId,'تعذر حفظ كلمة المرور: '+(err.message||'حاول مرة أخرى.'),'err');}
 finally{btn.disabled=false;btn.textContent='حفظ كلمة المرور';}
}
$('managerResetForm').addEventListener('submit',e=>{e.preventDefault();saveRecoveryPassword('managerResetForm','managerNewPassword','managerConfirmPassword','managerSavePasswordBtn','managerResetMessage');});
$('techResetForm').addEventListener('submit',e=>{e.preventDefault();saveRecoveryPassword('techResetForm','techNewPassword','techConfirmPassword','techSavePasswordBtn','techResetMessage');});
// تغيير كلمة مرور المدير من داخل لوحة الإدارة بعد إعادة التحقق بكلمة المرور الحالية.
$('managerChangePasswordForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const current=$('managerCurrentPassword').value;
 const next=$('managerChangeNewPassword').value;
 const confirm=$('managerChangeConfirmPassword').value;
 const btn=$('managerChangePasswordBtn');
 if(next.length<8){showMessage('managerChangePasswordMessage','كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.','err');return;}
 if(next!==confirm){showMessage('managerChangePasswordMessage','تأكيد كلمة المرور الجديدة غير مطابق.','err');return;}
 if(current===next){showMessage('managerChangePasswordMessage','اختر كلمة مرور مختلفة عن الحالية.','err');return;}
 btn.disabled=true;btn.textContent='جارٍ تغيير كلمة المرور...';
 try{
  const email='elmagikcool@gmail.com';
  const {data:{user},error:userError}=await db.auth.getUser();
  if(userError||!user||user.email?.toLowerCase()!==email)throw new Error('يجب تسجيل الدخول بحساب المدير الأساسي لتغيير كلمة المرور.');
  const {error:verifyError}=await db.auth.signInWithPassword({email,password:current});
  if(verifyError)throw new Error('كلمة المرور الحالية غير صحيحة.');
  const {error:updateError}=await db.auth.updateUser({password:next});
  if(updateError)throw updateError;
  $('managerChangePasswordForm').reset();
  showMessage('managerChangePasswordMessage','تم تغيير كلمة المرور بنجاح. استخدم كلمة المرور الجديدة في تسجيل الدخول القادم.','ok');
 }catch(err){showMessage('managerChangePasswordMessage','تعذر تغيير كلمة المرور: '+(err.message||'حاول مرة أخرى.'),'err');}
 finally{btn.disabled=false;btn.textContent='حفظ كلمة المرور الجديدة';}
});
// استعادة جلسة المدير/الفني المحفوظة بأمان على نفس الجهاز دون تخزين كلمة المرور كنص.
async function restoreSavedSession(){
 try{
  const {data:{session},error}=await db.auth.getSession();
  if(error||!session?.user)return;
  const uid=session.user.id;
  const [{data:admin,error:adminError},{data:tech,error:techError}]=await Promise.all([
   db.from('admins').select('user_id').eq('user_id',uid).maybeSingle(),
   db.from('technicians').select('user_id,display_name,active').eq('user_id',uid).maybeSingle()
  ]);
  if(adminError||techError)throw adminError||techError;
  const isAdmin=Boolean(admin),isTechnician=Boolean(tech?.active);
  const preferredRole=localStorage.getItem('elmagik-last-role');
  const role=preferredRole==='admin'&&isAdmin?'admin':preferredRole==='technician'&&isTechnician?'technician':isAdmin&&!isTechnician?'admin':isTechnician&&!isAdmin?'technician':null;
  if(!role)return;
  activeUser=session.user;activeRole=role;
  if(role==='admin'){
   setManagerTabVisible(true);
   $('managerLogin').classList.add('hide');$('managerDashboard').classList.remove('hide');
   watchTechnicianApplications();
   await loadManagerOrders();await loadManagerApplications();if(window.__elmagikRefreshWorkflow)await window.__elmagikRefreshWorkflow();showMessage('managerMessage','تم استعادة جلسة الإدارة المحفوظة على هذا الجهاز.');
  }else{
   setManagerTabVisible(false);
   $('techLogin').classList.add('hide');$('techDashboard').classList.remove('hide');
   await loadTechOrders();showMessage('techMessage','تم استعادة جلسة الفني المحفوظة على هذا الجهاز.');
  }
 }catch(err){console.error('Session restore failed:',err);}
}
$('managerLoginBtn').addEventListener('click',async()=>{
 const btn=$('managerLoginBtn');btn.disabled=true;
 try{const role=await login($('managerEmail').value,$('managerPassword').value,'managerMessage','admin');if(role!=='admin'){await logout();throw new Error('الحساب ليس حساب مدير.');}setManagerTabVisible(true);$('managerLogin').classList.add('hide');$('managerDashboard').classList.remove('hide');watchTechnicianApplications();await loadManagerOrders();showMessage('managerMessage','تم تسجيل الدخول بنجاح.');await loadManagerApplications();if(window.__elmagikRefreshWorkflow)await window.__elmagikRefreshWorkflow();}
 catch(err){showMessage('managerMessage',err.message,'err');}
 finally{btn.disabled=false;}
});
$('techLoginBtn').addEventListener('click',async()=>{
 const btn=$('techLoginBtn');btn.disabled=true;
 try{const role=await login($('techEmail').value,$('techPassword').value,'techMessage','technician');if(role!=='technician'){await logout();throw new Error('الحساب ليس حساب فني.');}setManagerTabVisible(false);$('techLogin').classList.add('hide');$('techDashboard').classList.remove('hide');await loadTechOrders();showMessage('techMessage','تم تسجيل الدخول بنجاح.');}
 catch(err){showMessage('techMessage',err.message,'err');}
 finally{btn.disabled=false;}
});
async function loadManagerOrders(){
 const root=$('managerOrders');root.innerHTML='<p class="loader">جارٍ تحميل الطلبات...</p>';
 const [ordersResult,techniciansResult]=await Promise.all([db.from('service_orders').select('*').order('created_at',{ascending:false}).limit(100),db.from('technicians').select('user_id,display_name,active').eq('active',true).order('display_name')]);
 const {data,error}=ordersResult;
 if(error){root.textContent='تعذر تحميل الطلبات: '+error.message;showMessage('managerMessage','فشل تحميل طلبات العملاء: '+error.message,'err');return;}
 if(techniciansResult.error){technicians=[];showMessage('managerMessage','تعذر تحميل قائمة الفنيين: '+techniciansResult.error.message,'err');}
 else{technicians=Array.isArray(techniciansResult.data)?techniciansResult.data:[];}
 const activeOrders=(data||[]).filter(o=>o.manager_status!=='completed'&&o.archived_at==null);
 if(!activeOrders.length){root.textContent='لا توجد طلبات نشطة حاليًا. الطلبات المكتملة موجودة في الأرشيف.';return;}
 root.innerHTML=activeOrders.map(o=>managerCard(o)).join('');
 root.querySelectorAll('[data-save-order]').forEach(b=>b.addEventListener('click',()=>saveManagerOrder(b.dataset.saveOrder,b)));
 root.querySelectorAll('[data-archive-order]').forEach(b=>b.addEventListener('click',()=>archiveCustomerOrder(b.dataset.archiveOrder,b)));
 root.querySelectorAll('[data-manager-accept-order]').forEach(b=>b.addEventListener('click',()=>acceptCustomerOrder(b.dataset.managerAcceptOrder,b)));
 root.querySelectorAll('[data-chat-open]').forEach(b=>b.addEventListener('click',()=>openOrderChat(b.dataset.chatOpen)));
 root.querySelectorAll('[data-chat-close]').forEach(b=>b.addEventListener('click',()=>closeOrderChat(b.dataset.chatClose)));
 root.querySelectorAll('[data-chat-form]').forEach(form=>form.addEventListener('submit',e=>sendOrderChatMessage(e,form.dataset.chatForm)));
}
const signedDocumentUrlCache=new Map();
async function getCachedDocumentUrl(bucket,path){
 const cached=signedDocumentUrlCache.get(path);
 if(cached&&cached.expiresAt>Date.now()+60000)return cached.url;
 const {data,error}=await bucket.createSignedUrl(path,3600);
 if(error)throw error;
 const url=data?.signedUrl||null;
 if(url)signedDocumentUrlCache.set(path,{url,expiresAt:Date.now()+50*60*1000});
 return url;
}
async function loadManagerApplications(){
 const root=$('managerApplications');if(!root)return;
 root.innerHTML='<p class="loader">جارٍ تحميل طلبات الانضمام...</p>';
 try{
  const {data:{user},error:userError}=await db.auth.getUser();
  if(userError)throw userError;
  if(!user)throw new Error('جلسة الإدارة غير متصلة. سجّل الدخول مرة أخرى.');
  const {data:admin,error:adminError}=await db.from('admins').select('user_id').eq('user_id',user.id).maybeSingle();
  if(adminError)throw adminError;
  if(!admin)throw new Error('الحساب الحالي غير مصرح له بمراجعة طلبات الفنيين.');
  const {data,error}=await db.from('technician_applications').select('*').eq('status','pending').order('created_at',{ascending:false}).limit(100);
  if(error)throw error;
  if(!data?.length){root.textContent='لا توجد طلبات انضمام حاليًا.';return;}
  const pendingCount=data.filter(a=>a.status==='pending').length;
  const bucket=db.storage.from('technician-id-documents');
  const cards=await Promise.all(data.map(async a=>{
   let frontUrl=null,backUrl=null,frontError=null,backError=null;
   if(a.id_front_path){
    try{frontUrl=await getCachedDocumentUrl(bucket,a.id_front_path);}catch(r){frontError=r.message;}
   }
   if(a.id_back_path){
    try{backUrl=await getCachedDocumentUrl(bucket,a.id_back_path);}catch(r){backError=r.message;}
   }
   const imageView=(url,path,error,side)=>{
    if(!path)return '<p class="small">لم يتم رفع '+side+'</p>';
    if(!url)return '<p class="notice err">تعذر تجهيز '+side+': '+esc(error||'لم يرجع التخزين رابط الصورة')+'</p>';
    return '<a href="'+esc(url)+'" target="_blank" rel="noopener" title="فتح '+side+' بالحجم الكامل"><img data-id-document="'+side+'" src="'+esc(url)+'" alt="'+side+'" loading="lazy" decoding="async" fetchpriority="low" style="display:block;width:min(100%,260px);height:170px;object-fit:contain;background:#f3f4f6;border:1px solid #d1d5db;border-radius:10px;padding:4px"></a><a href="'+esc(url)+'" target="_blank" rel="noopener">فتح وتكبير '+side+'</a><small class="small" data-image-status="'+side+'"></small>';
   };
   return '<article class="order-card"><div class="order-head"><b>'+esc(a.display_name)+'</b><span class="pill">'+(a.status==='pending'?'بانتظار المراجعة':a.status==='approved'?'تم القبول':'مرفوض')+'</span></div><p>البريد: '+esc(a.email)+'<br>الهاتف: '+esc(a.phone)+'<br>المحافظة: '+esc(a.governorate)+' – '+esc(a.area)+'</p><p>الخبرة: '+esc(a.years_experience)+' سنة<br>التخصصات: '+esc((a.specialties||[]).join('، '))+'</p><p>نبذة: '+esc(a.notes||'لا توجد نبذة')+'</p><div style="margin:12px 0"><b>صور بطاقة الرقم القومي</b><div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:8px"><div style="display:grid;gap:6px;min-width:140px"><b>الوجه الأمامي</b>'+imageView(frontUrl,a.id_front_path,frontError,'الوجه الأمامي')+'</div><div style="display:grid;gap:6px;min-width:140px"><b>الوجه الخلفي</b>'+imageView(backUrl,a.id_back_path,backError,'الوجه الخلفي')+'</div></div></div>'+(a.status==='pending'?'<div class="order-actions"><button class="btn green" type="button" data-approve-tech="'+esc(a.id)+'">قبول وتفعيل الفني</button><button class="btn alt" type="button" data-reject-tech="'+esc(a.id)+'">رفض الطلب</button></div>':'')+'</article>';
  }));
  root.innerHTML=(pendingCount?'<p class="notice ok">🔔 لديك '+pendingCount+' طلب فني بانتظار المراجعة.</p>':'<p class="small">لا توجد طلبات معلّقة للموافقة حاليًا.</p>')+cards.join('');
  root.querySelectorAll('img[data-id-document]').forEach(img=>img.addEventListener('error',()=>{
   const status=root.querySelector('[data-image-status="'+img.dataset.idDocument+'"]');
   if(status)status.textContent='تعذر عرض الصورة داخل الصفحة. استخدم رابط الفتح أعلاه أو أعد تحميل الطلب.';
   img.style.display='none';
  }));
  root.querySelectorAll('img[data-id-document]').forEach(img=>img.addEventListener('load',()=>{
   const status=root.querySelector('[data-image-status="'+img.dataset.idDocument+'"]');
   if(status)status.textContent='تم تحميل الصورة.';
  }));
  root.querySelectorAll('[data-approve-tech]').forEach(b=>b.addEventListener('click',()=>reviewTechnicianApplication(b.dataset.approveTech,'approved',b)));
  root.querySelectorAll('[data-reject-tech]').forEach(b=>b.addEventListener('click',()=>reviewTechnicianApplication(b.dataset.rejectTech,'rejected',b)));
 }catch(error){
  console.error('ELmagik load technician applications failed:',error);
  root.textContent='تعذر تحميل طلبات الفنيين: '+(error?.message||'حدث خطأ غير معروف');
  showMessage('managerMessage','تعذر تحميل طلبات الفنيين: '+(error?.message||'حدث خطأ غير معروف'),'err');
 }
}
async function reviewTechnicianApplication(id,decision,button=null){
 const buttons=[...document.querySelectorAll('[data-approve-tech="'+id+'"],[data-reject-tech="'+id+'"]')];
 buttons.forEach(b=>{b.disabled=true;b.dataset.originalText=b.textContent;b.textContent=decision==='approved'?'جارٍ تفعيل الفني...':'جارٍ تنفيذ القرار...';});
 try{
  const {data:{user},error:userError}=await db.auth.getUser();
  if(userError)throw userError;
  if(!user)throw new Error('جلسة الإدارة انتهت. سجّل الدخول مرة أخرى.');
  const {data:admin,error:adminError}=await db.from('admins').select('user_id').eq('user_id',user.id).maybeSingle();
  if(adminError)throw adminError;
  if(!admin)throw new Error('الحساب الحالي لا يملك صلاحية اعتماد الفنيين.');
  const {data:app,error:readError}=await db.from('technician_applications').select('*').eq('id',id).maybeSingle();
  if(readError)throw readError;
  if(!app)throw new Error('تعذر العثور على طلب الفني.');
  if(app.status!=='pending')throw new Error('تمت مراجعة هذا الطلب من قبل.');
  if(decision==='approved'){
   const {error:upsertError}=await db.from('technicians').upsert({user_id:app.user_id,display_name:app.display_name,phone:app.phone,active:true},{onConflict:'user_id'});
   if(upsertError)throw new Error('تعذر تفعيل حساب الفني: '+upsertError.message);
  }
  const {data:updated,error:updateError}=await db.from('technician_applications').update({status:decision,reviewed_at:new Date().toISOString()}).eq('id',id).eq('status','pending').select('id').maybeSingle();
  if(updateError)throw new Error('تعذر تحديث حالة الطلب: '+updateError.message);
  if(!updated)throw new Error('لم تتغير حالة الطلب؛ ربما تمت مراجعته من جلسة أخرى.');
  showMessage('managerMessage',decision==='approved'?'تم قبول الفني وتفعيل حسابه بنجاح.':'تم رفض طلب الانضمام بنجاح.','ok');
  await loadManagerApplications();
  if(decision==='approved')await loadManagerOrders();
 }catch(error){
  console.error('ELmagik technician review failed:',error);
  showMessage('managerMessage','تعذر تنفيذ قرار طلب الفني: '+(error?.message||'حدث خطأ غير معروف'),'err');
  buttons.forEach(b=>{b.disabled=false;b.textContent=b.dataset.originalText||'إعادة المحاولة';});
 }
}
function managerCard(o){
 const safeTechnicians=Array.isArray(technicians)?technicians:[];
 const opts=safeTechnicians.map(t=>'<option value="'+esc(t.user_id)+'" '+(t.user_id===o.assigned_technician?'selected':'')+'>'+esc(t.display_name)+'</option>').join('');
 const technicianHint=safeTechnicians.length?'':'<small class="small">لا يوجد فنيون معتمدون حاليًا. راجع طلبات انضمام الفنيين ووافق على فني أولًا.</small>';
 return '<article class="order-card"><div class="order-head"><b>'+esc(o.display_code)+' · '+esc(o.customer_name)+'</b><span class="pill">'+esc(statusNames[o.status]||o.status)+'</span></div><p>'+esc(o.category)+' — '+esc(o.service_name)+'</p><p>طريقة الدفع: '+esc(({cash:'نقدًا',instapay:'إنستا باي',vodafone_cash:'فودافون كاش'})[o.payment_method]||'غير محددة')+'</p><p>الهاتف: '+esc(o.customer_phone)+'<br>العنوان: '+esc(o.address)+'</p><p>نوع الطلب: '+(o.request_type==='immediate'?'فوري':'حجز مسبق')+(o.scheduled_for?' · '+esc(new Date(o.scheduled_for).toLocaleString('ar-EG')):'')+'</p><p>التفاصيل: '+esc(o.details||'لا توجد تفاصيل إضافية')+'</p><div class="order-actions"><div class="field"><label>الفني المسؤول</label><select id="tech-'+esc(o.id)+'"><option value="">لم يتم التعيين</option>'+opts+(safeTechnicians.length?'':'<option value="" disabled>لا يوجد فنيون معتمدون</option>')+'</select>'+technicianHint+'</div><div class="field"><label>السعر (جنيه)</label><input id="price-'+esc(o.id)+'" type="number" min="0" step="0.01" value="'+(o.quoted_price??'')+'" placeholder="يحدد بواسطة الإدارة"></div><div class="field"><label>حالة الطلب</label><select id="status-'+esc(o.id)+'">'+Object.entries(statusNames).map(([k,v])=>'<option value="'+k+'" '+(o.status===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div><div class="field"><label>ملاحظة الإدارة</label><input id="note-'+esc(o.id)+'" maxlength="1000" value="'+esc(o.admin_note||'')+'"></div></div>'+(o.manager_status==='pending'?'<button class="btn green" type="button" data-manager-accept-order="'+esc(o.id)+'">قبول الطلب من الإدارة</button>':'')+'<button class="btn submit" data-save-order="'+esc(o.id)+'">حفظ وتحديث الطلب</button>'+(o.manager_status!=='completed'?'<button class="btn green" type="button" data-archive-order="'+esc(o.id)+'">إنهاء الطلب ونقله للأرشيف</button>':'')+'<button class="btn alt" type="button" data-chat-open="'+esc(o.id)+'">فتح محادثة الطلب</button><section id="chat-panel-'+esc(o.id)+'" class="order-card hide"><div class="order-head"><b>محادثة الطلب</b><button class="btn alt" type="button" data-chat-close="'+esc(o.id)+'">إغلاق</button></div><div id="chat-log-'+esc(o.id)+'" aria-live="polite"></div><form data-chat-form="'+esc(o.id)+'"><div class="field"><textarea id="chat-input-'+esc(o.id)+'" maxlength="2000" required placeholder="اكتب رسالتك..."></textarea></div><button class="btn submit" type="submit">إرسال الرسالة</button></form><p id="chat-notice-'+esc(o.id)+'" class="small" aria-live="polite"></p></section></article>';
}
async function acceptCustomerOrder(id,button){
 if(button){button.disabled=true;button.textContent='جارٍ قبول الطلب...';}
 try{
  const {data:{user},error:userError}=await db.auth.getUser();
  if(userError)throw userError;
  if(!user)throw new Error('جلسة الإدارة انتهت. سجّل الدخول مرة أخرى.');
  const {data:admin,error:adminError}=await db.from('admins').select('user_id').eq('user_id',user.id).maybeSingle();
  if(adminError)throw adminError;
  if(!admin)throw new Error('الحساب الحالي لا يملك صلاحية قبول الطلبات.');
  const {data,error}=await db.from('service_orders').update({manager_status:'accepted',accepted_at:new Date().toISOString(),archived_at:null,manager_completed_at:null}).eq('id',id).eq('manager_status','pending').select('id').maybeSingle();
  if(error)throw error;
  if(!data)throw new Error('الطلب لم يعد في قائمة الطلبات الجديدة أو تمت مراجعته بالفعل.');
  showMessage('managerMessage','تم قبول طلب العميل بنجاح. يمكنك إسناد فني له الآن أو لاحقًا.','ok');
  await loadManagerOrders();
  if(window.__elmagikRefreshWorkflow)await window.__elmagikRefreshWorkflow();
 }catch(error){
  console.error('ELmagik customer order acceptance failed:',error);
  showMessage('managerMessage','تعذر قبول الطلب: '+(error?.message||'حدث خطأ غير معروف'),'err');
 }finally{
  if(button){button.disabled=false;button.textContent='قبول الطلب من الإدارة';}
 }
}
async function archiveCustomerOrder(id,button=null){
 if(button){button.disabled=true;button.textContent='جارٍ إنهاء الطلب...';}
 try{
  const {data:{user},error:userError}=await db.auth.getUser();
  if(userError)throw userError;
  if(!user)throw new Error('جلسة الإدارة انتهت. سجّل الدخول مرة أخرى.');
  const {data:admin,error:adminError}=await db.from('admins').select('user_id').eq('user_id',user.id).maybeSingle();
  if(adminError)throw adminError;
  if(!admin)throw new Error('الحساب الحالي لا يملك صلاحية أرشفة الطلبات.');
  const now=new Date().toISOString();
  const {data,error}=await db.from('service_orders').update({status:'completed',manager_status:'completed',archived_at:now,manager_completed_at:now}).eq('id',id).neq('manager_status','completed').select('id').maybeSingle();
  if(error)throw error;
  if(!data)throw new Error('لم يتم نقل الطلب؛ ربما هو مؤرشف بالفعل أو لم يعد متاحًا.');
  showMessage('managerMessage','تم إنهاء الطلب ونقله إلى الأرشيف بنجاح.','ok');
  await loadManagerOrders();
  if(window.__elmagikRefreshWorkflow)await window.__elmagikRefreshWorkflow();
 }catch(error){
  console.error('ELmagik archive customer order failed:',error);
  showMessage('managerMessage','تعذر إنهاء وأرشفة الطلب: '+(error?.message||'حدث خطأ غير معروف'),'err');
 }finally{
  if(button){button.disabled=false;button.textContent='إنهاء الطلب ونقله للأرشيف';}
 }
}
async function saveManagerOrder(id,button=null){
 const btn=button||document.querySelector('[data-save-order="'+id+'"]');
 try{
  const tech=$('tech-'+id),statusInput=$('status-'+id),priceInput=$('price-'+id),noteInput=$('note-'+id);
  if(!tech||!statusInput||!priceInput||!noteInput)throw new Error('تعذر قراءة بيانات الطلب. حدّث الصفحة وحاول مرة أخرى.');
  const assigned=tech.value||null,status=statusInput.value,raw=priceInput.value;
  const quoted_price=raw===''?null:Number(raw),admin_note=noteInput.value.trim()||null;
  if(raw!==''&&(!Number.isFinite(quoted_price)||quoted_price<0))throw new Error('أدخل سعرًا صحيحًا أو اترك خانة السعر فارغة.');
  const needsTechnician=['assigned','accepted','in_progress','completed'].includes(status);
  if(needsTechnician&&!assigned)throw new Error('لا يمكن نقل الطلب لهذه المرحلة قبل اعتماد فني واختياره من قائمة الفني المسؤول.');
  if(assigned&&quoted_price===null)throw new Error('حدد سعر الخدمة قبل إسناد الطلب للفني.');
  let finalStatus=status;
  if(finalStatus==='new'&&assigned)finalStatus='assigned';
  if(btn){btn.disabled=true;btn.textContent='جارٍ حفظ التعديلات...';}
  const {data:current,error:readError}=await db.from('service_orders').select('manager_status,accepted_at').eq('id',id).maybeSingle();
  if(readError)throw readError;
  if(!current)throw new Error('الطلب غير موجود أو لا تملك صلاحية الوصول إليه.');
  const assignedNow=Boolean(assigned);
  const completing=finalStatus==='completed';
  const now=new Date().toISOString();
  const patch={
   assigned_technician:assigned,status:finalStatus,quoted_price,admin_note,
   manager_status:completing?'completed':assignedNow?'accepted':current.manager_status,
   accepted_at:assignedNow?(current.accepted_at||now):current.accepted_at,
   archived_at:completing?now:null,
   manager_completed_at:completing?now:null
  };
  const {data,error}=await db.from('service_orders').update(patch).eq('id',id).select('id').maybeSingle();
  if(error)throw error;
  if(!data)throw new Error('لم يتم تحديث الطلب. تأكد من تسجيل الدخول بحساب المدير وأن صلاحيات الإدارة مفعّلة.');
  showMessage('managerMessage',completing?'تم إنهاء الطلب ونقله إلى الأرشيف بنجاح.':assignedNow?'تم حفظ الطلب وإسناده للفني ونقله إلى الطلبات المقبولة.':'تم حفظ التعديلات بنجاح.','ok');
  await loadManagerOrders();
  if(window.__elmagikRefreshWorkflow)await window.__elmagikRefreshWorkflow();
 }catch(err){
  console.error('ELmagik save manager order failed:',err);
  showMessage('managerMessage','تعذر حفظ الطلب: '+(err?.message||'حدث خطأ غير معروف. حاول مرة أخرى.'),'err');
 }finally{
  if(btn){btn.disabled=false;btn.textContent='حفظ وتحديث الطلب';}
 }
}
async function loadTechOrders(){
 const root=$('techOrders');root.innerHTML='<p class="loader">جارٍ تحميل الطلبات...</p>';
 const {data,error}=await db.from('service_orders').select('*').eq('assigned_technician',activeUser.id).order('created_at',{ascending:false});
 if(error){root.textContent='تعذر تحميل الطلبات: '+error.message;return;}
 if(!data?.length){root.textContent='لا توجد طلبات مسندة إليك حاليًا.';return;}
 root.innerHTML=data.map(o=>{const options=o.status==='assigned'?'<option value="accepted">قبول الطلب</option><option value="in_progress">بدء التنفيذ</option>':o.status==='accepted'?'<option value="in_progress">بدء التنفيذ</option><option value="completed">تم الإنجاز</option>':o.status==='in_progress'?'<option value="completed">تم الإنجاز</option>':'';return '<article class="order-card"><div class="order-head"><b>'+esc(o.display_code)+' · '+esc(o.service_name)+'</b><span class="pill">'+esc(statusNames[o.status]||o.status)+'</span></div><p>العميل: '+esc(o.customer_name)+' · '+esc(o.customer_phone)+'</p><p>العنوان: '+esc(o.address)+'</p><p>التفاصيل: '+esc(o.details||'لا توجد تفاصيل إضافية')+'</p>'+ (options?'<div class="order-actions"><div class="field"><label>تحديث الحالة</label><select id="tech-status-'+esc(o.id)+'">'+options+'</select></div><div class="field"><label>ملاحظات الفني</label><input id="tech-note-'+esc(o.id)+'" maxlength="1000" value="'+esc(o.technician_note||'')+'"></div></div><button class="btn submit" data-tech-save="'+esc(o.id)+'">تحديث الحالة</button>':'<p class="pill">لا توجد إجراءات متاحة لهذا الطلب</p>')+'<button class="btn alt" type="button" data-chat-open="'+esc(o.id)+'">فتح محادثة الطلب</button><section id="chat-panel-'+esc(o.id)+'" class="order-card hide"><div class="order-head"><b>محادثة الطلب</b><button class="btn alt" type="button" data-chat-close="'+esc(o.id)+'">إغلاق</button></div><div id="chat-log-'+esc(o.id)+'" aria-live="polite"></div><form data-chat-form="'+esc(o.id)+'"><div class="field"><textarea id="chat-input-'+esc(o.id)+'" maxlength="2000" required placeholder="اكتب رسالتك..."></textarea></div><button class="btn submit" type="submit">إرسال الرسالة</button></form><p id="chat-notice-'+esc(o.id)+'" class="small" aria-live="polite"></p></section></article>';}).join('');
 root.querySelectorAll('[data-chat-open]').forEach(b=>b.addEventListener('click',()=>openOrderChat(b.dataset.chatOpen)));
 root.querySelectorAll('[data-chat-close]').forEach(b=>b.addEventListener('click',()=>closeOrderChat(b.dataset.chatClose)));
 root.querySelectorAll('[data-chat-form]').forEach(form=>form.addEventListener('submit',e=>sendOrderChatMessage(e,form.dataset.chatForm)));
 root.querySelectorAll('[data-tech-save]').forEach(b=>b.addEventListener('click',()=>saveTechOrder(b.dataset.techSave)));
}
async function saveTechOrder(id){
 const status=$('tech-status-'+id).value;const technician_note=$('tech-note-'+id).value.trim()||null;
 const {error}=await db.from('service_orders').update({status,technician_note}).eq('id',id);
 if(error){showMessage('techMessage','تعذر تحديث الحالة: '+error.message,'err');return;}
 showMessage('techMessage','تم تحديث حالة الطلب.');await loadTechOrders();
}
async function logout(){
 await db.auth.signOut();activeUser=null;activeRole=null;localStorage.removeItem('elmagik-last-role');
 setManagerTabVisible(false);
 $('managerDashboard').classList.add('hide');$('managerLogin').classList.remove('hide');$('managerPassword').value='';
 $('techDashboard').classList.add('hide');$('techLogin').classList.remove('hide');$('techPassword').value='';
 $('techChangePasswordPanel').classList.add('hide');$('techChangePasswordToggle').setAttribute('aria-expanded','false');
}
$('techChangePasswordToggle').addEventListener('click',()=>{
 const panel=$('techChangePasswordPanel'),open=panel.classList.contains('hide');
 panel.classList.toggle('hide',!open);$('techChangePasswordToggle').setAttribute('aria-expanded',open?'true':'false');
 if(open)$('techCurrentPassword').focus();
});
$('techChangePasswordForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const current=$('techCurrentPassword').value,next=$('techChangeNewPassword').value,confirm=$('techChangeConfirmPassword').value,btn=$('techChangePasswordSave');
 if(next.length<8){showMessage('techChangePasswordMessage','كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.','err');return;}
 if(next!==confirm){showMessage('techChangePasswordMessage','تأكيد كلمة المرور غير مطابق.','err');return;}
 if(current===next){showMessage('techChangePasswordMessage','اختر كلمة مرور مختلفة عن الحالية.','err');return;}
 btn.disabled=true;btn.textContent='جارٍ تغيير كلمة المرور...';
 try{
  const {data:{user},error:userError}=await db.auth.getUser();
  if(userError||!user||activeRole!=='technician')throw new Error('يجب تسجيل الدخول بحساب الفني أولًا.');
  if(!user.email)throw new Error('لا يوجد بريد إلكتروني مرتبط بحساب الفني. تواصل مع الإدارة.');
  const {error:verifyError}=await db.auth.signInWithPassword({email:user.email,password:current});
  if(verifyError)throw new Error('كلمة المرور الحالية غير صحيحة.');
  const {error:updateError}=await db.auth.updateUser({password:next});
  if(updateError)throw updateError;
  $('techChangePasswordForm').reset();
  showMessage('techChangePasswordMessage','تم تغيير كلمة المرور بنجاح.','ok');
 }catch(err){showMessage('techChangePasswordMessage','تعذر تغيير كلمة المرور: '+(err.message||'حاول مرة أخرى.'),'err');}
 finally{btn.disabled=false;btn.textContent='حفظ كلمة المرور';}
});
$('managerLogout').addEventListener('click',logout);$('techLogout').addEventListener('click',logout);
restoreSavedSession();
document.querySelectorAll('[data-manager-section]').forEach(button=>button.addEventListener('click',()=>{
 const target=button.dataset.managerSection;
 ['orders','applications','password'].forEach(name=>{
  $('manager'+(name==='orders'?'Orders':name==='applications'?'Applications':'Password')+'Section').classList.toggle('hide',name!==target);
  button.parentElement.querySelector('[data-manager-section="'+name+'"]').classList.toggle('alt',name!==target);
 });
 if(target==='orders')loadManagerOrders();
 if(target==='applications')loadManagerApplications();
}));
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}
