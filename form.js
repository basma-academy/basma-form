/* ============================================================
   استمارة التسجيل — الإرسال إلى Firestore (مجموعة applications)
   ============================================================ */

(function () {
  'use strict';

  var form = document.getElementById('applyForm');
  var successBox = document.getElementById('successBox');
  var submitBtn = document.getElementById('submitBtn');
  var formError = document.getElementById('formError');
  var toastEl = document.getElementById('toast');
  var db = null;

  document.getElementById('yr').textContent = new Date().getFullYear();

  /* ---------- كود المسوّق من اللينك (?ref=xxx) ---------- */
  var refState = { code: '', name: '' };
  function applyRef() {
    var code = (new URLSearchParams(location.search).get('ref') || '').trim().toLowerCase();
    var chip = document.getElementById('refChip');
    var wrap = document.getElementById('referredWrap');
    if (!code || !db) { if (wrap) wrap.hidden = false; return; }
    db.collection('marketers').doc(code).get().then(function (doc) {
      if (doc.exists && doc.data().active !== false) {
        refState.code = code;
        refState.name = doc.data().name || code;
        document.getElementById('marketerCode').value = code;
        document.getElementById('marketerName').value = refState.name;
        document.getElementById('refName').textContent = refState.name;
        chip.hidden = false;
        wrap.hidden = true;
      } else {
        wrap.hidden = false;
      }
    }).catch(function () { wrap.hidden = false; });
  }

  /* تهيئة Firebase */
  try {
    firebase.initializeApp(window.BASMA_FIREBASE);
    db = firebase.firestore();
  } catch (e) {
    db = null;
  }

  applyRef();

  function toast(text, kind) {
    toastEl.textContent = text;
    toastEl.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(function () { toastEl.className = 'toast'; }, 3600);
  }

  function setErr(key, msg) {
    var box = document.querySelector('.err[data-for="' + key + '"]');
    var input = document.getElementById(key);
    if (box) box.textContent = msg || '';
    var field = input && input.closest('.field');
    if (field) field.classList.toggle('invalid', !!msg);
  }

  function clearErrs() {
    ['nameAr', 'nameEn', 'email', 'whatsapp', 'password', 'year', 'studyWhat', 'track'].forEach(function (k) { setErr(k, ''); });
  }

  /* 05xxxxxxxx / +9665xxxxxxxx / 9665xxxxxxxx → 9665xxxxxxxx */
  function normalizePhone(raw) {
    var d = String(raw || '').replace(/[^\d+]/g, '');
    d = d.replace(/^\+/, '');
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.indexOf('966') === 0) d = d.slice(3);
    d = d.replace(/^0+/, '');
    if (d.length === 9 && d.charAt(0) === '5') return '966' + d;
    if (d.length === 12 && d.indexOf('966') === 0) return d;
    return '';
  }


  /* ينشئ حساب Auth في تطبيق ثانوي عشان ما يخرّجش أحد من الجلسة */
  function createAccount(email, password) {
    return new Promise(function (resolve) {
      var app2;
      try { app2 = firebase.initializeApp(window.BASMA_FIREBASE, 'apply-' + Date.now()); }
      catch (e) { resolve(''); return; }
      app2.auth().createUserWithEmailAndPassword(email, password).then(function (cred) {
        var uid = cred.user.uid;
        return app2.auth().signOut().then(function () { resolve(uid); });
      }).catch(function () { resolve(''); });
    });
  }

  function validate(data) {
    clearErrs();
    var ok = true;
    if (!data.nameAr || data.nameAr.length < 3) { setErr('nameAr', 'اكتب الاسم بالعربي كامل'); ok = false; }
    if (!data.nameEn || data.nameEn.length < 3) { setErr('nameEn', 'اكتب الاسم بالإنجليزي كامل'); ok = false; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) { setErr('email', 'الإيميل ما يبان صحيح، تأكد منه'); ok = false; }
    if (!normalizePhone(data.whatsapp)) { setErr('whatsapp', 'رقم الواتساب ما يبان صحيح، اكتبه زي 05xxxxxxxx'); ok = false; }
    if (!data.year) { setErr('year', 'اختر السنة الدراسية'); ok = false; }
    if (!data.studyWhat) { setErr('studyWhat', 'اكتب إيش يدرس الحين'); ok = false; }
    if (!data.track) { setErr('track', 'اكتب التخصص اللي تبي تدرسه'); ok = false; }
    if (!data.password || data.password.length < 6) { setErr('password', 'الباسورد لازم ٦ أحرف على الأقل'); ok = false; }
    return ok;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    formError.hidden = true;

    var data = {
      nameAr: form.nameAr.value.trim(),
      nameEn: form.nameEn.value.trim(),
      email: form.email.value.trim(),
      whatsapp: form.whatsapp.value.trim(),
      year: form.year.value,
      studyWhat: form.studyWhat.value.trim(),
      track: form.track.value.trim(),
      password: form.password.value,
      marketerCode: refState.code,
      marketerName: refState.name,
      referredBy: (form.referredBy && form.referredBy.value || '').trim(),
      note: form.note.value.trim()
    };

    /* فخ السبام: لو أحد عبّاه نتجاهل الطلب بهدوء */
    if (form.hp.value) { showSuccess(); return; }

    if (!validate(data)) {
      var first = document.querySelector('.field.invalid input, .field.invalid select');
      if (first) first.focus();
      toast('راجع الحقول اللي فيها ملاحظات', 'error');
      return;
    }

    var phone = normalizePhone(data.whatsapp);
    submitBtn.disabled = true;
    submitBtn.textContent = 'جاري الإرسال…';

    var payload = {
      nameAr: data.nameAr,
      nameEn: data.nameEn,
      email: data.email.toLowerCase(),
      whatsapp: phone,
      year: data.year,
      studyWhat: data.studyWhat,
      track: data.track,
      status: 'new',
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (data.note) payload.note = data.note;
    if (data.marketerCode) { payload.marketerCode = data.marketerCode; payload.marketerName = data.marketerName; }
    if (data.referredBy) payload.referredBy = data.referredBy;

    /* ١) ننشئ حساب الطالب بباسوره على Firebase Auth (مش بنخزّن الباسورد في Firestore)
       ٢) الحساب يفضل من غير صلاحيات لين يوسف يوافق من اللوحة ويطلع له ملف طالب */
    createAccount(data.email.toLowerCase(), data.password).then(function (uid) {
      if (uid) payload.applicantUid = uid;
      return db.collection('applications').add(payload);
    }).then(function () {
      showSuccess();
    }).catch(function (err) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'أرسل الطلب';
      var msg = (err && err.code === 'permission-denied')
        ? 'ما قدرنا نستلم طلبك الحين. جرّب مرة ثانية، وإذا تكرر كلمنا على الواتساب.'
        : 'صار خطأ في الإرسال. تأكد من الإنترنت وجرّب مرة ثانية.';
      formError.textContent = msg;
      formError.hidden = false;
      toast('ما انرسل الطلب', 'error');
      console.error(err);
    });
  });

  function showSuccess() {
    form.hidden = true;
    successBox.hidden = false;
    successBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  document.getElementById('againBtn').addEventListener('click', function () {
    form.reset();
    clearErrs();
    form.hidden = false;
    successBox.hidden = true;
    submitBtn.disabled = false;
    submitBtn.textContent = 'أرسل الطلب';
    formError.hidden = true;
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  /* نشيل الخطأ أول ما يكتب المستخدم */
  ['nameAr', 'nameEn', 'email', 'whatsapp', 'password', 'year', 'studyWhat', 'track'].forEach(function (k) {
    var input = document.getElementById(k);
    if (!input) return;
    input.addEventListener('input', function () { setErr(k, ''); });
    input.addEventListener('change', function () { setErr(k, ''); });
  });
})();
