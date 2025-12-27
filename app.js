/* ========== عناصر DOM ========== */
const resultBox     = document.getElementById('resultBox');
const copyBtn       = document.getElementById('copyBtn');
const copyToast     = document.getElementById('copyToast');

const receiverName  = document.getElementById('receiverName');
const receiverCode  = document.getElementById('receiverCode');
const deputyName    = document.getElementById('deputyName');
const deputyCode    = document.getElementById('deputyCode');
const receiverErr   = document.getElementById('receiverErr');
const deputyErr     = document.getElementById('deputyErr');

const dropArea      = document.getElementById('dropArea');
const imgInput      = document.getElementById('imgInput');

const rowsEl        = document.getElementById('rows');
const addRowBtn     = document.getElementById('addRowBtn');

const clearBtn      = document.getElementById('clearBtn');

const drawer        = document.getElementById('drawer');
const drawerBackdrop= document.getElementById('drawerBackdrop');
const drawerClose   = document.getElementById('drawerClose');
const drawerSave    = document.getElementById('drawerSave');
const dName         = document.getElementById('dName');
const dCode         = document.getElementById('dCode');
const dState        = document.getElementById('dState');
const dLoc          = document.getElementById('dLoc');

let editingIndex = null;   // null = إضافة، رقم = تعديل

/* ========== بيانات ========== */
let rows = []; // {name, code, state, loc}

const stateBadgeClass = state => {
  switch (state) {
    case 'في الميدان':       return 'state-midan';
    case 'مشغول':            return 'state-busy';
    case 'مشغول - تدريب':    return 'state-train';
    case 'مشغول - اختبار':   return 'state-test';
    case 'خارج الخدمة':      return 'state-off';
    default:                  return '';
  }
};

/* ========== Sanitizers ========== */
function sanitizeCode(input){
  let t = (input||'').toString().toUpperCase()
    .replace(/[Oo]/g,'0').replace(/[Il]/g,'1')
    .replace(/\s+/g,'')
    .trim();
  // allow DA2, N-2, DS 2
  const m = t.match(/^(DS|DA|AD|D|N|C|T|V|A)-?(\d{1,4})$/);
  if (m) return m[1] + m[2];
  return t.replace(/[^A-Z0-9]/g,'');
}

function sanitizeArabicName(input){
  let t = (input||'').toString()
    .replace(/[\u200e\u200f\u202a-\u202e]/g,'')
    .replace(/[0-9]/g,' ')
    .replace(/[•·●]/g,' ')
    .replace(/[~`!@#$%^&*()_+=\[\]{};:'"\\|<>\/?،,.؟…]/g,' ')
    .replace(/\s+/g,' ')
    .trim();

  // keep arabic letters + spaces
  let only = t.replace(/[^\u0600-\u06FF\s]/g,' ').replace(/\s+/g,' ').trim();

  // Heuristic: fix glued two-word Arabic names like "مظلومادم" -> "مظلوم ادم"
  const base = (only || t).trim();
  const compact = base.replace(/\s+/g,'');
  if (compact && !base.includes(' ') && compact.length >= 6){
    const commons = ['ادم', 'أدم', 'احمد', 'أحمد', 'يوسف', 'محمد', 'عمر', 'خالد', 'سعد', 'سامي', 'فارس', 'بدر', 'زمان', 'راشد', 'نواف', 'سياف', 'هاروتو', 'هارتو', 'جابر', 'ماجد', 'عزام', 'عبدالله', 'عبدالرحمن', 'عبدالعزيز', 'عبدالحميد', 'عبداللطيف', 'عبدالملك', 'مصطفى', 'سلمان', 'وسام', 'وليد', 'دانيال', 'انور', 'أنور'];
    for (const nm of commons){
      const nm2 = nm.replace(/\s+/g,'');
      if (nm2.length >= 3 && compact.endsWith(nm2) && compact.length > nm2.length + 2){
        const left = compact.slice(0, compact.length - nm2.length);
        only = (left + ' ' + nm2).trim();
        break;
      }
    }
  }

  return only || t;
}


/* ========== انترو ========== */
window.addEventListener('load', () => {
  // مجرد تحميل، الانترو يختفي بأنيميشن CSS
});

/* ========== التوست ========== */
function showToast() {
  copyToast.style.opacity = '1';
  setTimeout(() => copyToast.style.opacity = '0', 1200);
}

/* ========== نسخ النتيجة ========== */
copyBtn.addEventListener('click', () => {
  navigator.clipboard.writeText(resultBox.value || '')
    .then(showToast);
});

/* ========== التحقق من المستلم/النائب ========== */
function checkNames() {
  const rOk = receiverName.value.trim() && receiverCode.value.trim();
  const dOk = deputyName.value.trim()   && deputyCode.value.trim();
  receiverErr.style.display = rOk ? 'none' : 'block';
  deputyErr.style.display   = dOk ? 'none' : 'block';
  return rOk && dOk;
}



/* ========== توليد النتيجة ========== */
function buildResult() {
  const rName = (receiverName.value || '').trim();
  const rCode = sanitizeCode(receiverCode.value || '');
  const dName = (deputyName.value || '').trim();
  const dCode = sanitizeCode(deputyCode.value || '');

  // تصفية الصفوف الصحيحة
  const valid = (rows || []).filter(r => r && (r.name||'').trim() && sanitizeCode(r.code||''));
  const outOfService = valid.filter(r => r.state === 'خارج الخدمة');

  // في الميدان = كل شيء ما عدا خارج الخدمة + لا نحسب المستلم
  const inField = valid.filter(r => r.state !== 'خارج الخدمة' && sanitizeCode(r.code) !== rCode);

  // توزيع حسب الموقع
  const byLoc = { 'لوس': [], 'ساندي': [], 'بوليتو': [] };
  inField.forEach(r => {
    const loc = r.loc || 'لوس';
    if (byLoc[loc]) byLoc[loc].push(r);
  });

  // صيغة عرض السطر + حالة (لو مشغول/تدريب/اختبار...)
  const fmtLine = (r) => {
    const name = sanitizeArabicName(r.name) || (r.name||'').trim();
    const code = sanitizeCode(r.code);
    const state = r.state || 'في الميدان';
    const suffix = (state && state !== 'في الميدان') ? ` ( ${state} )` : '';
    return `${name} | ${code}${suffix}`;
  };

  const lines = [];
  lines.push('📌 استلام العمليات 📌', '');

  lines.push(`المستلم :  ${rName}${rCode ? ' | ' + rCode : ''}`, '');
  lines.push(`النائب : ${dName}${dCode ? ' | ' + dCode : ''}`, '');

  lines.push(`عدد و اسماء الوحدات الاسعافيه في الميدان :{${inField.length}}`, '');

  // أقسام المستشفيات
  ['لوس','ساندي','بوليتو'].forEach(loc=>{
    lines.push(`🏥 مستشفى ${loc}`);
    (byLoc[loc] || []).forEach(r => lines.push(fmtLine(r)));
    lines.push(''); // سطر فارغ بعد كل قسم
  });

  lines.push(`خارج الخدمة : (${outOfService.length})`, '');
  lines.push('🎙️ تم استلام العمليات و جاهزون للتعامل مع البلاغات', '');
  lines.push('الملاحظات : تحديث');

  resultBox.value = lines.join('\n');
}



/* ========== رسم صف ========== */
function renderRows(){
  rowsEl.innerHTML = '';
  rows.forEach((r, i) => {
    const row = document.createElement('div');
    row.className = 'row-item';

    const sBadge = document.createElement('div');
    sBadge.className = `state-badge ${stateBadgeClass(r.state)}`;
    sBadge.textContent = r.state;

    const chipCode = document.createElement('div');
    chipCode.className = 'chip';
    chipCode.textContent = r.code || '—';

    const nameBox = document.createElement('div');
    nameBox.className = 'chip';
    nameBox.textContent = r.name;

    const chipLoc = document.createElement('div');
    chipLoc.className = 'chip';
    chipLoc.textContent = r.loc;

    const editBtn = document.createElement('button');
    editBtn.className = 'btn';
    editBtn.textContent = 'تعديل';
    editBtn.addEventListener('click', ()=> openDrawer(i));

    const delBtn = document.createElement('button');
    delBtn.className = 'btn del';
    delBtn.textContent = 'حذف';
    delBtn.addEventListener('click', ()=>{
      rows.splice(i,1);
      renderRows();
      buildResult();
    });

    row.append(sBadge, chipCode, nameBox, chipLoc, editBtn, delBtn);
    rowsEl.appendChild(row);
  });
}

/* ========== إضافة سطر (زر) ========== */
addRowBtn.addEventListener('click', (e)=>{ e.preventDefault(); openDrawer(null); });

/* ========== الدروار: فتح/إغلاق ========== */
function openDrawer(index){
  editingIndex = index;
  if (index == null){
    dName.value = ''; dCode.value = '';
    dState.value= 'في الميدان';
    dLoc.value  = 'لوس';
  } else{
    const r = rows[index];
    dName.value = r.name;
    dCode.value = r.code;
    dState.value= r.state;
    dLoc.value  = r.loc;
  }
  drawer.classList.add('open');
  drawerBackdrop.classList.add('show');
}
function closeDrawer(){
  drawer.classList.remove('open');
  drawerBackdrop.classList.remove('show');
}
drawerClose.addEventListener('click', (e)=>{ e.preventDefault(); closeDrawer(); });
drawerBackdrop.addEventListener('click', (e)=>{ e.preventDefault(); closeDrawer(); });

/* ========== حفظ من الدروار ========== */
drawerSave.addEventListener('click', (e)=>{ e.preventDefault();
  const r = {
    name: dName.value.trim(),
    code: normalizeCode(dCode.value),
    state:dState.value,
    loc:  dLoc.value
  };
  if(!r.name){ dName.focus(); return; }

  if (editingIndex == null) rows.push(r);
  else rows[editingIndex] = r;

  closeDrawer();
  renderRows();
  buildResult();
});

/* ========== تفريغ الكل ========== */
clearBtn.addEventListener('click', (e)=>{ e.preventDefault();
  if (!confirm('سيتم مسح جميع البيانات والنتيجة. هل أنت متأكد؟')) return;
  receiverName.value = '';
  receiverCode.value = '';
  deputyName.value   = '';
  deputyCode.value   = '';
  rows = [];
  renderRows();
  resultBox.value = '';
});

/* ========== OCR: لصق/رفع/سحب ========== */
function handleFiles(files){
  const f = files?.[0];
  if (f) runOCR(f);
}
imgInput.addEventListener('change', e=> handleFiles(e.target.files));

/* لصق */
window.addEventListener('paste', e=>{
  const items = e.clipboardData?.items || [];
  for (const it of items){
    if (it.type?.startsWith('image/')){
      handleFiles([it.getAsFile()]);
      e.preventDefault();
      break;
    }
  }
});

/* سحب وإفلات */
;['dragenter','dragover'].forEach(ev=>{
  dropArea.addEventListener(ev, e=>{
    e.preventDefault(); e.stopPropagation();
    dropArea.classList.add('dragging');
  }, false);
});
;['dragleave','drop'].forEach(ev=>{
  dropArea.addEventListener(ev, e=>{
    e.preventDefault(); e.stopPropagation();
    dropArea.classList.remove('dragging');
  }, false);
});
dropArea.addEventListener('drop', e=>{
  handleFiles(e.dataTransfer?.files);
});

/* ========== OCR ========== */
async function runOCR(file){
  dropArea.textContent = '... جاري استخراج النص ...';
  const mode = document.querySelector('input[name="mergeMode"]:checked')?.value || 'replace';

  try{
    const pre = await preprocessImage(file);

    const { data } = await Tesseract.recognize(pre, 'ara+eng', {
      logger: m => { if (m.status==='recognizing text') dropArea.textContent = `... جاري الاستخراج ${Math.round(m.progress*100)}%`; }
    });

    const lines = (data.text||'').split('\n')
      .map(cleanLine)
      .filter(Boolean);

    const parsed = lines.map(parseLine).filter(p=>p && p.name);

    if (mode==='replace') rows = parsed;
    else rows = rows.concat(parsed);

    renderRows();
    buildResult();
  } catch(e){
    console.error(e);
    alert('تعذّر استخراج النص. جرّب صورة أوضح.');
  } finally{
    dropArea.innerHTML = `اسحب وأفلت صورة هنا، أو الصقها بـ <b>Ctrl+V</b>`;
  }
}

/* تنظيف سطر */
function cleanLine(s){
  s = s.replace(/[\u200E\u200F\u202A-\u202E]/g,''); // علامات اتجاه
  s = s.replace(/[“”\"';:،؛]/g,' ').replace(/\s+/g,' ').trim();
  return s;
}

/* تطبيع الكود */
function normalizeCode(t){
  if (!t) return '';
  t = String(t).toUpperCase().replace(/[Oo]/g,'0').replace(/[Il]/g,'1').trim();
  t = t.replace(/\s+/g,'');
  const m = t.match(/^([A-Z]{1,3})-?(\d{1,4})$/);
  if (m) return m[1] + m[2];
  return t;
}

/* قراءة سطر (اسم/كود) */
function parseLine(line){
  let name='', code='';

  if (line.includes('|')){
    const [a,b] = line.split('|').map(s=>s.trim());
    if (/^[A-Za-z0-9\-]+$/.test(a)) { code = normalizeCode(a); name=b; }
    else if (/^[A-Za-z0-9\-]+$/.test(b)) { code = normalizeCode(b); name=a; }
    else { name=line; }
  } else {
    const parts = line.split(' ');
    const last  = parts[parts.length-1];
    if (/^[A-Za-z0-9\-]+$/.test(last)) {
      code = normalizeCode(last);
      name = parts.slice(0,-1).join(' ');
    } else {
      name = line;
    }
  }

  return { name, code, state:'في الميدان', loc:'لوس' };
}

/* تحسين صورة (رمادي/تباين بسيط) */
function preprocessImage(file){
  return new Promise((resolve, reject)=>{
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = ()=>{
      const maxW = 1600;
      let w=img.width, h=img.height;
      if (w>maxW){ h=Math.round(h*(maxW/w)); w=maxW; }
      const c = document.createElement('canvas'); c.width=w; c.height=h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img,0,0,w,h);
      const data = ctx.getImageData(0,0,w,h);
      const d = data.data;
      for (let i=0;i<d.length;i+=4){
        const g = 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2];
        d[i]=d[i+1]=d[i+2]=g;
      }
      ctx.putImageData(data,0,0);
      c.toBlob(b=>{ URL.revokeObjectURL(url); resolve(b); }, 'image/png', 0.95);
    };
    img.onerror = e=>{ URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}

/* تحديث النتيجة عند تغيّر حقول الأسماء */
[receiverName,receiverCode,deputyName,deputyCode]
  .forEach(el=> el.addEventListener('input', buildResult));