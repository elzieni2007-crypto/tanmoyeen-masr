const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {onDocumentCreated, onDocumentWritten} = require("firebase-functions/v2/firestore");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const {initializeApp} = require("firebase-admin/app");
const {getFirestore, FieldValue} = require("firebase-admin/firestore");
const {getAuth} = require("firebase-admin/auth");
const {setGlobalOptions} = require("firebase-functions/v2");

// حماية من إغراق الـ functions بطلبات (وفواتير مفاجئة): أقصى عدد نسخ شغالة في نفس الوقت لكل function
setGlobalOptions({maxInstances: 10});

initializeApp();
const db = getFirestore();

const ONESIGNAL_REST_API_KEY = defineSecret("ONESIGNAL_REST_API_KEY");
const ONESIGNAL_APP_ID = "8dfa5d04-3fc5-448d-b72d-52d2ed5dc5d9";
const PUBLIC_APP_URL =
  "https://elzieni2007-crypto.github.io/tanmoyeen-masr/";

function norm(v) {
  return String(v || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\u0600-\u06FFa-z0-9]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function duplicateKey(job) {
  const link = norm(job.link);

  if (link) {
    return "url:" + link;
  }

  return (
    "job:" +
    [
      norm(job.org),
      norm(job.title),
      norm(job.gov),
      norm(job.dl),
    ].join("|")
  );
}

exports.ingestJob = onCall(
  {region: "europe-west1"},
  async (request) => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "يجب تسجيل الدخول أولا"
      );
    }

    const incoming = request.data && request.data.job;

    if (!incoming || !incoming.title || !incoming.org) {
      throw new HttpsError(
        "invalid-argument",
        "المسمى الوظيفي والجهة مطلوبان"
      );
    }

    const job = {
      title: String(incoming.title).trim(),
      org: String(incoming.org).trim(),
      gov: String(incoming.gov || "").trim(),
      type: String(incoming.type || "دوام كامل").trim(),
      sec: String(incoming.sec || "").trim(),
      sal: String(incoming.sal || "").trim(),
      dl: String(incoming.dl || "").trim(),
      contact: String(incoming.contact || "").trim(),
      desc: String(incoming.desc || "").trim(),
      link: String(incoming.link || "").trim(),
      source: String(
        incoming.source || "استيراد تنمويين مصر"
      ).trim(),

      ownerUid: request.auth.uid,
      submittedBy: request.auth.uid,
      submittedByEmail: request.auth.token.email || "",

      status: "pending",
      importMethod: "firebase_function",

      timestamp: FieldValue.serverTimestamp(),
      importedAt: FieldValue.serverTimestamp(),
    };

    job.duplicateKey = duplicateKey(job);

    const published = await db
      .collection("jobs")
      .where("duplicateKey", "==", job.duplicateKey)
      .limit(1)
      .get();

    if (!published.empty) {
      return {
        duplicate: true,
        duplicateOf: published.docs[0].id,
        collection: "jobs",
      };
    }

    const pending = await db
      .collection("pending_jobs")
      .where("duplicateKey", "==", job.duplicateKey)
      .limit(1)
      .get();

    if (!pending.empty) {
      return {
        duplicate: true,
        duplicateOf: pending.docs[0].id,
        collection: "pending_jobs",
      };
    }

    const ref = await db
      .collection("pending_jobs")
      .add(job);

    return {
      duplicate: false,
      id: ref.id,
      collection: "pending_jobs",
    };
  }
);

async function assertAdmin(request) {
  if (!request.auth) {
    throw new HttpsError(
      "unauthenticated",
      "يجب تسجيل الدخول أولا"
    );
  }

  const email = String(
    request.auth.token.email || ""
  ).toLowerCase();

  if (email !== "elzieni2007@gmail.com" || request.auth.token.email_verified !== true) {
    throw new HttpsError(
      "permission-denied",
      "حساب الإدارة فقط يمكنه نشر الوظائف"
    );
  }
}

exports.approveJob = onCall(
  {region: "europe-west1"},
  async (request) => {
    await assertAdmin(request);

    const pendingId = String(
      request.data?.pendingId || ""
    ).trim();

    if (!pendingId) {
      throw new HttpsError(
        "invalid-argument",
        "pendingId مطلوب"
      );
    }

    const pendingRef = db
      .collection("pending_jobs")
      .doc(pendingId);

    const snap = await pendingRef.get();

    if (!snap.exists) {
      throw new HttpsError(
        "not-found",
        "الإعلان المعلق غير موجود"
      );
    }

    const p = snap.data() || {};

    if (p.status !== "pending") {
      return {
        ok: false,
        status: p.status || "unknown",
      };
    }

    const key = p.duplicateKey || duplicateKey(p);

    const existing = await db
      .collection("jobs")
      .where("duplicateKey", "==", key)
      .limit(1)
      .get();

    if (!existing.empty) {
      await pendingRef.update({
        status: "rejected",
        rejectionReason: "duplicate",
        updatedAt: FieldValue.serverTimestamp(),
      });

      return {
        ok: false,
        duplicate: true,
      };
    }

    const job = Object.assign({}, p, {
      status: "approved",
      publishedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      approvedBy: request.auth.uid,
      approvedByEmail:
        request.auth.token.email || "",
    });

    delete job.fbId;

    const ref = await db
      .collection("jobs")
      .add(job);

    await pendingRef.update({
      status: "approved",
      publishedJobId: ref.id,
      approvedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      ok: true,
      id: ref.id,
    };
  }
);

// ============ إشعارات OneSignal ============
// السيجمنت الافتراضي في تطبيقات OneSignal الجديدة اسمه "Total Subscriptions"،
// والقديمة "Subscribed Users" — بنجرب الأول وبعدين التاني.
const SEGMENTS = ["Total Subscriptions", "Subscribed Users"];
const PUSH_GAP_MS = 2 * 60 * 1000; // أقل فاصل بين إشعارين فرديين
const pushStateRef = () => db.collection("settings").doc("push_state");

async function sendOneSignal({title, message, url, topic, subscriptionIds, filters}) {
  // تنظيف المفتاح من أي مسافات أو سطر جديد اتلصق معاه
  const key = String(ONESIGNAL_REST_API_KEY.value() || "").trim().replace(/^(Key|Basic)\s+/i, "");
  if (!key) throw new Error("ONESIGNAL_REST_API_KEY is not configured");

  // المفاتيح الجديدة (os_v2_...) بتستخدم "Key"، والقديمة (Legacy REST API Key) بتستخدم "Basic"
  const schemes = /^os_v2_/i.test(key) ? ["Key", "Basic"] : ["Basic", "Key"];
  let lastError = "";
  for (const scheme of schemes) {
    const targets = (subscriptionIds || filters) ? [null] : SEGMENTS;
    for (const segment of targets) {
      const response = await fetch("https://api.onesignal.com/notifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": scheme + " " + key,
        },
        body: JSON.stringify({
          app_id: ONESIGNAL_APP_ID,
          target_channel: "push",
          ...(subscriptionIds ? {include_subscription_ids: subscriptionIds} :
            filters ? {filters} : {included_segments: [segment]}),
          headings: {en: title, ar: title},
          contents: {en: message, ar: message},
          // web_url للمتصفح، و data للتطبيق: أغلب أدوات تغليف التطبيقات بتفتح الرابط ده جوه التطبيق
          web_url: url,
          data: {url: url, targetUrl: url},
          android_group: "tanmoyeen",
          web_push_topic: topic || "tanmoyeen-new",
          ttl: 3 * 24 * 60 * 60,
        }),
      });
      const body = await response.text();
      if (response.ok && !/invalid_segments|not found/i.test(body)) {
        console.log("OneSignal ok", scheme, segment, body);
        return body;
      }
      lastError = `OneSignal ${response.status} (${segment}, ${scheme}, key ${key.slice(0, 10)}… len ${key.length}): ${body}`;
      console.warn(lastError);
      if (response.status === 401 || response.status === 403) break; // المفتاح نفسه مرفوض — جرّب الصيغة التانية
    }
  }
  throw new Error(lastError);
}

function clip(s, n) {
  s = String(s || "").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

// بيعلّم المستند إن الإشعار اتبعت (عشان مايتبعتش مرتين)، وبيطبق الفاصل الزمني.
// يرجّع "send" أو "queued" أو "skip".
async function claimPush(docRef, kind) {
  return db.runTransaction(async (tx) => {
    const [docSnap, stateSnap] = await Promise.all([tx.get(docRef), tx.get(pushStateRef())]);
    if (!docSnap.exists || docSnap.get("pushSentAt") || docSnap.get("pushQueuedAt")) return "skip";
    const st = stateSnap.exists ? stateSnap.data() : {};
    const last = st.lastSentAt && st.lastSentAt.toMillis ? st.lastSentAt.toMillis() : 0;
    const now = Date.now();
    if (now - last < PUSH_GAP_MS) {
      const field = kind === "tender" ? "queuedTenders" : "queuedJobs";
      tx.set(pushStateRef(), {[field]: FieldValue.increment(1)}, {merge: true});
      tx.update(docRef, {pushQueuedAt: FieldValue.serverTimestamp()});
      return "queued";
    }
    tx.set(pushStateRef(), {lastSentAt: FieldValue.serverTimestamp()}, {merge: true});
    tx.update(docRef, {pushSentAt: FieldValue.serverTimestamp()});
    return "send";
  });
}

// ============ الإشعارات المخصصة (المجال + المحافظة) ============
// اللي ماخصصوش (مفيش عندهم تاج prefs) بيوصلهم كل حاجة زي الأول.
// واللي خصصوا، تفضيلاتهم في push_prefs/{subscriptionId} وبيوصلهم اللي يناسبهم بس.
function normAr(s) {
  return String(s || "").toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/\s+/g, " ").trim();
}
function isRemote(place) { return /بعد|اونلاين|online|remote/.test(normAr(place)); }
function placeMatches(place, govs) {
  if (!govs || !govs.length) return true;
  if (!place || isRemote(place)) return true;
  const p = normAr(place);
  return govs.some((g) => p.includes(normAr(g)));
}
// نفس تصنيف الوظائف اللي في التطبيق (8 مجالات)، عشان المجالات القديمة والجديدة تتطابق
const CAT_RULES=[
 ['المالية والمحاسبة والمراجعة',/financ(e|ial)\b|\baccount(ant|ants|ing|s)?\b|audit|budget|treasur|payroll|cashier|\brisk\b|compliance|internal control|مال(ي|ية)|محاسب|مراجع|ميزاني|خزين|رواتب/i],
 ['المشتريات وسلاسل الإمداد واللوجستيات',/procure|supply|logistic|purchas|warehouse|fleet|driver|store ?keeper|سائق|مشتريات|توريد|إمداد|امداد|لوجست|مخاز?ن/i],
 ['الموارد البشرية والشؤون الإدارية',/\bHR\b|human resource|recruit|talent|\badmin\b|administrati(on|ve)|office manager|reception|secretar|موارد بشرية|الموارد البشرية|شؤون إدارية|الشؤون الإدارية|إداري|اداري|سكرتار|توظيف|شؤون العاملين/i],
 ['المتابعة والتقييم والمساءلة والتعلم',/\bM&E\b|\bMEAL\b|\bMEL\b|monitoring|evaluation|accountability|data analy|رصد|تقييم|متابعة|مساءلة|مساءله/i],
 ['المنح والشراكات وتطوير الموارد',/\bgrants?\b|partnership|resource mobili|fundrais|donor relation|business development|proposal writ|منح|شراكات|شراكة|تطوير الموارد|تنمية الموارد|جمع التبرعات|تبرعات|تمويل/i],
 ['الاتصال والإعلام والعلاقات العامة',/communicat|media|public relation|\bPR\b|advocacy|content|marketing|visibility|إعلام|اعلام|اتصال|علاقات عامة|تواصل|محتوى|تسويق|مناصرة/i],
 ['تكنولوجيا المعلومات والتحول الرقمي',/\bIT\b|\bICT\b|information tech|software|developer|digital|database|system admin|data (management|engineer)|تكنولوجيا|برمج|رقمي|نظم معلومات|قواعد بيانات/i],
 ['المشروعات والبرامج',/project|program|coordinator|case ?work|field|مشروع|مشروعات|مشاريع|برنامج|برامج|منسق|ميداني|health|educat|protection|nutrition|livelihood|gender|youth|WASH|shelter|psychosocial|empower|rights|refugee|migra|climate|environment|صح(ة|ي)|تعليم|حماية|تمكين|حقوق|لاجئ|بيئ|زراع|تغذية|إغاثة|نوع اجتماعي|شباب|مجتمع|طفل|المرأة/i]
];
function catOf(t) {
  t = String(t || "");
  if (!t) return "";
  for (const [c, re] of CAT_RULES) if (t === c) return c;
  for (const [c, re] of CAT_RULES) if (re.test(t)) return c;
  return "";
}
function sectorMatches(sec, secs, title) {
  if (!secs || !secs.length) return true;
  const jc = catOf(title) || catOf(sec);
  if (jc) {
    if (secs.some((x) => catOf(x) === jc)) return true;
  }
  if (!sec) return !jc;
  const s = normAr(sec);
  return secs.some((x) => { const n = normAr(x); return s.includes(n) || n.includes(s); });
}
async function matchedSubscriptions(kind, item) {
  const snap = await db.collection("push_prefs").where(kind === "tender" ? "tenders" : "jobs", "==", true).get();
  const ids = [];
  snap.forEach((d) => {
    const p = d.data() || {};
    const place = kind === "tender" ? item.loc : item.gov;
    const okSec = kind === "tender" ? true : sectorMatches(item.sec, p.secs, item.title);
    if (okSec && placeMatches(place, p.govs)) ids.push(p.subId || d.id);
  });
  return [...new Set(ids)];
}
// بيبعت للجمهور العام (اللي ماخصصوش) + اللي تفضيلاتهم مطابقة
async function sendToAudience(payload, matchedIds) {
  let ok = false;
  let lastErr = null;
  try {
    await sendOneSignal(Object.assign({}, payload, {filters: [{field: "tag", key: "prefs", relation: "not_exists"}]}));
    ok = true;
  } catch (e) { lastErr = e; console.warn("general push failed", e.message); }
  for (let i = 0; i < matchedIds.length; i += 2000) {
    try {
      await sendOneSignal(Object.assign({}, payload, {subscriptionIds: matchedIds.slice(i, i + 2000)}));
      ok = true;
    } catch (e) { lastErr = e; console.warn("matched push failed", e.message); }
  }
  if (!ok && lastErr) throw lastErr;
}

// "2027-01-02" → "2 يناير"
function arDate(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ""));
  if (!m) return String(d || "");
  const mo = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"][+m[2] - 1];
  return (+m[3]) + " " + (mo || m[2]);
}
exports.onNewJob = onDocumentCreated(
  {document: "jobs/{jobId}", region: "europe-west1", secrets: [ONESIGNAL_REST_API_KEY]},
  async (event) => {
    const job = event.data && event.data.data();
    if (!job || !["approved", "active"].includes(job.status)) return;
    const decision = await claimPush(event.data.ref, "job");
    if (decision !== "send") return;
    const matchedJ = await matchedSubscriptions("job", job);
    await sendToAudience({
      // صيغة هادية وواضحة المصدر: Chrome على أندرويد بيعلّم إشعارات «الوظايف» اللي شكلها إعلاني كـ «Possible spam»
      title: clip(job.org ? job.org + " | " + (job.title || "") : (job.title || "إعلان وظيفة"), 80),
      message: clip("إعلان وظيفة منشور على تنمويين مصر" + (job.gov ? " • " + job.gov : "") +
        (job.dl ? " • التقديم لحد " + arDate(job.dl) : ""), 120),
      url: PUBLIC_APP_URL + "?job=" + encodeURIComponent(event.params.jobId),
      topic: "tanmoyeen-job",
    }, matchedJ);
  }
);

exports.onNewTender = onDocumentCreated(
  {document: "tenders/{tenderId}", region: "europe-west1", secrets: [ONESIGNAL_REST_API_KEY]},
  async (event) => {
    const tender = event.data && event.data.data();
    if (!tender || !["approved", "active"].includes(tender.status)) return;
    const decision = await claimPush(event.data.ref, "tender");
    if (decision !== "send") return;
    const matchedT = await matchedSubscriptions("tender", tender);
    await sendToAudience({
      title: clip(tender.org ? tender.org + " | " + (tender.title || "") : (tender.title || "إعلان مناقصة"), 80),
      message: clip("إعلان منشور على تنمويين مصر" + (tender.loc ? " • " + tender.loc : "") +
        (tender.dl ? " • آخر موعد " + arDate(tender.dl) : ""), 120),
      url: PUBLIC_APP_URL + "?tender=" + encodeURIComponent(event.params.tenderId),
      topic: "tanmoyeen-tender",
    }, matchedT);
  }
);

// لو اتنشر كذا إعلان ورا بعض، بدل ما نبعت إشعار لكل واحد،
// بنبعت إشعار مجمّع واحد كل 10 دقايق بالباقي.
exports.flushPushDigest = onSchedule(
  {schedule: "every 10 minutes", timeZone: "Africa/Cairo", region: "europe-west1",
    secrets: [ONESIGNAL_REST_API_KEY]},
  async () => {
    const counts = await db.runTransaction(async (tx) => {
      const snap = await tx.get(pushStateRef());
      const st = snap.exists ? snap.data() : {};
      const jobs = st.queuedJobs || 0, tenders = st.queuedTenders || 0;
      const last = st.lastSentAt && st.lastSentAt.toMillis ? st.lastSentAt.toMillis() : 0;
      if (!(jobs + tenders) || Date.now() - last < PUSH_GAP_MS) return null;
      tx.set(pushStateRef(), {queuedJobs: 0, queuedTenders: 0,
        lastSentAt: FieldValue.serverTimestamp()}, {merge: true});
      return {jobs, tenders};
    });
    if (!counts) return;
    const parts = [];
    if (counts.jobs) parts.push(counts.jobs + (counts.jobs === 1 ? " وظيفة جديدة" : " وظائف جديدة"));
    if (counts.tenders) parts.push(counts.tenders + (counts.tenders === 1 ? " فرصة/مناقصة جديدة" : " فرص ومناقصات جديدة"));
    const prefSnap = await db.collection("push_prefs").get();
    const digestIds = [];
    prefSnap.forEach((d) => {
      const p = d.data() || {};
      if ((counts.jobs && p.jobs !== false) || (counts.tenders && p.tenders !== false)) digestIds.push(p.subId || d.id);
    });
    await sendToAudience({
      title: "تنمويين مصر | إعلانات النهارده",
      message: "اتنشر " + parts.join(" و ") + " من منظمات تنموية",
      url: PUBLIC_APP_URL + (counts.jobs ? "?form=jobs" : "?form=tenders"),
      topic: "tanmoyeen-digest",
    }, [...new Set(digestIds)]);
  }
);

// زرار اختبار من لوحة الأدمن: بيبعت إشعار تجريبي لكل المشتركين
exports.sendTestPush = onCall(
  {region: "europe-west1", secrets: [ONESIGNAL_REST_API_KEY]},
  async (request) => {
    await assertAdmin(request);
    let res;
    try {
      res = await sendOneSignal({
        title: "🔔 تجربة إشعارات تنمويين مصر",
        message: "لو الرسالة دي وصلتك، الإشعارات شغالة ✅",
        url: PUBLIC_APP_URL,
        topic: "tanmoyeen-test",
      });
    } catch (e) {
      // نرجّع سبب الخطأ الحقيقي للوحة الأدمن بدل "INTERNAL"
      throw new HttpsError("failed-precondition", String(e.message || e).slice(0, 400));
    }
    let parsed = {};
    try { parsed = JSON.parse(res); } catch (e) { /* ignore */ }
    return {
      ok: true,
      id: parsed.id || "",
      recipients: parsed.recipients,
      errors: parsed.errors || null,
    };
  }
);

// ============ أكاديمية تنمويين مصر ============
const COURSE_STATUSES = ["new", "confirmed", "waitlist", "cancelled", "attended"];

function certLink(id) { return PUBLIC_APP_URL + "certificate.html?id=" + encodeURIComponent(id); }

function fillCourseText(text, course, name, certId) {
  const vals = {
    "الاسم": name || "", "الكورس": course.title || "", "التدريب": course.title || "", "المدرب": course.trainer || "",
    "الموعد": [course.startDate, course.timeText].filter(Boolean).join(" — "), "الرابط": course.link || "",
    "الجروب": course.waGroup || "", "الشهادة": certId ? certLink(certId) : "", "الشهادات": PUBLIC_APP_URL + "certificate.html",
  };
  return String(text || "").split("\n")
    .filter((line) => {
      const m = line.match(/\{(الرابط|الجروب|الشهادة)\}/g);
      return !m || m.every((t) => vals[t.slice(1, -1)]);
    })
    .join("\n")
    .replace(/\{(الاسم|الكورس|التدريب|المدرب|الموعد|الرابط|الجروب|الشهادة|الشهادات)\}/g, (_, k) => vals[k])
    .replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/[ \t]+([،,.!؟])/g, "$1").trim();
}

// تأكيد التسجيل: بيحدد مؤكد أو قائمة انتظار حسب عدد المقاعد، ويحدّث عدّاد التدريب
exports.onCourseRegistration = onDocumentCreated(
  {document: "course_registrations/{regId}", region: "europe-west1", secrets: [ONESIGNAL_REST_API_KEY]},
  async (event) => {
    const reg = event.data && event.data.data();
    if (!reg || !reg.courseId) return;
    // منع التكرار بالإيميل: لو نفس الإيميل متسجل قبل كده في نفس التدريب برقم تاني، التسجيل الجديد بيتلغي ومايتحسبش في المقاعد
    const em = String(reg.email || "").trim().toLowerCase();
    if (em) {
      const dq = await db.collection("course_registrations").where("courseId", "==", reg.courseId).where("email", "==", em).get();
      const other = dq.docs.find((x) => x.id !== event.data.ref.id);
      if (other) {
        await event.data.ref.update({status: "cancelled", dupOf: other.id, dupReason: "email", updatedAt: FieldValue.serverTimestamp()});
        return;
      }
    }
    const courseRef = db.collection("courses").doc(reg.courseId);
    const result = await db.runTransaction(async (tx) => {
      const c = await tx.get(courseRef);
      if (!c.exists) return null;
      const course = c.data();
      const count = (course.registeredCount || 0) + 1;
      const seats = Number(course.seats || 0);
      // لو التدريب مطلوب فيه تأكيد حضور: المسجل بيفضل «جديد» لحد ما يأكد بنفسه من صفحة الحضور
      const status = seats && count > seats ? "waitlist" : (course.requireConfirm ? "new" : "confirmed");
      tx.update(courseRef, {registeredCount: count, updatedAt: FieldValue.serverTimestamp()});
      tx.update(event.data.ref, status === "confirmed" ? {status, confirmedAt: FieldValue.serverTimestamp()} : {status});
      return {course, status};
    });
    if (!result || !reg.pushId) return;
    try {
      await sendOneSignal({
        title: result.status === "waitlist" ? "🕒 إنت في قائمة الانتظار" : "✅ تم تسجيلك في التدريب",
        message: clip(result.course.title, 90) + (result.status === "waitlist" ?
          " — المقاعد اكتملت، وهنبلغك لو اتفتح مكان" : " — هيوصلك لينك الحضور قبل الموعد"),
        url: PUBLIC_APP_URL + "?form=academy",
        topic: "academy-" + reg.courseId,
        subscriptionIds: [reg.pushId],
      });
    } catch (e) { console.warn("confirmation push failed", e.message); }
  }
);

// رسالة جماعية لكل المسجلين في تدريب (إشعار على التطبيق)
exports.sendCourseMessage = onCall(
  {region: "europe-west1", secrets: [ONESIGNAL_REST_API_KEY]},
  async (request) => {
    await assertAdmin(request);
    const {courseId, title, message} = request.data || {};
    const statuses = (request.data && request.data.statuses || ["new", "confirmed", "waitlist", "attended"])
      .filter((s) => COURSE_STATUSES.includes(s));
    if (!courseId || !message) throw new HttpsError("invalid-argument", "courseId and message are required");
    const cSnap = await db.collection("courses").doc(courseId).get();
    if (!cSnap.exists) throw new HttpsError("not-found", "course not found");
    const course = cSnap.data();
    const regs = await db.collection("course_registrations").where("courseId", "==", courseId).get();
    const only = Array.isArray(request.data && request.data.regIds) ? new Set(request.data.regIds) : null;
    const targets = regs.docs.map((d) => Object.assign({id: d.id}, d.data()))
      .filter((r) => statuses.includes(r.status || "new") && (!only || only.has(r.id)));
    const sentRegIds = [];
    const ids = [...new Set(targets.map((r) => r.pushId).filter(Boolean))];
    const personal = /\{الاسم\}|\{الشهادة\}/.test(String(message) + String(title || ""));
    const text = fillCourseText(message, course, "");
    const head = fillCourseText(title || ("🎓 " + course.title), course, "");
    let sent = 0;
    try {
      if (personal) {
        // رسالة مخصصة لكل شخص (اسمه ولينك شهادته)
        const seen = new Set();
        for (const r of targets) {
          if (!r.pushId || seen.has(r.pushId)) continue;
          seen.add(r.pushId);
          const first = String(r.name || "").split(/\s+/)[0];
          await sendOneSignal({
            title: clip(fillCourseText(title || ("🎓 " + course.title), course, first, r.certId), 80),
            message: clip(fillCourseText(message, course, first, r.certId), 220),
            url: r.certId && /\{الشهادة\}/.test(message) ? certLink(r.certId) : (course.link || (PUBLIC_APP_URL + "?form=academy")),
            topic: "academy-" + courseId, subscriptionIds: [r.pushId],
          });
          sent++;
          sentRegIds.push(r.id);
        }
      } else {
        for (let i = 0; i < ids.length; i += 2000) {
          const chunk = ids.slice(i, i + 2000);
          await sendOneSignal({title: clip(head, 80), message: clip(text, 220),
            url: course.link || (PUBLIC_APP_URL + "?form=academy"), topic: "academy-" + courseId, subscriptionIds: chunk});
          sent += chunk.length;
        }
        targets.filter((r) => r.pushId).forEach((r) => sentRegIds.push(r.id));
      }
    } catch (e) {
      throw new HttpsError("failed-precondition", String(e.message || e).slice(0, 400));
    }
    await db.collection("courses").doc(courseId).collection("messages").add({
      channel: "push", title: head, text, statuses, recipients: targets.length, withPush: ids.length, sent,
      at: FieldValue.serverTimestamp(), by: request.auth.token.email || "",
    });
    return {total: targets.length, withPush: ids.length, sent, sentRegIds};
  }
);

exports.expireJobs = onSchedule(
  {
    schedule: "every day 00:15",
    timeZone: "Africa/Cairo",
    region: "europe-west1",
  },

  async () => {
    const snap = await db
      .collection("jobs")
      .where("status", "in", [
        "approved",
        "active",
      ])
      .get();

    const now = new Date();
    const batch = db.batch();

    let changed = 0;

    for (const doc of snap.docs) {
      const x = doc.data() || {};
      const raw = String(x.dl || "").trim();

      let d = null;

      const m = raw.match(
        /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/
      );

      if (m) {
        d = new Date(
          Number(m[3]),
          Number(m[2]) - 1,
          Number(m[1]),
          23,
          59,
          59
        );
      } else if (
        /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ) {
        d = new Date(
          raw + "T23:59:59"
        );
      }

      if (
        d &&
        !isNaN(d.getTime()) &&
        d < now
      ) {
        batch.update(doc.ref, {
          status: "expired",
          expiredAt:
            FieldValue.serverTimestamp(),
          updatedAt:
            FieldValue.serverTimestamp(),
        });

        changed++;
      }
    }

    if (changed) {
      await batch.commit();
    }

    return {
      changed,
    };
  }
);

/* ===== قراءة صفحة إعلان من السيرفر (للأدمن بس) =====
   المتصفح مايقدرش يقرا صفحات المواقع التانية مباشرة (CORS)،
   فالسيرفر بيجيب الـ HTML ويرجعه للوحة الأدمن عشان تحلله. */
exports.fetchJobPage = onCall(
  {region: "europe-west1", timeoutSeconds: 30, memory: "256MiB"},
  async (request) => {
    await assertAdmin(request);
    const raw = String((request.data && request.data.url) || "").trim();
    let u;
    try {
      u = new URL(raw);
    } catch (e) {
      throw new HttpsError("invalid-argument", "رابط غير صحيح");
    }
    if (!/^https?:$/.test(u.protocol)) {
      throw new HttpsError("invalid-argument", "لازم الرابط يبدأ بـ http أو https");
    }
    // منع الوصول لعناوين داخلية
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".internal") || h.endsWith(".local") ||
        /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) ||
        h.includes(":") || h === "metadata.google.internal") {
      throw new HttpsError("invalid-argument", "الرابط ده مش مسموح");
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch(u.toString(), {
        redirect: "follow",
        signal: ctl.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) " +
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9,ar;q=0.8",
        },
      });
      const type = res.headers.get("content-type") || "";
      if (!res.ok) {
        throw new HttpsError("unavailable", "الموقع رجّع HTTP " + res.status);
      }
      if (!/html|xml|text/i.test(type)) {
        throw new HttpsError("failed-precondition", "الرابط مش صفحة ويب (" + type + ")");
      }
      const html = (await res.text()).slice(0, 800000);
      return {html, finalUrl: res.url, status: res.status};
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      throw new HttpsError("unavailable", "تعذر فتح الصفحة: " + (e.name === "AbortError" ? "انتهت المهلة" : (e.message || e)));
    } finally {
      clearTimeout(timer);
    }
  }
);


// ============================================================
// حسابات المستخدمين: ربط التسجيلات القديمة + أدوات الأدمن
// ============================================================
const ADMIN_EMAIL = "elzieni2007@gmail.com";
const PROFILE_COLS = ["jobseekers", "consultants", "suppliers", "volunteers", "organizations", "registration_requests"];

function assertAdmin(request) {
  const email = String((request.auth && request.auth.token.email) || "").toLowerCase();
  // لازم الإيميل يكون متأكد كمان (طبقة حماية زيادة)
  if (!request.auth || email !== ADMIN_EMAIL || request.auth.token.email_verified !== true) {
    throw new HttpsError("permission-denied", "الأدمن بس");
  }
}
function normEmail(v) {
  const s = String(v || "").trim().toLowerCase().replace(/\s+/g, "");
  return /^[^@]+@[^@]+\.[^@]+$/.test(s) ? s : "";
}

// المستخدم بيربط تسجيلاته القديمة اللي بنفس إيميله (لازم الإيميل يكون متأكد منه)
exports.claimMyProfiles = onCall({region: "europe-west1"}, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "سجّل دخول الأول");
  const tok = request.auth.token || {};
  const uid = request.auth.uid;
  const email = normEmail(tok.email);
  const viaGoogle = tok.firebase && tok.firebase.sign_in_provider === "google.com";
  if (!email) throw new HttpsError("failed-precondition", "no-email");
  if (tok.email_verified !== true && !viaGoogle) throw new HttpsError("failed-precondition", "not-verified");

  const linked = [];
  let taken = 0;
  for (const col of PROFILE_COLS) {
    const found = new Map();
    for (const field of ["emailNorm", "email"]) {
      try {
        const snap = await db.collection(col).where(field, "==", email).get();
        snap.forEach((d) => found.set(d.id, d));
      } catch (e) { /* ignore */ }
    }
    if (!found.size) {
      // إيميلات قديمة مكتوبة بحروف كبيرة أو مسافات
      const snap = await db.collection(col).select("email", "ownerUid", "status", "name").limit(5000).get();
      snap.forEach((d) => { if (normEmail(d.get("email")) === email) found.set(d.id, d); });
    }
    for (const d of found.values()) {
      const x = d.data() || {};
      if (col === "registration_requests" && x.status !== "pending") continue;
      if (x.ownerUid && x.ownerUid !== uid) { taken++; continue; }
      if (!x.ownerUid) {
        await d.ref.update({ownerUid: uid, claimedAt: FieldValue.serverTimestamp(), emailNorm: email});
      }
      linked.push({col, id: d.id, name: x.name || ""});
    }
  }
  await db.collection("users").doc(uid).set({email, lastActive: FieldValue.serverTimestamp()}, {merge: true});
  return {linked, taken};
});

// الأدمن: قايمة الحسابات
exports.adminListUsers = onCall({region: "europe-west1"}, async (request) => {
  assertAdmin(request);
  const pageToken = (request.data && request.data.pageToken) || undefined;
  const res = await getAuth().listUsers(1000, pageToken);
  return {
    users: res.users.map((u) => ({
      uid: u.uid,
      email: u.email || "",
      name: u.displayName || "",
      verified: !!u.emailVerified,
      providers: (u.providerData || []).map((p) => p.providerId),
      created: u.metadata.creationTime || "",
      lastSignIn: u.metadata.lastSignInTime || "",
      lastRefresh: u.metadata.lastRefreshTime || "",
      disabled: !!u.disabled,
    })),
    next: res.pageToken || null,
  };
});

// الأدمن: لينك تغيير كلمة السر / كلمة سر مؤقتة / تأكيد الإيميل يدويًا
exports.adminResetPassword = onCall({region: "europe-west1"}, async (request) => {
  assertAdmin(request);
  const uid = String((request.data && request.data.uid) || "");
  const mode = String((request.data && request.data.mode) || "link");
  if (!uid) throw new HttpsError("invalid-argument", "uid");
  const u = await getAuth().getUser(uid);
  if (String(u.email || "").toLowerCase() === ADMIN_EMAIL) {
    throw new HttpsError("permission-denied", "مش مسموح على حساب الأدمن من هنا");
  }
  if (mode === "link") {
    if (!u.email) throw new HttpsError("failed-precondition", "الحساب ده مالوش إيميل");
    let link;
    try {
      link = await getAuth().generatePasswordResetLink(u.email, {url: PUBLIC_APP_URL});
    } catch (e) {
      link = await getAuth().generatePasswordResetLink(u.email);
    }
    return {link, email: u.email};
  }
  if (mode === "temp") {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const bytes = require("crypto").randomBytes(10);
    let pw = "";
    for (let i = 0; i < 10; i++) pw += chars[bytes[i] % chars.length];
    await getAuth().updateUser(uid, {password: pw});
    return {password: pw, email: u.email || ""};
  }
  if (mode === "verify") {
    await getAuth().updateUser(uid, {emailVerified: true});
    return {ok: true, email: u.email || ""};
  }
  throw new HttpsError("invalid-argument", "mode");
});

// الأدمن: إشعار مخصص لكل المشتركين (عنوان + رسالة + صفحة يفتح عليها)
exports.sendCustomPush = onCall({region: "europe-west1", secrets: [ONESIGNAL_REST_API_KEY]}, async (request) => {
  assertAdmin(request);
  const d = request.data || {};
  const title = String(d.title || "").trim();
  const message = String(d.message || "").trim();
  let url = String(d.url || "").trim() || PUBLIC_APP_URL;
  if (!title || title.length > 80) throw new HttpsError("invalid-argument", "العنوان لازم يكون من 1 لـ 80 حرف");
  if (!message || message.length > 300) throw new HttpsError("invalid-argument", "الرسالة لازم تكون من 1 لـ 300 حرف");
  if (!/^https:\/\//i.test(url)) throw new HttpsError("invalid-argument", "الرابط لازم يبدأ بـ https://");
  let res;
  try {
    res = await sendOneSignal({title, message, url, topic: "tanmoyeen-custom-" + Date.now()});
  } catch (e) {
    throw new HttpsError("failed-precondition", String(e.message || e).slice(0, 400));
  }
  let parsed = {};
  try { parsed = JSON.parse(res); } catch (e) { /* ignore */ }
  try {
    await db.collection("push_log").add({title, message, url, kind: "custom",
      recipients: parsed.recipients == null ? null : parsed.recipients, onesignalId: parsed.id || "",
      by: String(request.auth.token.email || ""), at: FieldValue.serverTimestamp()});
  } catch (e) { console.warn("push_log", e.message); }
  return {ok: true, id: parsed.id || "", recipients: parsed.recipients, errors: parsed.errors || null};
});


// ============ مسابقة أفضل متطوع: قبول أوتوماتيك ============
// المتطوع بيسجل من vote.html?p=volunteer2026 بحساب جوجل (أو إيميل متأكد).
// الطلب بيتحفظ في registration_requests بـ contest:true، والدالة دي:
// 1) بتضيفه لدليل المتطوعين (أو بتربطه بملفه القديم لو نفس الموبايل/الإيميل/الحساب)
// 2) بتحط الموبايل والإيميل في contacts_priv بس (مش في الملف العام)
// 3) بتعمله مرشح في المسابقة + عداد أصوات صفر
const VOL_POLL_RE = /^volunteer\d{4}$/;

function normPhoneEg(p) {
  let s = String(p || "").replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06F0)).replace(/\D/g, "");
  if (s.indexOf("0020") === 0) s = s.slice(4); else if (s.indexOf("20") === 0 && s.length === 12) s = s.slice(2);
  if (s.length === 10 && s[0] === "1") s = "0" + s;
  return s.length >= 8 ? s : "";
}
function regKeyHash(str) {
  return require("crypto").createHash("sha256").update(str, "utf8").digest("hex").slice(0, 40);
}
function pollNorm(s) {
  return String(s || "").replace(/^(د|أ|ا|م|ا\.د|أ\.د)\s*[./]\s*/, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه")
    .replace(/ى/g, "ي").replace(/[\u064B-\u0652\u0640]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}
function cleanTxt(v, n) {
  return String(v == null ? "" : v).replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
}

exports.onVolunteerContestEntry = onDocumentCreated(
  {document: "registration_requests/{reqId}", region: "europe-west1"},
  async (event) => {
    const x = event.data && event.data.data();
    if (!x || x.contest !== true || !VOL_POLL_RE.test(String(x.poll || "")) || !x.ownerUid) return;
    const reqRef = event.data.ref;
    const uid = String(x.ownerUid);
    const poll = String(x.poll);
    try {
      // الحساب لازم يكون موجود وإيميله متأكد
      const user = await getAuth().getUser(uid).catch(() => null);
      if (!user || !user.emailVerified) { await reqRef.update({contestNote: "unverified"}); return; }
      // المسابقة لازم تكون مفتوحة للتسجيل
      const cfgSnap = await db.collection("poll_config").doc(poll).get();
      const cfg = cfgSnap.exists ? cfgSnap.data() : null;
      const now = Date.now();
      if (!cfg || !cfg.nomOpen || !cfg.nomClose || now < cfg.nomOpen.toMillis() || now > cfg.nomClose.toMillis()) {
        await reqRef.update({contestNote: "closed"}); return;
      }
      const candRef = db.collection("poll_candidates").doc(uid);
      if ((await candRef.get()).exists) { await reqRef.update({status: "duplicate", contestNote: "already-entered"}); return; }

      const name = cleanTxt(x.name, 80);
      const gov = cleanTxt(x.gov, 40);
      if (name.length < 2 || !gov) { await reqRef.update({contestNote: "invalid"}); return; }
      const org = cleanTxt(x.org, 120);
      const interests = Array.isArray(x.interests) ? x.interests.slice(0, 12).map((v) => cleanTxt(v, 40)).filter(Boolean) : [];
      const skills = cleanTxt(x.skills, 300);
      let photo = String(x.photoThumb || "");
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 60000) photo = "";
      const phone = normPhoneEg(x.phone);
      // الموبايل إجباري: 11 رقم مصري
      if (!/^01[0125]\d{8}$/.test(phone)) { await reqRef.update({contestNote: "invalid-phone"}); return; }
      const email = normEmail(x.email || user.email || "");

      // ربط بملف متطوع قديم لو موجود (بنفس الحساب أو الموبايل أو الإيميل)
      let volRef = null;
      const byOwner = await db.collection("volunteers").where("ownerUid", "==", uid).limit(1).get();
      if (!byOwner.empty) volRef = byOwner.docs[0].ref;
      const privCol = db.collection("contacts_priv").doc("volunteers").collection("docs");
      for (const [f, v] of [["phoneNorm", phone], ["emailNorm", email]]) {
        if (volRef || !v) continue;
        try {
          const q = await privCol.where(f, "==", v).limit(1).get();
          if (!q.empty) {
            const r = db.collection("volunteers").doc(q.docs[0].id);
            const s = await r.get();
            if (s.exists && (!s.data().ownerUid || s.data().ownerUid === uid)) volRef = r;
          }
        } catch (e) { /* ignore */ }
      }

      const pub = {name, gov, interests, skills, org, contest: poll, ownerUid: uid,
        updatedAt: FieldValue.serverTimestamp()};
      if (photo) pub.photo = photo;
      // الإيميل بيظهر في دليل المتطوعين (الجمعيات بتتواصل عليه)، والموبايل لأ
      if (email) { pub.email = email; pub.showEmail = true; }
      const batch = db.batch();
      if (volRef) {
        batch.update(volRef, pub);
      } else {
        volRef = db.collection("volunteers").doc();
        batch.set(volRef, Object.assign({}, pub, {source: "contest", type: "volunteer",
          timestamp: FieldValue.serverTimestamp(), approvedAt: FieldValue.serverTimestamp()}));
      }
      const priv = {at: FieldValue.serverTimestamp()};
      if (phone) { priv.phone = phone; priv.phoneNorm = phone; }
      if (email) { priv.email = email; priv.emailNorm = email; }
      batch.set(privCol.doc(volRef.id), priv, {merge: true});
      // مفاتيح منع التكرار (نفس اللي التطبيق بيستخدمها)
      if (phone) batch.set(db.collection("reg_keys").doc("volunteer_p_" + regKeyHash("volunteer|p|" + phone)), {t: "volunteer", at: FieldValue.serverTimestamp()});
      if (email) batch.set(db.collection("reg_keys").doc("volunteer_e_" + regKeyHash("volunteer|e|" + email)), {t: "volunteer", at: FieldValue.serverTimestamp()});
      batch.set(candRef, {poll, name, field: gov, gov, org, photo: photo || "", vid: volRef.id, active: true,
        pn: poll + "|" + pollNorm(name), createdAt: FieldValue.serverTimestamp()});
      batch.set(db.collection("poll_counts").doc(uid), {poll, n: 0});
      batch.update(reqRef, {status: "approved", approvedAt: FieldValue.serverTimestamp(), volunteerId: volRef.id,
        photoThumb: FieldValue.delete(), phone: FieldValue.delete(), email: FieldValue.delete()});
      await batch.commit();
    } catch (e) {
      console.error("onVolunteerContestEntry", e);
      try { await reqRef.update({contestNote: "error"}); } catch (e2) { /* ignore */ }
    }
  });

// ===== الأدمن: إدارة الاستفتاءات (إيميلات المرشِّحين، تعديل وحذف الترشيحات، حذف مشترك/مرشح) =====
// بيشتغل بصلاحيات السيرفر، فمش محتاج أي تعديل في الـ rules
const POLL_RE = /^(person|volunteer)\d{4}$/;
// ===== تصويت أفضل شخصية: اختيارين لكل حساب، والتسجيل من السيرفر =====
// كل حساب (جوجل أو إيميل متأكد) ليه لحد PERSON_MAX_VOTES صوت لشخصيات مختلفة. كل صوت مستند لوحده في poll_votes
// (poll_uid للأول و poll_uid_2 للتاني) عشان حذف المرشح وملف النتايج يفضلوا شغالين زي ما هم.
const PERSON_MAX_VOTES = 2;
const PERSON_CANCELLED = new Set(["person2026"]);
// المتطوع المشترك في المسابقة يغيّر صورته: بتتحدث في ملف المسابقة وملف المتطوع مع بعض (الكارت والشهادة بياخدوا منها)
exports.contestPhoto = onCall({region: "europe-west1"}, async (request) => {
  const uid = request.auth && request.auth.uid;
  if (!uid) throw new HttpsError("unauthenticated", "سجّل دخول الأول");
  const photo = String((request.data && request.data.photo) || "");
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 60000) {
    throw new HttpsError("invalid-argument", "الصورة مش مناسبة، جرّب صورة تانية");
  }
  const candRef = db.collection("poll_candidates").doc(uid);
  const c = await candRef.get();
  if (!c.exists) throw new HttpsError("not-found", "إنت مش مشترك في المسابقة");
  const batch = db.batch();
  batch.update(candRef, {photo, photoAt: FieldValue.serverTimestamp()});
  const vid = c.get("vid");
  if (vid) {
    const vr = db.collection("volunteers").doc(String(vid));
    const vs = await vr.get();
    if (vs.exists && (!vs.get("ownerUid") || vs.get("ownerUid") === uid)) batch.update(vr, {photo, updatedAt: FieldValue.serverTimestamp()});
  }
  await batch.commit();
  return {ok: true};
});

exports.personVote = onCall({region: "europe-west1"}, async (request) => {
  const d = request.data || {};
  const poll = String(d.poll || "");
  if (!/^person\d{4}$/.test(poll)) throw new HttpsError("invalid-argument", "الاستفتاء مش صحيح");
  // المسابقات اللي اتلغت: ممنوع أي تصويت جديد
  if (d.action !== "mine" && PERSON_CANCELLED.has(poll)) throw new HttpsError("failed-precondition", "المسابقة دي اتلغت");
  if (!request.auth) throw new HttpsError("unauthenticated", "سجّل دخول الأول");
  const uid = request.auth.uid;
  const ids = [poll + "_" + uid, poll + "_" + uid + "_2"].slice(0, PERSON_MAX_VOTES);
  const refs = ids.map((id) => db.collection("poll_votes").doc(id));
  const readMine = async (tx) => {
    const snaps = tx ? await Promise.all(refs.map((r) => tx.get(r))) : await Promise.all(refs.map((r) => r.get()));
    return snaps.map((s, i) => ({ref: refs[i], exists: s.exists, data: s.exists ? s.data() : null}));
  };
  if (String(d.action || "") === "mine") {
    const m = await readMine();
    return {max: PERSON_MAX_VOTES, votes: m.filter((x) => x.exists).map((x) => ({cid: x.data.cid, receipt: x.data.receipt || ""}))};
  }
  if (request.auth.token.email_verified !== true) throw new HttpsError("permission-denied", "أكّد إيميلك الأول");
  const cfg = await db.collection("poll_config").doc(poll).get();
  if (!cfg.exists) throw new HttpsError("failed-precondition", "الاستفتاء مش موجود");
  const c = cfg.data();
  const now = Date.now();
  const ms = (t) => (t && t.toMillis ? t.toMillis() : 0);
  if (!(now >= ms(c.voteOpen) && now <= ms(c.voteClose))) throw new HttpsError("failed-precondition", "التصويت مش مفتوح دلوقتي");
  const cids = [...new Set((Array.isArray(d.cids) ? d.cids : []).map(String).filter(Boolean))].slice(0, PERSON_MAX_VOTES);
  if (!cids.length) throw new HttpsError("invalid-argument", "اختار شخصية");
  for (const cid of cids) {
    const cs = await db.collection("poll_candidates").doc(cid).get();
    if (!cs.exists || cs.data().poll !== poll || cs.data().active === false) throw new HttpsError("invalid-argument", "واحد من الاختيارات مش في قايمة التصويت");
  }
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const rc = () => Array.from(require("crypto").randomBytes(10)).map((b) => A[b % A.length]).join("");
  return await db.runTransaction(async (tx) => {
    const m = await readMine(tx);
    const had = m.filter((x) => x.exists).map((x) => x.data.cid);
    const fresh = cids.filter((x) => !had.includes(x));
    if (!fresh.length) throw new HttpsError("already-exists", "صوّت للشخصية دي قبل كده");
    const free = m.filter((x) => !x.exists);
    if (fresh.length > free.length) throw new HttpsError("resource-exhausted", free.length ? "فاضل لك صوت واحد بس" : "استخدمت صوتينك خلاص");
    const out = [];
    fresh.forEach((cid, i) => {
      const r = rc();
      tx.set(free[i].ref, {poll, cid, uid, receipt: r, slot: free[i].ref.id.endsWith("_2") ? 2 : 1, createdAt: FieldValue.serverTimestamp()});
      tx.set(db.collection("poll_counts").doc(cid), {poll, n: FieldValue.increment(1)}, {merge: true});
      out.push({cid, receipt: r});
    });
    return {ok: true, added: out, votes: m.filter((x) => x.exists).map((x) => ({cid: x.data.cid, receipt: x.data.receipt || ""})).concat(out)};
  });
});


// ===== أصوات الإيميلات المؤقتة (مسابقة المتطوعين) =====
// الحساب اللي بيدخل بجوجل مقبول دايما. الحساب اللي بباسورد أو لينك إيميل لازم يكون من شركة إيميل معروفة
// أو دومين جهة رسمية/تعليمية. غير كده صوته بيتحجز (مايتحسبش) لحد ما الأدمن يراجعه.
// iCloud مش في القايمة عن قصد: ميزة Hide My Email بتعمل عناوين @icloud.com مالهاش عدد لنفس الشخص (اللي بيدخل بجوجل مقبول عادي)
const REAL_MAIL = new Set(["gmail.com", "googlemail.com", "aol.com", "ymail.com", "rocketmail.com",
  "msn.com", "proton.me", "protonmail.com", "pm.me", "zoho.com", "zohomail.com", "mail.ru", "tutanota.com", "tanmoyeenmasr.com"]);
function realMailDomain(dom) {
  dom = String(dom || "").toLowerCase();
  if (!dom) return false;
  if (REAL_MAIL.has(dom)) return true;
  if (/^(yahoo|hotmail|outlook|live|windowslive|gmx|yandex|web)\.[a-z.]{2,10}$/.test(dom)) return true;
  if (/(^|\.)(edu|gov|mil|int)(\.[a-z]{2})?$/.test(dom)) return true; // جامعات وجهات حكومية ودولية
  if (/\.(eg)$/.test(dom)) return true; // دومينات مصرية (.eg) بتتسجل بأوراق
  if (/(^|\.)un\.org$|(^|\.)(undp|unicef|unhcr|wfp|who|ilo|iom|unfpa|unwomen|fao|unesco)\.org$/.test(dom)) return true;
  return false;
}
function voteSuspectUser(u, voteMs) {
  const prov = (u.providerData || []).map((p) => p.providerId);
  if (prov.indexOf("google.com") >= 0) return null;
  const em = String(u.email || "").toLowerCase();
  const dom = em.split("@")[1] || "";
  if (!dom) return {why: "no-email", dom: ""};
  // name+123@gmail.com بيوصل لنفس صندوق name@gmail.com، فده حساب مكرر لنفس الشخص
  if (em.split("@")[0].indexOf("+") >= 0) return {why: "plus-alias", dom: "إيميل فيه + (نفس صندوق إيميل تاني)"};
  if (!realMailDomain(dom)) return {why: "temp-domain", dom};
  // حساب باسورد اتعمل وصوّت في أقل من 30 ثانية: مستحيل لبني آدم لازم يأكد إيميله الأول (ده سكريبت)
  const cr = u.metadata && u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : 0;
  if (cr && voteMs && voteMs - cr < 30000) return {why: "fast-new", dom: "حسابات جديدة صوّتت في مجموعات بعد إنشائها بثواني (سكريبت)"};
  // صفحة التصويت مش بتسمح بالتصويت قبل تأكيد الإيميل، فأي صوت من حساب باسورد مش متأكد
  // معناه إن حد كتب في قاعدة البيانات مباشرة من برا الصفحة (سكريبت)، حتى لو الإيميل Hotmail أو Outlook
  if (!u.emailVerified) return {why: "unverified", dom: "حساب إيميله مش متأكد (اتعمل بسكريبت)"};
  return null;
}
// حسابات جوجل الجديدة (اتعملت قبل التصويت بأقل من 10 دقايق): علامات حسابات معمولة بالجملة
function gNewAcct(u, voteMs) {
  const prov = (u.providerData || []).map((p) => p.providerId);
  if (prov.indexOf("google.com") < 0) return false;
  const cr = u.metadata && u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : 0;
  return !!cr && voteMs - cr < 600000;
}
// اسم حساب لاتيني فيه كلمة حروفها ساكنة ورا بعض (zqrfyn، xqbh dqpwge، Mddjj): حروف عشوائية من الكيبورد
function gibberishName(name) {
  name = String(name || "");
  if (!name || /[\u0600-\u06FF]/.test(name)) return false;
  const low = name.toLowerCase();
  // أسماء مولدة بحروف q و x و z كتير (qzayn vexxar، wezarr qamzet، xavqerzentho)، نادرة جدا في الأسماء المصرية
  const qxz = (low.match(/[qxz]/g) || []).length;
  if (qxz >= 3 && /[qx]/.test(low)) return true;
  return (low.match(/[a-z]+/g) || []).some((w) => /[bcdfghjklmnpqrstvwxz]{5,}/.test(w.replace(/y$/, "")) || /[bcdfghjklmnpqrstvwxyz]{6,}/.test(w.replace(/y$/, "")));
}
// جذر الإيميل من غير أرقام: asem00r1 و asem00r2 → asemr ، qzaynvexxar189 → qzaynvexxar
function emailStem(e) {
  const s = String(e || "").toLowerCase().split("@")[0].replace(/[^a-z]/g, "");
  return s.length >= 4 ? s : "";
}
// الشكل الأساسي للإيميل: بيشيل +... ونقط جيميل، عشان نعرف لو نفس الصندوق صوّت مرتين
function normVoterEmail(e) {
  e = String(e || "").toLowerCase().trim();
  let [u, d] = e.split("@");
  if (!u || !d) return "";
  u = u.split("+")[0];
  if (d === "googlemail.com") d = "gmail.com";
  if (d === "gmail.com") u = u.replace(/\./g, "");
  return u + "@" + d;
}
function voterKeyId(poll, email) {
  return poll + "_" + require("crypto").createHash("sha256").update(normVoterEmail(email), "utf8").digest("hex").slice(0, 32);
}
async function usersByUid(uids) {
  const out = {};
  const list = Array.from(new Set(uids.filter(Boolean)));
  for (let i = 0; i < list.length; i += 100) {
    const r = await getAuth().getUsers(list.slice(i, i + 100).map((uid) => ({uid})));
    r.users.forEach((u) => { out[u.uid] = u; });
  }
  return out;
}
async function commitInChunks(ops) {
  while (ops.length) {
    const b = db.batch();
    ops.splice(0, 400).forEach((op) => op(b));
    await b.commit();
  }
}

// كل صوت جديد في مسابقة المتطوعين: لو من إيميل مش حقيقي، بيتحجز وبيتشال من العدد فورا
exports.onPollVote = onDocumentCreated({document: "poll_votes/{id}", region: "europe-west1"}, async (event) => {
  const snap = event.data;
  const x = snap && snap.data();
  if (!x || !/^volunteer\d{4}$/.test(String(x.poll || "")) || !x.cid) return;
  let u;
  try { u = await getAuth().getUser(String(x.uid || "")); } catch (e) { return; }
  const vms = (x.createdAt && x.createdAt.toMillis && x.createdAt.toMillis()) || (snap.createTime && snap.createTime.toMillis && snap.createTime.toMillis()) || Date.now();
  let sus = voteSuspectUser(u, vms);
  // من مساء 28 ديسمبر: أي حساب إيميل (مش جوجل) اتعمل بعد الميعاد ده صوته بيتحجز للمراجعة اليدوية
  // (كل الهجمات كانت بحسابات إيميل، وحسابات جوجل صعب تتعمل بالجملة). الأدمن بيقبل الحقيقي من «الأصوات المحجوزة»
  const nprov = (u.providerData || []).map((p) => p.providerId);
  const ncr = u.metadata && u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : 0;
  const newEmail = nprov.indexOf("google.com") < 0 && ncr >= Date.parse("2026-12-28T19:10:00Z");
  const keyRef = u.email ? db.collection("poll_voterkeys").doc(voterKeyId(String(x.poll), u.email)) : null;
  // حسابات جوجل الجديدة: اسم حروف عشوائية بيتحجز على طول، ونفس جذر الإيميل (بأرقام مختلفة) لنفس المتسابق
  // 3 مرات أو أكتر في 3 ساعات بيتحجز من التالت (asem00r1، asem00r2، asem00r3...)
  const gNew = gNewAcct(u, vms);
  if (!sus && gNew && gibberishName(u.displayName)) sus = {why: "g-gibberish", dom: "حساب جوجل جديد باسم حروف عشوائية"};
  const stem = gNew ? emailStem(u.email) : "";
  const stemRef = stem ? db.collection("poll_rate").doc(String(x.poll) + "_s_" + String(x.cid) + "_" + require("crypto").createHash("sha256").update(stem, "utf8").digest("hex").slice(0, 24)) : null;
  // سرعة غير طبيعية: حسابات جوجل جديدة بأسماء لاتيني لنفس المتسابق أكتر من 14 في نص ساعة
  // (أعلى رقم حقيقي عند أي متسابق كان 11، وهجوم الأسماء الأجنبية المولدة كان 22+)
  const latNew = gNew && !/[\u0600-\u06FF]/.test(String(u.displayName || "")) ;
  const latRef = latNew ? db.collection("poll_rate").doc(String(x.poll) + "_lat_" + String(x.cid)) : null;
  await db.runTransaction(async (t) => {
    // كل القراءات الأول (شرط في Firestore transactions) وبعدين الكتابة
    const cur = await t.get(snap.ref);
    if (!cur.exists) return;
    const d = cur.data();
    if (d.held || d.void) return;
    const rref = db.collection("poll_rate").doc(String(x.poll) + "_" + String(d.cid));
    const rs = sus && sus.why === "fast-new" ? await t.get(rref) : null;
    const k = keyRef ? await t.get(keyRef) : null;
    const ss = stemRef ? await t.get(stemRef) : null;
    const ls = latRef ? await t.get(latRef) : null;
    const writes = [];
    if (ls) {
      const lt = ((ls.exists && ls.get("ts")) || []).filter((m) => vms - m < 1800000 && m <= vms + 5000);
      lt.push(vms);
      writes.push(() => t.set(latRef, {poll: String(x.poll), ts: lt.slice(-120)}));
      if (!sus && lt.length > 14) sus = {why: "g-velocity", dom: "حسابات جوجل جديدة كتير لنفس المتسابق في نص ساعة (للمراجعة)"};
    }
    if (ss) {
      const st = ((ss.exists && ss.get("ts")) || []).filter((m) => vms - m < 3 * 3600000 && m <= vms + 5000);
      st.push(vms);
      writes.push(() => t.set(stemRef, {poll: String(x.poll), ts: st.slice(-60)}));
      if (!sus && st.length >= 3) sus = {why: "g-stem", dom: "حسابات جوجل جديدة بنفس الإيميل وأرقام مختلفة (مجموعة)"};
    }
    // حساب جديد صوّت بسرعة: بيتحجز بس لو فيه 3 أصوات أو أكتر بالشكل ده لنفس المتسابق في دقيقتين (نمط سكريبت)
    // تسجيل الدخول بلينك الإيميل بيخلّي ناس حقيقية تصوّت بعد ثواني، فالصوت الفردي مايتحجزش
    if (rs) {
      const ts = ((rs.exists && rs.get("ts")) || []).filter((m) => vms - m < 120000 && m <= vms + 5000);
      ts.push(vms);
      writes.push(() => t.set(rref, {poll: String(x.poll), ts: ts.slice(-50)}));
      if (ts.length < 3) sus = null;
    }
    if (!sus && newEmail) sus = {why: "new-email-review", dom: "حساب إيميل جديد (للمراجعة)"};
    // نفس صندوق الإيميل صوّت قبل كده بحساب تاني (نقط جيميل أو +)
    if (!sus && k) {
      if (k.exists && k.get("vote") !== snap.id) sus = {why: "same-inbox", dom: "نفس صندوق إيميل صوّت قبل كده"};
      else if (!k.exists) writes.push(() => t.set(keyRef, {poll: String(x.poll), vote: snap.id, at: FieldValue.serverTimestamp()}));
    }
    writes.forEach((w) => w());
    if (!sus) return;
    t.update(snap.ref, {held: true, heldAt: FieldValue.serverTimestamp(), heldWhy: sus.why, heldDomain: sus.dom});
    t.update(db.collection("poll_counts").doc(String(d.cid)), {n: FieldValue.increment(-1)});
  });
});

// عداد شهادات استفتاء 2026: فتح وتحميل ومشاركة، من غير أي بيانات عن اللي فتح
const CERT_EV = {open: "o", png: "p", pdf: "d", fb: "f", wa: "w"};
exports.certStat = onCall({region: "europe-west1"}, async (request) => {
  const d = request.data || {};
  const k = d.k === "v" ? "v" : d.k === "a" ? "a" : "";
  const id = String(d.id || "");
  const ev = CERT_EV[String(d.ev || "")];
  if (!k || !ev || !/^[A-Za-z0-9_-]{6,64}$/.test(id)) return {ok: false};
  const src = await db.collection(k === "a" ? ASSOC_COL : "poll_candidates").doc(id).get();
  if (!src.exists) return {ok: false};
  const inc = FieldValue.increment(1);
  const b = db.batch();
  b.set(db.collection("cert_stats").doc(k + "_" + id), {k, id, name: String(src.get("name") || "").slice(0, 150), gov: String(src.get("gov") || "").slice(0, 40), [ev]: inc, at: FieldValue.serverTimestamp()}, {merge: true});
  b.set(db.collection("cert_stats").doc("_total"), {[k + ev]: inc, at: FieldValue.serverTimestamp()}, {merge: true});
  await b.commit();
  return {ok: true};
});

exports.pollAdmin = onCall({region: "europe-west1"}, async (request) => {
  assertAdmin(request);
  const d = request.data || {};
  const act = String(d.action || "");

  // قراءات نشرة المتطوعين اليومية: بنحفظ عدد أصوات كل متطوع وقت القراءة علشان نحسب الزيادة
  if (act === "volSnapSave") {
    const poll = String(d.poll || "");
    if (!/^volunteer\d{4}$/.test(poll)) throw new HttpsError("invalid-argument", "الاستفتاء مش صحيح");
    const rows = (Array.isArray(d.rows) ? d.rows : []).slice(0, 3000).map((r) => ({id: String(r.id || "").slice(0, 80), n: Math.max(0, Math.floor(+r.n || 0))})).filter((r) => r.id);
    const stamp = String(d.stamp || "").slice(0, 16);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(stamp)) throw new HttpsError("invalid-argument", "وقت القراءة مش مظبوط");
    await db.collection("poll_snaps").doc(poll + "_" + stamp.replace(":", "")).set({poll, stamp, rows, savedAt: FieldValue.serverTimestamp()});
    return {ok: true};
  }
  if (act === "volSnapList") {
    const poll = String(d.poll || "");
    const q = await db.collection("poll_snaps").where("poll", "==", poll).get();
    return {snaps: q.docs.map((x) => ({stamp: x.data().stamp, rows: x.data().rows || []})).sort((a, b) => (a.stamp < b.stamp ? 1 : -1)).slice(0, 60)};
  }

  if (act === "emails") {
    const uids = [...new Set((Array.isArray(d.uids) ? d.uids : []).map(String).filter(Boolean))].slice(0, 2000);
    const map = {};
    for (let i = 0; i < uids.length; i += 100) {
      const r = await getAuth().getUsers(uids.slice(i, i + 100).map((uid) => ({uid})));
      r.users.forEach((u) => { map[u.uid] = {email: u.email || "", name: u.displayName || ""}; });
    }
    return {map};
  }

  // فحص أصوات مشترك: الأدمن بس. بيرجّع بيانات الحسابات اللي صوّتت (إيميل، اسم، طريقة الدخول، تاريخ إنشاء الحساب)
  if (act === "voterInfo") {
    const uids = [...new Set((Array.isArray(d.uids) ? d.uids : []).map(String).filter(Boolean))].slice(0, 6000);
    const map = {};
    for (let i = 0; i < uids.length; i += 100) {
      const r = await getAuth().getUsers(uids.slice(i, i + 100).map((uid) => ({uid})));
      r.users.forEach((u) => {
        map[u.uid] = {email: u.email || "", name: u.displayName || "", ver: !!u.emailVerified,
          prov: (u.providerData || []).map((p) => p.providerId).join("+") || (u.email ? "emailLink" : ""),
          created: u.metadata && u.metadata.creationTime ? new Date(u.metadata.creationTime).toISOString() : "",
          last: u.metadata && u.metadata.lastSignInTime ? new Date(u.metadata.lastSignInTime).toISOString() : ""};
      });
    }
    return {map};
  }

  if (act === "editNom") {
    const id = String(d.id || "");
    const ref = db.collection("poll_nominations").doc(id);
    const s = await ref.get();
    if (!s.exists) throw new HttpsError("not-found", "الترشيح مش موجود");
    const name = cleanTxt(d.name, 80);
    const impact = cleanTxt(d.impact, 600);
    if (name.length < 2 || impact.length < 2) throw new HttpsError("invalid-argument", "الاسم والأثر مطلوبين");
    const up = {name, field: cleanTxt(d.field, 60), impact, editedAt: FieldValue.serverTimestamp()};
    for (const [k, n] of [["job", 100], ["org", 150], ["gov", 40]]) {
      const v = cleanTxt(d[k], n);
      up[k] = v ? v : FieldValue.delete();
    }
    await ref.update(up);
    return {ok: true};
  }

  if (act === "delNom") {
    await db.collection("poll_nominations").doc(String(d.id || "")).delete();
    return {ok: true};
  }

  // إضافة قايمة نهائية كاملة مرة واحدة (أفضل شخصية): كل عنصر {name, field}، والأسامي الموجودة بالفعل مش بتتكرر
  if (act === "addCands") {
    const poll = String(d.poll || "");
    if (!/^person\d{4}$/.test(poll)) throw new HttpsError("invalid-argument", "الاستفتاء مش صحيح");
    const items = (Array.isArray(d.items) ? d.items : []).slice(0, 200);
    const nk = (x) => String(x || "").replace(/^(د|أ|ا|م|ا\.د|أ\.د)\s*[.\/]\s*/, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ً-ْـ]/g, "").replace(/\s+/g, "").toLowerCase();
    const ex = await db.collection("poll_candidates").where("poll", "==", poll).get();
    const have = new Set(ex.docs.map((x) => nk(x.data().name)));
    let order = ex.size;
    const added = [];
    const skipped = [];
    const b = db.batch();
    for (const it of items) {
      const name = cleanTxt(it && it.name, 80).replace(/\s+/g, " ");
      const field = cleanTxt(it && it.field, 120);
      if (name.length < 2) continue;
      if (have.has(nk(name))) { skipped.push(name); continue; }
      have.add(nk(name));
      const ref = db.collection("poll_candidates").doc();
      b.set(ref, {poll, name, field, active: true, order: ++order, pn: poll + "|" + nk(name), createdAt: FieldValue.serverTimestamp()});
      b.set(db.collection("poll_counts").doc(ref.id), {poll, n: 0});
      added.push(name);
    }
    if (added.length) await b.commit();
    return {added: added.length, skipped};
  }

  // استبعاد مرشح من قايمة التصويت أو إرجاعه (من غير ما أصواته تتمسح)
  if (act === "setCand") {
    const poll = String(d.poll || "");
    const cid = String(d.cid || "");
    if (!POLL_RE.test(poll) || !cid) throw new HttpsError("invalid-argument", "بيانات ناقصة");
    const ref = db.collection("poll_candidates").doc(cid);
    const cs = await ref.get();
    if (!cs.exists || cs.data().poll !== poll) throw new HttpsError("not-found", "المرشح مش موجود");
    await ref.update({active: d.active === true});
    return {ok: true};
  }


  // ===== الإيميلات المؤقتة: فحص المسابقة كلها / استبعاد مع نسخة احتياطية / استرجاع / مراجعة المحجوز =====
  if (act === "tempScan" || act === "tempVoid") {
    const poll = String(d.poll || "");
    if (!/^volunteer\d{4}$/.test(poll)) throw new HttpsError("invalid-argument", "الاستفتاء مش صحيح");
    const vs = await db.collection("poll_votes").where("poll", "==", poll).get();
    const users = await usersByUid(vs.docs.map((v) => String(v.get("uid") || v.id.replace(poll + "_", ""))));
    const per = {}; const domains = {}; const sus = [];
    // نفس الصندوق: أول صوت بيتحسب، والباقي مشبوه
    const firstByInbox = {};
    vs.docs.slice().sort((a, b) => ((a.get("createdAt") && a.get("createdAt").toMillis()) || 0) - ((b.get("createdAt") && b.get("createdAt").toMillis()) || 0)).forEach((v) => {
      const x = v.data(); if (x.void) return;
      const u = users[String(x.uid || v.id.replace(poll + "_", ""))];
      const n = u && u.email ? normVoterEmail(u.email) : "";
      if (n && !firstByInbox[n]) firstByInbox[n] = v.id;
    });
    // الأصوات «السريعة» بتتحسب مشبوهة بس لو جت في مجموعة (3+ لنفس المتسابق في دقيقتين)
    const vtime = (v) => { const x = v.data(); return (x.createdAt && x.createdAt.toMillis && x.createdAt.toMillis()) || (v.createTime && v.createTime.toMillis()) || 0; };
    const fastBy = {};
    vs.docs.forEach((v) => {
      const x = v.data(); if (x.void) return;
      const u = users[String(x.uid || v.id.replace(poll + "_", ""))];
      const s0 = u ? voteSuspectUser(u, vtime(v)) : null;
      if (s0 && s0.why === "fast-new") (fastBy[String(x.cid || "")] = fastBy[String(x.cid || "")] || []).push({id: v.id, t: vtime(v)});
    });
    const burst = new Set();
    Object.keys(fastBy).forEach((cid) => {
      const L = fastBy[cid].sort((a, b) => a.t - b.t);
      L.forEach((e) => { const n = L.filter((o) => Math.abs(o.t - e.t) <= 120000).length; if (n >= 3) burst.add(e.id); });
    });
    vs.docs.forEach((v) => {
      const x = v.data(); const cid = String(x.cid || "");
      const c = per[cid] = per[cid] || {total: 0, ok: 0, sus: 0, held: 0, susHeld: 0, void: 0};
      c.total++;
      if (x.void) { c.void++; return; }
      const u = users[String(x.uid || v.id.replace(poll + "_", ""))];
      let s2 = u ? voteSuspectUser(u, vtime(v)) : {why: "no-account", dom: ""};
      if (s2 && s2.why === "fast-new" && !burst.has(v.id)) s2 = null;
      if (!s2 && u && u.email && firstByInbox[normVoterEmail(u.email)] !== v.id) s2 = {why: "same-inbox", dom: "نفس صندوق إيميل صوّت قبل كده"};
      if (x.held) c.held++;
      if (s2 && x.held) c.susHeld++;
      if (s2) { c.sus++; domains[s2.dom || "(بدون)"] = (domains[s2.dom || "(بدون)"] || 0) + 1; sus.push({id: v.id, cid, dom: s2.dom || "(بدون)", held: !!x.held}); } else if (!x.held) c.ok++;
    });
    if (act === "tempScan") {
      // مقارنة العداد بعدد الأصوات المحسوبة فعلا (أي فرق = حد بيعدّل العداد مباشرة أو خطأ)
      const cs = await db.collection("poll_counts").where("poll", "==", poll).get();
      const mismatch = [];
      const seen = new Set();
      cs.forEach((c) => { seen.add(c.id); const p2 = per[c.id] || {total: 0, held: 0, void: 0}; const counted = p2.total - p2.held - p2.void; const n = c.get("n") || 0; if (n !== counted) mismatch.push({cid: c.id, counter: n, votes: counted}); });
      Object.keys(per).forEach((cid) => { if (!seen.has(cid)) { const p2 = per[cid]; const counted = p2.total - p2.held - p2.void; if (counted) mismatch.push({cid, counter: 0, votes: counted}); } });
      // نسجل مفتاح لكل صندوق إيميل صوّت، عشان أي حساب جديد لنفس الصندوق يتحجز لوحده
      const kops = Object.keys(firstByInbox).map((n) => (b) => b.set(db.collection("poll_voterkeys").doc(poll + "_" + require("crypto").createHash("sha256").update(n, "utf8").digest("hex").slice(0, 32)), {poll, vote: firstByInbox[n]}, {merge: true}));
      await commitInChunks(kops);
      return {per, domains, susTotal: sus.length, votes: vs.size, mismatch};
    }

    // استبعاد: بس الدومينات اللي الأدمن اختارها
    const pick = new Set((Array.isArray(d.domains) ? d.domains : []).map((x) => String(x)));
    const chosen = sus.filter((x) => pick.has(x.dom));
    if (!chosen.length) return {voided: 0};
    // نسخة احتياطية قبل أي تعديل: العدادات + كل الأصوات اللي هتتستبعد (من غير إيميلات)
    const cnt = await db.collection("poll_counts").where("poll", "==", poll).get();
    const counts = {}; cnt.forEach((c) => { counts[c.id] = c.get("n") || 0; });
    const bid = poll + "_" + new Date().toISOString().replace(/[:.]/g, "-");
    const bref = db.collection("poll_backups").doc(bid);
    await bref.set({poll, at: FieldValue.serverTimestamp(), kind: "tempVoid", domains: Array.from(pick), counts, n: chosen.length, restored: false});
    for (let i = 0; i < chosen.length; i += 1500) {
      await bref.collection("votes").doc(String(i / 1500)).set({rows: chosen.slice(i, i + 1500).map((x) => [x.id, x.cid, x.dom, x.held ? 1 : 0])});
    }
    const dec = {};
    const ops = chosen.map((x) => (b) => b.update(db.collection("poll_votes").doc(x.id), {void: true, held: false, voidAt: FieldValue.serverTimestamp(), voidWhy: "temp-domain", voidBackup: bid}));
    chosen.forEach((x) => { if (!x.held) dec[x.cid] = (dec[x.cid] || 0) + 1; });
    Object.keys(dec).forEach((cid) => ops.push((b) => b.update(db.collection("poll_counts").doc(cid), {n: FieldValue.increment(-dec[cid])})));
    await commitInChunks(ops);
    return {voided: chosen.length, backup: bid, perCand: dec};
  }

  // استبعاد بأكواد الإيصال (بعد الفحص اليدوي): معاينة الأول، وبعدين استبعاد مع نسخة احتياطية على السيرفر تقدر ترجعها
  if (act === "receiptPreview" || act === "receiptVoid") {
    const poll = String(d.poll || "");
    if (!/^volunteer\d{4}$/.test(poll)) throw new HttpsError("invalid-argument", "الاستفتاء مش صحيح");
    const want = new Set((Array.isArray(d.receipts) ? d.receipts : []).map((x) => String(x || "").trim().toUpperCase()).filter((x) => /^[A-Z0-9]{6,20}$/.test(x)).slice(0, 3000));
    if (!want.size) throw new HttpsError("invalid-argument", "مافيش أكواد صحيحة");
    const vs = await db.collection("poll_votes").where("poll", "==", poll).get();
    const found = []; const per = {}; const already = []; const seen = new Set();
    vs.forEach((v) => { const x = v.data(); const r = String(x.receipt || "").toUpperCase(); if (!want.has(r)) return; seen.add(r);
      if (x.void) { already.push(r); return; }
      found.push({id: v.id, cid: String(x.cid || ""), r, held: !!x.held}); per[String(x.cid || "")] = (per[String(x.cid || "")] || 0) + 1; });
    const missing = Array.from(want).filter((r) => !seen.has(r));
    if (act === "receiptPreview") return {found: found.length, per, already: already.length, missing};
    if (!found.length) return {voided: 0};
    const why = String(d.why || "مراجعة يدوية").slice(0, 120);
    const cnt = await db.collection("poll_counts").where("poll", "==", poll).get();
    const counts = {}; cnt.forEach((c) => { counts[c.id] = c.get("n") || 0; });
    const bid = poll + "_rcpt_" + new Date().toISOString().replace(/[:.]/g, "-");
    const bref = db.collection("poll_backups").doc(bid);
    await bref.set({poll, at: FieldValue.serverTimestamp(), kind: "receiptVoid", why, counts, n: found.length, restored: false});
    for (let i = 0; i < found.length; i += 1500) {
      await bref.collection("votes").doc(String(i / 1500)).set({rows: found.slice(i, i + 1500).map((x) => [x.id, x.cid, x.r, x.held ? 1 : 0])});
    }
    const dec = {};
    const ops = found.map((x) => (b) => b.update(db.collection("poll_votes").doc(x.id), {void: true, held: false, voidAt: FieldValue.serverTimestamp(), voidWhy: why, voidBackup: bid}));
    found.forEach((x) => { if (!x.held) dec[x.cid] = (dec[x.cid] || 0) + 1; });
    Object.keys(dec).forEach((cid) => ops.push((b) => b.update(db.collection("poll_counts").doc(cid), {n: FieldValue.increment(-dec[cid])})));
    await commitInChunks(ops);
    return {voided: found.length, backup: bid, perCand: dec};
  }

  // تصحيح العداد ليساوي عدد الأصوات المحسوبة فعلا (مع نسخة احتياطية للعدادات القديمة)
  if (act === "certStats") {
    const q = await db.collection("cert_stats").get();
    let total = {}; const rows = [];
    q.forEach((x) => { if (x.id === "_total") { total = x.data(); return; } const v = x.data(); rows.push({k: v.k, name: v.name || "", gov: v.gov || "", o: v.o || 0, p: v.p || 0, d: v.d || 0, f: v.f || 0, w: v.w || 0}); });
    delete total.at;
    rows.sort((a, b) => (b.p + b.d + b.f + b.w) - (a.p + a.d + a.f + a.w) || b.o - a.o);
    return {total, opened: {a: rows.filter((r) => r.k === "a").length, v: rows.filter((r) => r.k === "v").length}, top: rows.slice(0, 40)};
  }
  if (act === "fixCounts") {
    const poll = String(d.poll || "");
    if (!/^volunteer\d{4}$/.test(poll)) throw new HttpsError("invalid-argument", "الاستفتاء مش صحيح");
    const ids = new Set((Array.isArray(d.cids) ? d.cids : []).map(String));
    const vs = await db.collection("poll_votes").where("poll", "==", poll).get();
    const counted = {};
    vs.forEach((v) => { const x = v.data(); if (!x.void && !x.held) counted[String(x.cid)] = (counted[String(x.cid)] || 0) + 1; });
    const cs = await db.collection("poll_counts").where("poll", "==", poll).get();
    const old = {}; const ops = [];
    cs.forEach((c) => { if (!ids.has(c.id)) return; const want = counted[c.id] || 0; const n = c.get("n") || 0; if (n !== want) { old[c.id] = n; ops.push((b) => b.update(c.ref, {n: want})); } });
    if (!ops.length) return {fixed: 0};
    const bid = poll + "_counts_" + new Date().toISOString().replace(/[:.]/g, "-");
    await db.collection("poll_backups").doc(bid).set({poll, at: FieldValue.serverTimestamp(), kind: "fixCounts", counts: old, n: ops.length, restored: false});
    await commitInChunks(ops);
    return {fixed: ops.length, backup: bid, old};
  }

  if (act === "tempBackups") {
    const poll = String(d.poll || "");
    const s = await db.collection("poll_backups").where("poll", "==", poll).get();
    return {items: s.docs.map((x) => ({id: x.id, kind: x.get("kind") || "", n: x.get("n") || 0, restored: !!x.get("restored"), domains: (x.get("domains") || []).length,
      at: x.get("at") && x.get("at").toDate ? x.get("at").toDate().toISOString() : ""})).sort((a, b) => (a.at < b.at ? 1 : -1))};
  }

  if (act === "tempRestore") {
    const bid = String(d.backup || "");
    const bref = db.collection("poll_backups").doc(bid);
    const bs = await bref.get();
    if (!bs.exists) throw new HttpsError("not-found", "النسخة مش موجودة");
    if (bs.get("restored")) throw new HttpsError("failed-precondition", "النسخة دي اترجعت قبل كده");
    if (bs.get("kind") === "fixCounts") {
      const old = bs.get("counts") || {};
      await commitInChunks(Object.keys(old).map((cid) => (b) => b.update(db.collection("poll_counts").doc(cid), {n: old[cid]})));
      await bref.update({restored: true, restoredAt: FieldValue.serverTimestamp()});
      return {restored: Object.keys(old).length};
    }
    const parts = await bref.collection("votes").get();
    const rows = []; parts.forEach((p) => (p.get("rows") || []).forEach((r) => rows.push(r)));
    const inc = {}; const ops = [];
    for (const [id, cid, , wasHeld] of rows) {
      // اللي كان محجوز قبل الاستبعاد بيرجع محجوز (من غير ما يتحسب)، والباقي بيرجع يتحسب
      ops.push((b) => b.update(db.collection("poll_votes").doc(id), {void: false, held: !!wasHeld, voidAt: FieldValue.delete(), voidWhy: FieldValue.delete(), voidBackup: FieldValue.delete(), restoredFrom: bid}));
      if (!wasHeld) inc[cid] = (inc[cid] || 0) + 1;
    }
    Object.keys(inc).forEach((cid) => ops.push((b) => b.update(db.collection("poll_counts").doc(cid), {n: FieldValue.increment(inc[cid])})));
    await commitInChunks(ops);
    await bref.update({restored: true, restoredAt: FieldValue.serverTimestamp()});
    return {restored: rows.length};
  }

  // الأصوات المحجوزة تلقائيا (للمراجعة): لو فيها إيميل شركة حقيقي، الأدمن يقبله
  if (act === "heldList") {
    const poll = String(d.poll || "");
    const s = await db.collection("poll_votes").where("poll", "==", poll).where("held", "==", true).get();
    const users = await usersByUid(s.docs.map((v) => String(v.get("uid") || "")));
    return {items: s.docs.map((v) => { const u = users[String(v.get("uid") || "")] || {};
      return {id: v.id, cid: v.get("cid"), email: u.email || "", dom: v.get("heldDomain") || "", name: u.displayName || "",
        at: v.get("createdAt") && v.get("createdAt").toDate ? v.get("createdAt").toDate().toISOString() : ""}; })};
  }
  if (act === "heldApprove") {
    const ids = (Array.isArray(d.ids) ? d.ids : []).slice(0, 400).map(String);
    let n = 0;
    for (const id of ids) {
      await db.runTransaction(async (t) => {
        const ref = db.collection("poll_votes").doc(id); const s2 = await t.get(ref);
        if (!s2.exists || !s2.get("held") || s2.get("void")) return;
        t.update(ref, {held: false, approved: true, approvedAt: FieldValue.serverTimestamp()});
        t.update(db.collection("poll_counts").doc(String(s2.get("cid"))), {n: FieldValue.increment(1)});
        n++;
      });
    }
    return {approved: n};
  }

  if (act === "delCand") {
    const poll = String(d.poll || "");
    const cid = String(d.cid || "");
    if (!POLL_RE.test(poll) || !cid) throw new HttpsError("invalid-argument", "بيانات ناقصة");
    const candRef = db.collection("poll_candidates").doc(cid);
    const cs = await candRef.get();
    if (!cs.exists || cs.data().poll !== poll) throw new HttpsError("not-found", "المشترك مش موجود");
    const cand = cs.data();
    // الأصوات اللي راحت له بتتمسح، عشان أصحابها يقدروا يصوتوا لحد تاني
    const votes = await db.collection("poll_votes").where("poll", "==", poll).where("cid", "==", cid).get();
    let ops = [candRef, db.collection("poll_counts").doc(cid)].concat(votes.docs.map((v) => v.ref));
    let volDeleted = false;
    if (d.alsoVolunteer === true && cand.vid) {
      const vid = String(cand.vid);
      const privRef = db.collection("contacts_priv").doc("volunteers").collection("docs").doc(vid);
      const ps = await privRef.get().catch(() => null);
      const pv = ps && ps.exists ? ps.data() : {};
      if (pv.phoneNorm) ops.push(db.collection("reg_keys").doc("volunteer_p_" + regKeyHash("volunteer|p|" + pv.phoneNorm)));
      if (pv.emailNorm) ops.push(db.collection("reg_keys").doc("volunteer_e_" + regKeyHash("volunteer|e|" + pv.emailNorm)));
      ops.push(privRef, db.collection("volunteers").doc(vid));
      volDeleted = true;
    }
    while (ops.length) {
      const b = db.batch();
      ops.splice(0, 450).forEach((r) => b.delete(r));
      await b.commit();
    }
    return {ok: true, votes: votes.size, volDeleted};
  }

  throw new HttpsError("invalid-argument", "أمر غير معروف");
});

// ===== الأكاديمية: لينك متابعة للجهة الشريكة في تدريب مشترك =====
// الأدمن بيعمل لينك فيه مفتاح سري، والجهة الشريكة بتشوف بيه المسجلين في التدريب ده بس (من غير دخول لوحة الأدمن).
// المفتاح محفوظ في academy_partner_keys (السيرفر بس يقراه)، مش في مستند التدريب لأنه مفتوح للكل.
exports.academyPartner = onCall({region: "europe-west1"}, async (request) => {
  const d = request.data || {};
  const cid = String(d.cid || "").slice(0, 80);
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(cid)) throw new HttpsError("invalid-argument", "التدريب مش صحيح");
  const keyRef = db.collection("academy_partner_keys").doc(cid);

  if (d.action === "link") {
    assertAdmin(request);
    const cs = await db.collection("courses").doc(cid).get();
    if (!cs.exists) throw new HttpsError("not-found", "التدريب مش موجود");
    const ks = await keyRef.get();
    if (ks.exists && ks.data().key && d.renew !== true) return {key: ks.data().key};
    const key = require("crypto").randomBytes(18).toString("hex");
    await keyRef.set({key, partnerName: String(cs.data().partnerName || ""), createdAt: FieldValue.serverTimestamp()});
    return {key};
  }

  if (d.action === "view") {
    const key = String(d.key || "");
    const ks = await keyRef.get();
    const real = ks.exists ? String(ks.data().key || "") : "";
    const crypto = require("crypto");
    const ok = real && key.length === real.length && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(real));
    if (!ok) throw new HttpsError("permission-denied", "اللينك مش صحيح أو اتغير. اطلب لينك جديد من تنمويين مصر.");
    const cs = await db.collection("courses").doc(cid).get();
    if (!cs.exists) throw new HttpsError("not-found", "التدريب مش موجود");
    const c = cs.data();
    const q = await db.collection("course_registrations").where("courseId", "==", cid).get();
    const ts = (v) => (v && v.toMillis ? v.toMillis() : 0);
    const regs = q.docs.map((x) => {
      const r = x.data();
      return {name: r.name || "", org: r.org || "", jobTitle: r.jobTitle || "", gov: r.gov || "", phone: r.phone || "", email: r.email || "",
        status: r.status || "new", cert: !!r.certId, at: ts(r.createdAt), walkin: !!r.walkin,
        att: Object.keys(r.att || {}).filter((k) => /^s\d+$/.test(k) && r.att[k]).map((k) => +k.slice(1)).sort()};
    }).sort((a, b) => b.at - a.at);
    return {course: {title: c.title || "", partnerName: c.partnerName || "", startDate: c.startDate || "", endDate: c.endDate || "",
      timeText: c.timeText || "", seats: +c.seats || 0, status: c.status || "", sessions: Math.max(1, Math.min(10, +c.sessions || 1))}, regs, at: Date.now()};
  }

  throw new HttpsError("invalid-argument", "أمر غير معروف");
});

// ===== الأكاديمية: تأكيد الحضور قبل التدريب + كود الحضور وقت الجلسة =====
// المتدرب بيكتب رقم الموبايل اللي سجل بيه (وكود الجلسة وقت التدريب) في attend.html، والسيرفر بيعلّم التسجيل.
// الأكواد محفوظة في academy_att (السيرفر بس يقراها)، فمحدش يقدر يعرف الكود غير من الجلسة نفسها.
const ATT_OPEN_HOURS = 4; // الكود بيتقفل لوحده بعد 4 ساعات لو نسيت تقفله
function normEgPhone(p) {
  let d = String(p || "").replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/[۰-۹]/g, (c) => "۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/[^\d]/g, "");
  if (/^0020\d{10}$/.test(d)) d = "0" + d.slice(4);
  else if (/^20\d{10}$/.test(d)) d = "0" + d.slice(2);
  else if (/^1\d{9}$/.test(d)) d = "0" + d;
  return d;
}
// الحد بيتحسب على المحاولات الغلط بس (رقم مش مسجل أو كود غلط)، علشان ناس كتير على نفس شبكة الموبايل يقدروا يسجلوا عادي
function attIpRef(request) {
  const ip = String((request.rawRequest && (request.rawRequest.headers["x-forwarded-for"] || request.rawRequest.ip)) || "").split(",")[0].trim();
  return db.collection("academy_rl").doc(require("crypto").createHash("sha256").update("att" + ip).digest("hex").slice(0, 32));
}
const ATT_WIN = 15 * 60e3, ATT_MAX_FAIL = 30;
async function attBlocked(request) {
  const s = await attIpRef(request).get().catch(() => null), d = s && s.exists ? s.data() : {};
  return !!(d.t && Date.now() - d.t < ATT_WIN && (d.n || 0) >= ATT_MAX_FAIL);
}
async function attFail(request) {
  const ref = attIpRef(request);
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref), d = s.exists ? s.data() : {};
    const fresh = !d.t || Date.now() - d.t > ATT_WIN;
    tx.set(ref, {t: fresh ? Date.now() : d.t, n: (fresh ? 0 : (d.n || 0)) + 1});
  }).catch(() => {});
}
exports.academyAttend = onCall({region: "europe-west1"}, async (request) => {
  const d = request.data || {};
  // متابعة فتح الشهادات من السيرفر (أعداد وتواريخ بس، من غير بيانات شخصية) علشان ما تعتمدش على قواعد Firestore
  if (d.action === "certTrack") {
    const id = String(d.id || "").slice(0, 80);
    const kind = ["view", "downloads", "shares"].includes(d.kind) ? d.kind : "";
    if (!/^[A-Za-z0-9_-]{4,80}$/.test(id) || !kind) return {ok: false};
    const ref = db.collection("certificates").doc(id);
    const cs0 = await ref.get();
    if (!cs0.exists) return {ok: false};
    const x = cs0.data() || {}; const up = {};
    if (kind === "view") {
      if (d.first) up.views = FieldValue.increment(1);
      if (!x.firstViewedAt) up.firstViewedAt = FieldValue.serverTimestamp();
      if (d.own && !x.ownerViewedAt) up.ownerViewedAt = FieldValue.serverTimestamp();
      up.lastViewedAt = FieldValue.serverTimestamp();
    } else up[kind] = FieldValue.increment(1);
    await ref.update(up);
    return {ok: true};
  }
  const cid = String(d.cid || "").slice(0, 80);
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(cid)) throw new HttpsError("invalid-argument", "التدريب مش صحيح");
  const attRef = db.collection("academy_att").doc(cid);
  const cs = await db.collection("courses").doc(cid).get();
  if (!cs.exists) throw new HttpsError("not-found", "التدريب مش موجود");
  const c = cs.data();
  const total = Math.max(1, Math.min(10, +c.sessions || 1));
  const now = Date.now();
  const isOpen = (x) => x && x.open && x.closesAt && x.closesAt > now;

  if (d.action === "info") {
    const as = await attRef.get(), codes = (as.exists && as.data().codes) || {};
    let open = 0;
    for (let s = 1; s <= total; s++) if (isOpen(codes[s])) { open = s; break; }
    return {title: c.title || "", partnerName: c.partnerName || "", timeText: c.timeText || "", startDate: c.startDate || "", endDate: c.endDate || "",
      sessions: total, open, finished: c.status === "finished", certAny: c.certAny === true};
  }

  if (d.action === "state" || d.action === "code") {
    assertAdmin(request);
    if (d.action === "code") {
      const s = String(Math.max(1, Math.min(total, +d.s || 1)));
      await db.runTransaction(async (tx) => {
        const as = await tx.get(attRef), codes = (as.exists && as.data().codes) || {};
        const cur = codes[s] || {};
        if (d.op === "new" || !cur.code) cur.code = String(require("crypto").randomInt(1000, 10000));
        if (d.op === "open") { cur.open = true; cur.openedAt = now; cur.closesAt = now + ATT_OPEN_HOURS * 3600e3; }
        if (d.op === "close") { cur.open = false; cur.closesAt = now; }
        codes[s] = cur;
        tx.set(attRef, {codes}, {merge: true});
      });
    }
    const as = await attRef.get(), codes = (as.exists && as.data().codes) || {};
    const out = {};
    for (let s = 1; s <= total; s++) {
      const x = codes[s] || {};
      out[s] = {code: x.code || "", open: !!isOpen(x), closesAt: x.closesAt || 0};
    }
    return {sessions: total, codes: out};
  }

  // قبل التسجيل: هل الرقم أو الإيميل متسجل في التدريب ده قبل كده؟ (بيرجع نعم/لأ بس)
  if (d.action === "check") {
    if (await attBlocked(request)) throw new HttpsError("resource-exhausted", "محاولات كتير. استنى شوية وجرب تاني.");
    const phone = normEgPhone(d.phone);
    const email = String(d.email || "").trim().toLowerCase().slice(0, 120);
    let phoneUsed = false, emailUsed = false;
    if (/^\d{8,15}$/.test(phone)) phoneUsed = (await db.collection("course_registrations").doc(cid + "_" + phone).get()).exists;
    if (email.includes("@")) {
      const q = await db.collection("course_registrations").where("courseId", "==", cid).where("email", "==", email).limit(1).get();
      emailUsed = !q.empty;
    }
    return {phone: phoneUsed, email: emailUsed};
  }

  // ضغطة على لينك جروب الواتساب (بعد التسجيل أو بعد تأكيد الحضور): بنسجل إنه داس علشان الأدمن يعرف مين محتاج يتضاف يدوي
  if (d.action === "wa") {
    if (await attBlocked(request)) throw new HttpsError("resource-exhausted", "محاولات غلط كتير.");
    const phone = normEgPhone(d.phone);
    if (!/^\d{8,15}$/.test(phone)) throw new HttpsError("invalid-argument", "الرقم مش صحيح");
    const regRef = db.collection("course_registrations").doc(cid + "_" + phone);
    const rs = await regRef.get();
    if (!rs.exists) { await attFail(request); throw new HttpsError("not-found", "التسجيل مش موجود"); }
    const up = {waClicks: FieldValue.increment(1), waLastAt: FieldValue.serverTimestamp()};
    if (!rs.data().waClickedAt) up.waClickedAt = FieldValue.serverTimestamp();
    await regRef.update(up);
    return {ok: true};
  }

  if (d.action === "confirm" || d.action === "checkin") {
    if (await attBlocked(request)) throw new HttpsError("resource-exhausted", "محاولات غلط كتير. استنى ربع ساعة وجرب تاني.");
    const phone = normEgPhone(d.phone);
    const email = String(d.email || "").trim().toLowerCase().slice(0, 120);
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
    const byEmail = async () => {
      if (!emailOk) return null;
      const q = await db.collection("course_registrations").where("courseId", "==", cid).where("email", "==", email).limit(1).get();
      return q.empty ? null : q.docs[0];
    };
    let regRef = null; let rs = null;
    if (/^01[0125]\d{8}$/.test(phone)) {
      regRef = db.collection("course_registrations").doc(cid + "_" + phone);
      rs = await regRef.get();
      if (!rs.exists) rs = null;
    } else if (!(d.action === "checkin" && emailOk && !d.walkin)) {
      throw new HttpsError("invalid-argument", "اكتب رقم الموبايل صح (11 رقم)");
    }
    // نسي الرقم، أو سجل برقم تاني: بندور بالإيميل
    if (!rs && emailOk) { const x = await byEmail(); if (x) { rs = x; regRef = x.ref; } }
    if (!rs) {
      // حضور من غير تسجيل سابق: مسموح وقت الجلسة بس، وبكود صحيح ومفتوح
      if (d.action === "checkin" && d.walkin) {
        const w = d.walkin || {};
        const name = String(w.name || "").trim().replace(/\s+/g, " ").slice(0, 80);
        if (name.length < 5 || name.split(" ").length < 2) throw new HttpsError("invalid-argument", "اكتب اسمك بالكامل (اسمين على الأقل) زي ما عايزه في الشهادة");
        if (!/^01[0125]\d{8}$/.test(phone)) throw new HttpsError("invalid-argument", "اكتب رقم الموبايل صح (11 رقم)");
        if (!emailOk) throw new HttpsError("invalid-argument", "اكتب الإيميل صح، هتستلم عليه الشهادة");
        const code0 = String(d.code || "").replace(/[٠-٩]/g, (x) => "٠١٢٣٤٥٦٧٨٩".indexOf(x)).replace(/\D/g, "");
        const as0 = await attRef.get(), codes0 = (as0.exists && as0.data().codes) || {};
        let ok0 = false;
        for (let s = 1; s <= total; s++) { const x = codes0[s]; if (x && x.code === code0 && isOpen(x)) ok0 = true; }
        if (!ok0) { await attFail(request); throw new HttpsError("permission-denied", "التسجيل وقت الجلسة محتاج كود الحضور الصحيح اللي قاله المحاضر."); }
        regRef = db.collection("course_registrations").doc(cid + "_" + phone);
        await regRef.set({courseId: cid, courseTitle: c.title || "", name, phone, email, gov: String(w.gov || "").slice(0, 40), org: String(w.org || "").trim().slice(0, 120),
          jobTitle: "", consent: true, status: "confirmed", source: "walkin", walkin: true, selfConfirmedAt: FieldValue.serverTimestamp(),
          confirmedAt: FieldValue.serverTimestamp(), createdAt: FieldValue.serverTimestamp()});
        rs = await regRef.get();
      } else {
        await attFail(request);
        throw new HttpsError("not-found", d.action === "checkin" ?
          (emailOk && !/^01[0125]\d{8}$/.test(phone) ? "الإيميل ده مش مسجل في التدريب ده." : "الرقم ده مش مسجل في التدريب ده.") :
          "الرقم ده مش مسجل في التدريب ده. اكتب الرقم اللي سجلت بيه.", {reason: "notreg"});
      }
    }
    const r = rs.data();
    const first = String(r.name || "").trim().split(/\s+/)[0] || "";

    if (d.action === "confirm") {
      if (c.status === "finished") throw new HttpsError("failed-precondition", "التدريب ده خلص.");
      let st = r.status || "new";
      const cup = {updatedAt: FieldValue.serverTimestamp()};
      if (!r.selfConfirmedAt) cup.selfConfirmedAt = FieldValue.serverTimestamp();
      if (st === "new") { st = "confirmed"; cup.status = st; cup.confirmedAt = FieldValue.serverTimestamp(); }
      if (st !== "cancelled") await regRef.update(cup);
      const ok = st === "confirmed" || st === "attended";
      return {name: first, status: st, link: ok ? (c.link || "") : "", waGroup: ok ? (c.waGroup || "") : "", timeText: c.timeText || ""};
    }

    // checkin
    if (r.status === "cancelled") throw new HttpsError("failed-precondition", "تسجيلك في التدريب ده متلغي. كلم الأكاديمية.");
    const code = String(d.code || "").replace(/[٠-٩]/g, (x) => "٠١٢٣٤٥٦٧٨٩".indexOf(x)).replace(/\D/g, "");
    if (!/^\d{4}$/.test(code)) throw new HttpsError("invalid-argument", "الكود 4 أرقام");
    const as = await attRef.get(), codes = (as.exists && as.data().codes) || {};
    let hit = 0, closed = false;
    for (let s = 1; s <= total; s++) {
      const x = codes[s];
      if (x && x.code === code) { if (isOpen(x)) { hit = s; break; } closed = true; }
    }
    if (!hit) await attFail(request);
    if (!hit) throw new HttpsError("permission-denied", closed ? "الكود ده مقفول. الكود بيشتغل وقت الجلسة بس." : "الكود مش صحيح. اتأكد منه من المحاضر.");
    const att = Object.assign({}, r.att || {});
    const already = !!att["s" + hit];
    if (!already) att["s" + hit] = FieldValue.serverTimestamp();
    let done = 0;
    for (let s = 1; s <= total; s++) if (att["s" + s]) done++;
    const up = {updatedAt: FieldValue.serverTimestamp()};
    if (!already) up["att.s" + hit] = FieldValue.serverTimestamp();
    // certAny: الشهادة لأي حد حضر جلسة واحدة على الأقل (إعداد من الأدمن لكل تدريب)
    const need = c.certAny === true ? 1 : total;
    if (done >= need && r.status !== "attended") up.status = "attended";
    await regRef.update(up);
    return {name: first, s: hit, already, done, total, certOk: done >= need, certAny: c.certAny === true};
  }

  throw new HttpsError("invalid-argument", "أمر غير معروف");
});

// ===== بوابة «أفضل جمعية 2026»: قايمة الجمعيات المرشحة بالمحافظة + لينكات ألبومات التصويت على فيسبوك =====
// التصويت الرسمي على فيسبوك بالريأكت، والصفحة دي بتعرض القايمة وبتودي للألبوم بس (مفيش عد أصوات هنا).
// البيانات في assoc2026 و assoc2026_cfg، والسيرفر بس اللي بيقراها ويكتبها، فمش محتاجة أي تعديل في الـ rules.
const ASSOC_COL = "assoc2026";
const ASSOC_APPLY_CLOSE = "2026-12-17T21:59:00Z"; // آخر يوم للترشيح الإضافي: الخميس 17 ديسمبر 11:59 م بتوقيت القاهرة
const ASSOC_GOVS = ["القاهرة", "الإسكندرية", "الجيزة", "القليوبية", "الشرقية", "الدقهلية", "البحيرة", "الغربية", "المنوفية", "كفر الشيخ", "دمياط", "بورسعيد", "الإسماعيلية", "السويس", "شمال سيناء", "جنوب سيناء", "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر", "الوادي الجديد", "مطروح"];
function assocGov(v) {
  const s = String(v || "").trim().replace(/\s+/g, " ");
  if (!s || /غير\s*محدد/.test(s)) return "";
  const n = (x) => x.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^ال/, "").replace(/\s+/g, "");
  return ASSOC_GOVS.find((g) => n(g) === n(s)) || null;
}
function assocUrl(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  if (!/^https:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.watch)\//i.test(s) || s.length > 500) return null;
  return s;
}
function assocKey(s) {
  return String(s || "").replace(/^(جمعية|جمعيه|مؤسسة|مؤسسه)\s+/, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ً-ْـ]/g, "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
}
const ASSOC_STOP = new Set(["جمعيه", "مؤسسه", "الجمعيه", "المؤسسه", "الخيريه", "خيريه", "للتنميه", "التنميه", "تنميه", "لتنميه", "المجتمع", "المحلي", "والتنميه", "الاعمال", "للاعمال", "والاعمال", "الشامله", "الاجتماعيه", "للخدمات", "مصر"]);
function assocCore(s) {
  return String(s || "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ً-ْـ]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ").toLowerCase().split(/\s+/).filter((w) => w && !ASSOC_STOP.has(w)).join("");
}
function assocSim(a, b) {
  const x = assocCore(a), y = assocCore(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if ((x.includes(y) || y.includes(x)) && Math.min(x.length, y.length) >= 4) return 0.9;
  const bg = (t) => { const m = new Map(); for (let i = 0; i < t.length - 1; i++) { const k = t.substr(i, 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = bg(x), B = bg(y);
  let c = 0;
  A.forEach((v, k) => { if (B.has(k)) c += Math.min(v, B.get(k)); });
  return 2 * c / (Math.max(x.length - 1, 1) + Math.max(y.length - 1, 1));
}
function assocRegNo(v) {
  return String(v || "").replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/\D/g, "").slice(0, 12);
}
function assocIp(request) {
  return String((request.rawRequest && (request.rawRequest.headers["x-forwarded-for"] || request.rawRequest.ip)) || "x").split(",")[0].trim();
}
let assocCache = null;
exports.assocPortal = onCall({region: "europe-west1"}, async (request) => {
  const d = request.data || {};
  const act = String(d.action || "list");
  const cfgRef = db.collection("assoc2026_cfg").doc("main");
  const isAdmin = !!(request.auth && String(request.auth.token.email || "").toLowerCase() === ADMIN_EMAIL && request.auth.token.email_verified === true);

  if (act === "list") {
    if (!isAdmin && assocCache && Date.now() - assocCache.t < 60000) return assocCache.v;
    const [cs, ls] = await Promise.all([cfgRef.get(), db.collection(ASSOC_COL).get()]);
    const cfg = cs.exists ? cs.data() : {};
    let items = ls.docs.map((x) => {
      const v = x.data();
      const o = {id: x.id, name: v.name || "", gov: v.gov || "", photo: v.photo || "", hidden: v.hidden === true, late: v.late === true, withdrawn: v.withdrawn === true};
      if (isAdmin && v.late) Object.assign(o, {phone: v.phone || "", page: v.page || "", appliedAt: v.createdAt ? v.createdAt.toMillis() : 0, possibleDup: v.possibleDup || []});
      if (isAdmin && v.regNo) o.regNo = v.regNo;
      if (isAdmin && v.cardAt) o.cardAt = v.cardAt.toMillis ? v.cardAt.toMillis() : 0;
      if (isAdmin && v.waAt) o.waAt = v.waAt.toMillis ? v.waAt.toMillis() : 0;
      return o;
    });
    if (!isAdmin) {
      if (cfg.live !== true) {
        const v = {live: false};
        assocCache = {t: Date.now(), v};
        return v;
      }
      items = items.filter((x) => !x.hidden).map((x) => ({id: x.id, name: x.name, gov: x.gov, photo: x.photo, late: x.late, withdrawn: x.withdrawn}));
    }
    const v = {live: cfg.live === true, albums: cfg.albums || {}, voteClose: cfg.voteClose || "", applyClose: cfg.applyClose || ASSOC_APPLY_CLOSE, items};
    if (!isAdmin) assocCache = {t: Date.now(), v};
    return v;
  }

  // ترشيح إضافي من الجمعيات نفسها (فورم عام لحد ميعاد applyClose): بتظهر على طول بعلامة «إضافي»، والأدمن يقدر يخفيها أو يحذفها
  if (act === "apply") {
    const cs = await cfgRef.get();
    const close = Date.parse((cs.exists && cs.data().applyClose) || ASSOC_APPLY_CLOSE);
    if (!(Date.now() < close)) throw new HttpsError("failed-precondition", "الترشيح الإضافي قفل");
    const rlRef = db.collection("assoc2026_rl").doc(regKeyHash("apply|" + assocIp(request)));
    const rl = await rlRef.get();
    const win = Date.now() - 3600000;
    const hits = ((rl.exists && rl.data().t) || []).filter((t) => t > win);
    if (hits.length >= 8) throw new HttpsError("resource-exhausted", "اتسجلت جمعيات كتير من نفس الشبكة، جرّب بعد ساعة");
    const name = cleanTxt(d.name, 150).replace(/\s+/g, " ");
    if (name.length < 3) throw new HttpsError("invalid-argument", "اكتب اسم الجمعية كامل");
    const gov = assocGov(d.gov);
    if (!gov) throw new HttpsError("invalid-argument", "اختار المحافظة");
    const phone = normEgPhone(d.phone);
    if (!/^01\d{9}$/.test(phone)) throw new HttpsError("invalid-argument", "اكتب رقم موبايل مصري صحيح للتواصل");
    const page = cleanTxt(d.page, 300);
    if (page && !/^https?:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me)\//i.test(page)) throw new HttpsError("invalid-argument", "لينك الصفحة لازم يكون لينك فيسبوك");
    if (d.oneBranch !== true) throw new HttpsError("invalid-argument", "لازم توافق على شرط الفرع الواحد");
    const regNo = assocRegNo(d.regNo);
    if (d.regNo && (regNo.length < 2)) throw new HttpsError("invalid-argument", "رقم الإشهار مش صحيح");
    const key = assocKey(name);
    const all = (await db.collection(ASSOC_COL).get()).docs.map((x) => Object.assign({id: x.id}, x.data()));
    const same = all.find((x) => (x.key || assocKey(x.name)) === key);
    if (same) throw new HttpsError("already-exists", "الجمعية دي موجودة في القايمة بالفعل باسم «" + same.name + "»");
    if (regNo) {
      const r = all.find((x) => x.regNo && x.regNo === regNo);
      if (r) throw new HttpsError("already-exists", "رقم الإشهار ده متسجل بالفعل لجمعية «" + r.name + "»");
    }
    // أسامي قريبة (الأسامي اتاخدت من اللوجوهات فممكن تتكتب بأكتر من شكل): بنسأل الأول قبل ما نسجل
    const similar = all.filter((x) => !x.hidden).map((x) => ({id: x.id, name: x.name, gov: x.gov || "", s: assocSim(x.name, name)}))
      .filter((x) => x.s >= (x.gov === gov ? 0.62 : 0.8)).sort((a, b) => b.s - a.s).slice(0, 4);
    if (similar.length && d.force !== true) return {similar: similar.map((x) => ({id: x.id, name: x.name, gov: x.gov}))};
    const ref = await db.collection(ASSOC_COL).add({name, gov, photo: "", hidden: false, late: true, phone, page, key, regNo,
      possibleDup: similar.map((x) => x.id), createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()});
    await rlRef.set({t: hits.concat([Date.now()])}); // الحد بيتحسب على التسجيلات اللي نجحت بس
    assocCache = null;
    return {ok: true, id: ref.id};
  }

  // طلب تعديل بيانات جمعية موجودة (الاسم/المحافظة/رقم الإشهار): بيروح للأدمن يراجعه، ومفيش تعديل مباشر من بره
  if (act === "editReq") {
    const id = String(d.id || "");
    const ref = id && db.collection(ASSOC_COL).doc(id);
    const cur = ref && await ref.get();
    if (!cur || !cur.exists) throw new HttpsError("not-found", "الجمعية مش موجودة");
    const rlRef = db.collection("assoc2026_rl").doc(regKeyHash("edit|" + assocIp(request)));
    const rl = await rlRef.get();
    const hits = ((rl.exists && rl.data().t) || []).filter((t) => t > Date.now() - 3600000);
    if (hits.length >= 10) throw new HttpsError("resource-exhausted", "طلبات كتير من نفس الشبكة، جرّب بعد ساعة");
    const c = cur.data();
    const name = cleanTxt(d.name, 150).replace(/\s+/g, " ");
    const gov = d.gov ? assocGov(d.gov) : (c.gov || "");
    if (gov === null) throw new HttpsError("invalid-argument", "المحافظة مش صحيحة");
    const regNo = assocRegNo(d.regNo);
    const phone = normEgPhone(d.phone);
    if (!/^01\d{9}$/.test(phone)) throw new HttpsError("invalid-argument", "اكتب رقم موبايل مصري صحيح للتواصل");
    const ch = {};
    if (name && name !== c.name) ch.name = name;
    if (gov !== (c.gov || "")) ch.gov = gov;
    if (regNo && regNo !== (c.regNo || "")) ch.regNo = regNo;
    const note = cleanTxt(d.note, 400);
    if (!Object.keys(ch).length && !note) throw new HttpsError("invalid-argument", "مفيش تعديل");
    await db.collection("assoc2026_edits").add({aid: id, oldName: c.name || "", oldGov: c.gov || "", ch, note, phone, status: "pending", createdAt: FieldValue.serverTimestamp()});
    await rlRef.set({t: hits.concat([Date.now()])});
    return {ok: true};
  }

  assertAdmin(request);
  assocCache = null;

  // تعليم إن كارت الجمعية اتعمل (اتحمل من الأدمن)، عشان نفرق بين «محتاجة كارت» و«الكارت جاهز ناقص لينكه»
  // تعليم إن الأدمن فتح واتساب للجمعية وبعتلها لينك التصويت (للمتابعة بس)
  // جمعية اعتذرت عن الاستكمال: الكارت يفضل ظاهر، والنتيجة تتحجب من الترتيب والنشرة
  if (act === "withdraw") {
    const id = String(d.id || "");
    if (!id) throw new HttpsError("invalid-argument", "بيانات ناقصة");
    await db.collection(ASSOC_COL).doc(id).update(d.on === false ? {withdrawn: false, withdrawnAt: FieldValue.delete()} : {withdrawn: true, withdrawnAt: FieldValue.serverTimestamp()});
    assocCache = null;
    return {ok: true};
  }
  if (act === "waMark") {
    const id = String(d.id || "");
    if (!id) throw new HttpsError("invalid-argument", "بيانات ناقصة");
    await db.collection(ASSOC_COL).doc(id).update({waAt: FieldValue.serverTimestamp(), waCount: FieldValue.increment(1)});
    return {ok: true};
  }
  if (act === "cardMark") {
    const ids = (Array.isArray(d.ids) ? d.ids : []).map(String).filter(Boolean).slice(0, 400);
    for (let i = 0; i < ids.length; i += 400) {
      const b = db.batch();
      ids.slice(i, i + 400).forEach((id) => b.update(db.collection(ASSOC_COL).doc(id), {cardAt: FieldValue.serverTimestamp()}));
      await b.commit();
    }
    return {ok: true};
  }
  if (act === "edits") {
    const q = await db.collection("assoc2026_edits").where("status", "==", "pending").limit(100).get();
    return {edits: q.docs.map((x) => Object.assign({id: x.id}, x.data(), {createdAt: x.data().createdAt ? x.data().createdAt.toMillis() : 0}))};
  }
  if (act === "editDo") {
    const er = db.collection("assoc2026_edits").doc(String(d.id || ""));
    const e = await er.get();
    if (!e.exists || e.data().status !== "pending") throw new HttpsError("not-found", "الطلب مش موجود");
    if (d.accept === true) {
      const ch = Object.assign({}, e.data().ch);
      if (ch.name) ch.key = assocKey(ch.name);
      ch.updatedAt = FieldValue.serverTimestamp();
      await db.collection(ASSOC_COL).doc(e.data().aid).update(ch);
    }
    await er.update({status: d.accept === true ? "done" : "rejected", doneAt: FieldValue.serverTimestamp()});
    return {ok: true};
  }

  if (act === "save") {
    const name = cleanTxt(d.name, 150).replace(/\s+/g, " ");
    if (name.length < 2) throw new HttpsError("invalid-argument", "اكتب اسم الجمعية");
    const gov = assocGov(d.gov);
    if (gov === null) throw new HttpsError("invalid-argument", "المحافظة مش صحيحة");
    const photo = assocUrl(d.photo);
    if (photo === null) throw new HttpsError("invalid-argument", "لينك الصورة لازم يكون لينك فيسبوك");
    const up = {name, gov, photo, hidden: d.hidden === true, key: assocKey(name), updatedAt: FieldValue.serverTimestamp()};
    if (d.regNo !== undefined) up.regNo = assocRegNo(d.regNo);
    const id = String(d.id || "");
    if (id) {
      const ref = db.collection(ASSOC_COL).doc(id);
      if (!(await ref.get()).exists) throw new HttpsError("not-found", "الجمعية مش موجودة");
      await ref.update(up);
      return {ok: true, id};
    }
    const dup = await db.collection(ASSOC_COL).where("key", "==", up.key).limit(1).get();
    if (!dup.empty) throw new HttpsError("already-exists", "الجمعية دي موجودة في القايمة بالفعل");
    up.createdAt = FieldValue.serverTimestamp();
    const ref = await db.collection(ASSOC_COL).add(up);
    return {ok: true, id: ref.id};
  }

  if (act === "del") {
    const id = String(d.id || "");
    if (!id) throw new HttpsError("invalid-argument", "بيانات ناقصة");
    await db.collection(ASSOC_COL).doc(id).delete();
    return {ok: true};
  }

  // لصق قايمة: كل سطر «اسم الجمعية | المحافظة» (الترقيم في أول السطر بيتشال لوحده، و«غير محددة» = من غير محافظة)
  if (act === "bulk") {
    const lines = String(d.text || "").slice(0, 60000).split(/\r?\n/);
    const ex = await db.collection(ASSOC_COL).get();
    const seen = new Map(ex.docs.map((x) => [x.data().key || assocKey(x.data().name), x]));
    const add = [];
    const upd = [];
    const bad = [];
    let same = 0;
    for (const raw of lines) {
      const ln = raw.replace(/^[\s\d٠-٩.)\-–—:|｜]+/, "").trim();
      if (!ln) continue;
      const parts = ln.split(/\s*[|｜]\s*/);
      const name = cleanTxt(parts[0], 150).replace(/\s+/g, " ");
      const gov = assocGov(parts[1] || "");
      const photo = assocUrl(parts[2] || "");
      if (name.length < 2 || gov === null || photo === null) {
        bad.push(raw.trim().slice(0, 120));
        continue;
      }
      const key = assocKey(name);
      const old = seen.get(key);
      if (old && !old.ref) { same++; continue; }
      if (old) {
        const o = old.data();
        const ch = {};
        if ((o.gov || "") !== gov && d.updateGov === true) ch.gov = gov;
        if (photo && (o.photo || "") !== photo) ch.photo = photo;
        if (Object.keys(ch).length) upd.push([old.ref, ch]);
        else same++;
        continue;
      }
      seen.set(key, {data: () => ({name, gov, photo})});
      add.push({name, gov, photo, hidden: false, key, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()});
    }
    const ops = add.map((x) => ["a", x]).concat(upd.map((x) => ["u", x]));
    while (ops.length) {
      const b = db.batch();
      ops.splice(0, 450).forEach(([t, x]) => {
        if (t === "a") b.set(db.collection(ASSOC_COL).doc(), x);
        else b.update(x[0], Object.assign({updatedAt: FieldValue.serverTimestamp()}, x[1]));
      });
      await b.commit();
    }
    return {added: add.length, updated: upd.length, same, bad};
  }

  if (act === "cfg") {
    const up = {updatedAt: FieldValue.serverTimestamp()};
    if (typeof d.live === "boolean") up.live = d.live;
    if (d.albums && typeof d.albums === "object") {
      const al = {};
      for (const [k, v] of Object.entries(d.albums)) {
        const g = k === "_" ? "_" : assocGov(k);
        const u = assocUrl(v);
        if (u === null) throw new HttpsError("invalid-argument", "لينك ألبوم " + k + " لازم يكون لينك فيسبوك");
        if (g && u) al[g] = u;
      }
      up.albums = al;
    }
    if (d.voteClose !== undefined) up.voteClose = cleanTxt(d.voteClose, 60);
    if (d.applyClose !== undefined) up.applyClose = cleanTxt(d.applyClose, 40);
    await cfgRef.set(up, {merge: true});
    if (up.albums) await cfgRef.update({albums: up.albums});
    return {ok: true};
  }

  // نشرة التصويت: حفظ قراءة يومية للأصوات (من ملف الريأكتات) وعرض القراءات السابقة. للأدمن بس.
  if (act === "snapSave") {
    const day = String(d.day || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpsError("invalid-argument", "التاريخ مش صحيح");
    const rows = Array.isArray(d.rows) ? d.rows.slice(0, 400) : [];
    if (!rows.length) throw new HttpsError("invalid-argument", "الملف فاضي");
    const clean = rows.map((r) => ({
      id: cleanTxt(r.id, 40), name: cleanTxt(r.name, 150), gov: cleanTxt(r.gov, 30),
      v: Math.max(0, Math.min(1e7, parseInt(r.v, 10) || 0)), pid: cleanTxt(r.pid, 30), inc: r.inc !== false,
    }));
    // كل قراءة ليها مستند لوحدها بالتاريخ والساعة، علشان قرايتين في نفس اليوم ما يمسحوش بعض
    const stamp = cleanTxt(d.stamp, 30);
    const id = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(stamp) ? stamp.slice(0, 16).replace(":", "") : day;
    await db.collection("assoc2026_snaps").doc(id).set({day, stamp, rows: clean, savedAt: FieldValue.serverTimestamp()});
    return {ok: true};
  }
  if (act === "snapList") {
    const q = await db.collection("assoc2026_snaps").orderBy("day", "desc").limit(90).get();
    return {snaps: q.docs.map((x) => {
      const v = x.data();
      return {day: v.day, stamp: v.stamp || "", rows: v.rows || []};
    })};
  }

  throw new HttpsError("invalid-argument", "أمر غير معروف");
});

// ===== متابعة حسابات منصة الفرص (للأدمن بس) =====
// بيقرا بروفايل كل جمعية بصلاحيات السيرفر ويحسب نسبة الاكتمال بنفس معادلة المنصة بالظبط (profileCompleteness في app.html)،
// وبيجمع استهلاك الذكاء الاصطناعي لكل جمعية من fp_usage لكل الشهور.
function fpProfilePct(raw, org) {
  const BLANK_DOCS = {}; ["reg", "audit", "tax", "board", "finance", "psea", "antifraud", "procurement", "data", "hr"].forEach((k) => { BLANK_DOCS[k] = {s: "غير متوفر", ref: ""}; });
  let P = raw;
  if (!P) P = {name: org.name || "", short: org.name || "", email: org.email || "", phone: org.phone || "", hq: org.gov || "", reg: org.regNumber || ""};
  P = Object.assign({name: "", reg: "", vision: "", mission: "", themes: [], govs: [], groups: [], budgets: {}, ownFunds: 0, projects: [], team: [], partners: [],
    systems: {finance: "", me: "", procurement: "", comm: ""}, achievements: ""}, P);
  P.docs = Object.assign({}, BLANK_DOCS, P.docs || {});
  const A = (x) => (Array.isArray(x) ? x : []);
  const miss = []; const chk = (c, m) => { if (!c) miss.push(m); };
  chk(P.name, "اسم الجمعية"); chk(P.reg, "رقم الإشهار"); chk(P.vision, "الرؤية"); chk(P.mission, "الرسالة");
  chk(A(P.themes).length, "مجالات العمل"); chk(A(P.govs).length, "المحافظات"); chk(A(P.groups).length, "الفئات المستهدفة");
  chk(Object.values(P.budgets || {}).filter(Number).length >= 2, "ميزانيات آخر سنتين"); chk(A(P.projects).length >= 2, "مشروعات سابقة (2 على الأقل)");
  chk(A(P.team).length >= 3, "الفريق الرئيسي"); chk(A(P.partners).length, "الشركاء"); chk((P.systems || {}).me, "نظام المتابعة والتقييم"); chk((P.systems || {}).finance, "النظام المالي");
  const dv = Object.values(P.docs);
  chk(dv.filter((d) => d && d.s === "متوفر").length >= 6, "مستندات وسياسات"); chk(dv.every((d) => !d || d.s !== "متوفر" || d.ref), "مراجع المستندات");
  chk(P.achievements, "الإنجازات"); chk(+P.ownFunds, "الموارد الذاتية");
  return {pct: Math.round((17 - miss.length) / 17 * 100), miss};
}
exports.fpFollow = onCall({region: "europe-west1"}, async (request) => {
  assertAdmin(request);
  const [orgs, usage] = await Promise.all([db.collection("orgs").get(), db.collection("fp_usage").get()]);
  const use = {};
  usage.docs.forEach((d) => {
    const x = d.data() || {}; const id = x.orgId; if (!id || id === "_total") return;
    const u = use[id] || (use[id] = {calls: 0, usd: 0, full: 0, months: 0, month: {calls: 0, usd: 0}, last: 0, tasks: {}});
    u.calls += +x.calls || 0; u.usd += +x.usd || 0; u.full += +(((x.by || {}).full || {}).calls) || 0; u.months++;
    Object.entries(x.tasks || {}).forEach(([k, v]) => { u.tasks[k] = (u.tasks[k] || 0) + (+v || 0); });
    if (x.month === new Date().toISOString().slice(0, 7)) u.month = {calls: +x.calls || 0, usd: +x.usd || 0};
    const l = x.last && x.last.toMillis ? x.last.toMillis() : 0; if (l > u.last) u.last = l;
  });
  const out = {};
  await Promise.all(orgs.docs.map(async (o) => {
    const org = o.data() || {};
    const s = await db.doc("orgs/" + o.id + "/fp/profile").get();
    let raw = null; let at = 0;
    if (s.exists) {
      const x = s.data() || {};
      if (typeof x.j === "string") { try { raw = JSON.parse(x.j); } catch (e) { raw = null; } at = x.u && x.u.toMillis ? x.u.toMillis() : 0; } else raw = x;
    }
    const p = fpProfilePct(raw, org);
    out[o.id] = {pct: p.pct, miss: p.miss, has: !!raw, at, use: use[o.id] || null};
  }));
  return {ok: true, at: Date.now(), orgs: out};
});


// ===== تنبيهات الأدمن بالإيميل (بدل EmailJS) =====
// بتتبعت من admin@tanmoyeenmasr.com عن طريق Zoho SMTP، لما حد يملا فورم في التطبيق.
// السر ZOHO_SMTP_PASS = App Password من Zoho (مش باسورد الحساب).
const ZOHO_SMTP_PASS = defineSecret("ZOHO_SMTP_PASS");
const NOTIFY_FROM = "admin@tanmoyeenmasr.com";
const NOTIFY_TO = "admin@tanmoyeenmasr.com";
const NOTIFY_MAX_PER_HOUR = 40; // حماية من إن حد يغرق الصندوق برسايل
const FIELD_AR = {
  name: "الاسم", info: "التواصل", type: "النوع", msg: "الرسالة", title: "العنوان", org: "الجهة", gov: "المحافظة",
  sec: "المجال", dl: "آخر موعد", contact: "التواصل", link: "اللينك", desc: "التفاصيل", reporter: "اللي بعت",
  budget: "الميزانية", sal: "المرتب", orgName: "الجهة", regNumber: "رقم الإشهار", regNum: "رقم الإشهار",
  unifiedNum: "الرقم الموحد", phone: "الموبايل", orgEmail: "إيميل الجهة", contactName: "المسؤول",
  contactEmail: "إيميل المسؤول", email: "الإيميل", requests: "الطلبات", notes: "ملاحظات", consultType: "نوع الاستشارة",
  delegate: "المفوض", jobTitle: "المسمى الوظيفي", spec: "التخصص", exp: "الخبرة", deadline: "آخر موعد",
  decision: "القرار", note: "ملاحظات", quoteNo: "رقم العرض",
};
const FIELD_SKIP = new Set(["status", "timestamp", "submittedAt", "id", "logo", "color", "cat", "source", "duplicateKey",
  "_ptype", "consent", "date", "at", "createdAt"]);
function docToText(x) {
  const lines = [];
  for (const [k, v] of Object.entries(x || {})) {
    if (FIELD_SKIP.has(k) || v == null || v === "") continue;
    if (typeof v !== "string" && typeof v !== "number") continue;
    lines.push((FIELD_AR[k] || k) + ": " + String(v).slice(0, 2000));
  }
  return lines.join("\n");
}
let _mailer = null;
function mailer() {
  if (!_mailer) {
    const nodemailer = require("nodemailer");
    _mailer = nodemailer.createTransport({host: "smtp.zoho.com", port: 465, secure: true,
      auth: {user: NOTIFY_FROM, pass: ZOHO_SMTP_PASS.value()}});
  }
  return _mailer;
}
async function notifyAdmin(subject, body, replyTo) {
  // حد بالساعة
  const hourKey = new Date().toISOString().slice(0, 13);
  const ref = db.collection("mail_state").doc("admin_notify");
  const ok = await db.runTransaction(async (tx) => {
    const sn = await tx.get(ref);
    const st = sn.exists ? sn.data() : {};
    const n = st.hour === hourKey ? (st.n || 0) : 0;
    if (n >= NOTIFY_MAX_PER_HOUR) return false;
    tx.set(ref, {hour: hourKey, n: n + 1, total: FieldValue.increment(1)}, {merge: true});
    return true;
  });
  if (!ok) { console.warn("notify limit reached", subject); return; }
  const msg = {from: "تنمويين مصر <" + NOTIFY_FROM + ">", to: NOTIFY_TO, subject: String(subject).slice(0, 180),
    text: body + "\n\n— تنبيه أوتوماتيك من تطبيق تنمويين مصر"};
  if (replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(replyTo)) msg.replyTo = replyTo;
  await mailer().sendMail(msg);
}
function emailIn(x) {
  for (const k of ["email", "contactEmail", "orgEmail", "info", "contact"]) {
    const m = String(x[k] || "").match(/[^\s@]+@[^\s@]+\.[^\s@]{2,}/);
    if (m) return m[0];
  }
  return "";
}
const NOTIFY_OPTS = (doc) => ({document: doc, region: "europe-west1", secrets: [ZOHO_SMTP_PASS]});

exports.mailContactMessage = onDocumentCreated(NOTIFY_OPTS("contact_messages/{id}"), async (e) => {
  const x = e.data && e.data.data(); if (!x) return;
  await notifyAdmin("📧 رسالة جديدة - " + (x.type || "تواصل"), docToText(x), emailIn(x));
});
exports.mailPendingPost = onDocumentCreated(NOTIFY_OPTS("pending_jobs/{id}"), async (e) => {
  const x = e.data && e.data.data(); if (!x) return;
  const t = x._ptype === "tender" ? "📋 مناقصة جديدة للمراجعة - " : "💼 وظيفة جديدة للمراجعة - ";
  await notifyAdmin(t + (x.title || ""), docToText(x), emailIn(x));
});
exports.mailConsultation = onDocumentCreated(NOTIFY_OPTS("consultations/{id}"), async (e) => {
  const x = e.data && e.data.data(); if (!x) return;
  await notifyAdmin("📋 طلب استشارة جديد - " + (x.consultType || x.orgName || ""), docToText(x), emailIn(x));
});
exports.mailAtharTrial = onDocumentCreated(NOTIFY_OPTS("athar_trials/{id}"), async (e) => {
  const x = e.data && e.data.data(); if (!x) return;
  await notifyAdmin("🌿 طلب تجربة أثر جديد - " + (x.orgName || ""), docToText(x), emailIn(x));
});
exports.mailFundingBooking = onDocumentCreated(NOTIFY_OPTS("funding_waitlist/{id}"), async (e) => {
  return; // متوقف بطلب الأدمن 2027-01-01 (لإرجاعه: امسح السطر ده وانشر functions:mailFundingBooking)
  // eslint-disable-next-line no-unreachable
  const x = e.data && e.data.data(); if (!x) return;
  await notifyAdmin("💰 حجز جديد لمنصة المنح - " + (x.orgName || ""), docToText(x), emailIn(x));
});
exports.mailCandidateRequest = onDocumentCreated(NOTIFY_OPTS("candidate_requests/{id}"), async (e) => {
  const x = e.data && e.data.data(); if (!x) return;
  await notifyAdmin("👥 طلب مرشحين جديد - " + (x.orgName || ""), docToText(x), emailIn(x));
});
exports.mailQuoteResponse = onDocumentWritten(NOTIFY_OPTS("quote_responses/{tok}"), async (e) => {
  const after = e.data && e.data.after && e.data.after.exists ? e.data.after.data() : null;
  if (!after) return;
  const before = e.data.before && e.data.before.exists ? e.data.before.data() : null;
  if (before && before.decision === after.decision && before.note === after.note) return;
  let assoc = "";
  try { const q = await db.collection("quote_public").doc(e.params.tok).get(); if (q.exists) assoc = q.data().assoc || ""; } catch (_e) { /* ignore */ }
  const head = after.decision === "accepted" ? "✅ موافقة على عرض سعر " : "💬 استفسار على عرض سعر ";
  await notifyAdmin(head + (after.quoteNo || "") + " - " + assoc, "الجمعية: " + assoc + "\n" + docToText(after));
});

// ================= تقارير زيارات الموقع tanmoyeenmasr.com (Google Analytics) =================
// الأدمن بس. بيقرا أرقام مجمّعة من GA4 (من غير أي بيانات لزائر بعينه).
// محتاج: Analytics Data API متفعّل + حساب الـ compute واخد Viewer على الـ property.
const GA_PROPERTY = "537935401";
const SITE_HOSTS = ["tanmoyeenmasr.com", "www.tanmoyeenmasr.com"];
async function gaToken() {
  const r = await fetch("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/analytics.readonly", {headers: {"Metadata-Flavor": "Google"}});
  if (!r.ok) throw new Error("token " + r.status);
  return (await r.json()).access_token;
}
async function gaCall(tok, method, body) {
  const r = await fetch("https://analyticsdata.googleapis.com/v1beta/properties/" + GA_PROPERTY + ":" + method, {
    method: "POST", headers: {"Authorization": "Bearer " + tok, "Content-Type": "application/json"}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (j.error && j.error.message) || ("HTTP " + r.status);
    const e = new Error(msg); e.status = r.status; throw e;
  }
  return j;
}
function gaRows(rep) {
  return (rep && rep.rows || []).map((row) => ({
    d: (row.dimensionValues || []).map((v) => v.value),
    m: (row.metricValues || []).map((v) => +v.value || 0),
  }));
}
exports.siteStats = onCall({region: "europe-west1"}, async (request) => {
  assertAdmin(request);
  const days = Math.min(90, Math.max(7, Math.floor(+((request.data || {}).days) || 30)));
  const from = days + "daysAgo";
  const host = {filter: {fieldName: "hostName", inListFilter: {values: SITE_HOSTS}}};
  let tok;
  try { tok = await gaToken(); } catch (e) { throw new HttpsError("internal", "تعذر الحصول على صلاحية Analytics"); }
  let batch;
  try {
    batch = await gaCall(tok, "batchRunReports", {requests: [
      {dateRanges: [{startDate: "today", endDate: "today", name: "today"}, {startDate: "6daysAgo", endDate: "today", name: "d7"}, {startDate: "29daysAgo", endDate: "today", name: "d30"}],
        metrics: [{name: "activeUsers"}, {name: "sessions"}, {name: "screenPageViews"}, {name: "averageSessionDuration"}], dimensionFilter: host},
      {dateRanges: [{startDate: from, endDate: "today"}], dimensions: [{name: "date"}], metrics: [{name: "activeUsers"}, {name: "sessions"}], dimensionFilter: host, orderBys: [{dimension: {dimensionName: "date"}}], limit: 100},
      {dateRanges: [{startDate: from, endDate: "today"}], dimensions: [{name: "sessionSource"}], metrics: [{name: "sessions"}], dimensionFilter: host, limit: 12, orderBys: [{metric: {metricName: "sessions"}, desc: true}]},
      {dateRanges: [{startDate: from, endDate: "today"}], dimensions: [{name: "deviceCategory"}], metrics: [{name: "activeUsers"}], dimensionFilter: host},
      {dateRanges: [{startDate: from, endDate: "today"}], dimensions: [{name: "region"}], metrics: [{name: "activeUsers"}], dimensionFilter: host, limit: 12, orderBys: [{metric: {metricName: "activeUsers"}, desc: true}]},
    ]});
  } catch (e) {
    if (e.status === 403) throw new HttpsError("permission-denied", "حساب الـ function لسه ماخدش صلاحية Viewer على Google Analytics، أو الـ API مش متفعّل");
    throw new HttpsError("internal", "Analytics: " + String(e.message || e).slice(0, 200));
  }
  const R = (batch.reports || []).map(gaRows);
  const totals = {};
  R[0].forEach((r) => { totals[r.d[0]] = {users: r.m[0], sessions: r.m[1], views: r.m[2], avgSec: Math.round(r.m[3])}; });
  // الضغط على المنصات: محتاج custom dimensions (target / section). لو لسه ما اتعملتش بنرجّع عدد الضغطات الإجمالي بس
  const clickFilter = {andGroup: {expressions: [host, {filter: {fieldName: "eventName", stringFilter: {value: "cta_click"}}}]}};
  let clicks = null, sections = null, clicksTotal = 0, clicksNote = "";
  try {
    const c = await gaCall(tok, "batchRunReports", {requests: [
      {dateRanges: [{startDate: from, endDate: "today"}], dimensions: [{name: "customEvent:target"}], metrics: [{name: "eventCount"}, {name: "totalUsers"}], dimensionFilter: clickFilter, limit: 40, orderBys: [{metric: {metricName: "eventCount"}, desc: true}]},
      {dateRanges: [{startDate: from, endDate: "today"}], dimensions: [{name: "customEvent:section"}], metrics: [{name: "eventCount"}], dimensionFilter: clickFilter, limit: 20, orderBys: [{metric: {metricName: "eventCount"}, desc: true}]},
    ]});
    clicks = gaRows(c.reports[0]).map((r) => ({k: r.d[0], n: r.m[0], u: r.m[1]}));
    sections = gaRows(c.reports[1]).map((r) => ({k: r.d[0], n: r.m[0]}));
  } catch (e) {
    clicksNote = "خانات target و section لسه ما اتعملتش في Google Analytics (Custom definitions)";
  }
  try {
    const t = await gaCall(tok, "runReport", {dateRanges: [{startDate: from, endDate: "today"}], metrics: [{name: "eventCount"}], dimensionFilter: clickFilter});
    clicksTotal = (gaRows(t)[0] || {m: [0]}).m[0];
  } catch (e) { /* مش مهم */ }
  return {
    days, totals,
    daily: R[1].map((r) => ({date: r.d[0], users: r.m[0], sessions: r.m[1]})),
    sources: R[2].map((r) => ({k: r.d[0], n: r.m[0]})),
    devices: R[3].map((r) => ({k: r.d[0], n: r.m[0]})),
    regions: R[4].map((r) => ({k: r.d[0], n: r.m[0]})),
    clicks, sections, clicksTotal, clicksNote,
    at: new Date().toISOString(),
  };
});
