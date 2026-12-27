/**
 * Stable user-facing presentation for an automatically generated local analysis.
 * This module never infers an incident or creates a referee verdict.
 */
export function buildAutomatedResultSummary(record) {
  if (!record || typeof record !== 'object') return Object.freeze({
    code: 'NO_RESULT', titleAr: 'لا توجد نتيجة محفوظة',
    detailAr: 'لم يُحفظ تقرير تحليل صالح لهذا الفيديو.',
    decisionAr: 'لم يصدر قرار تحكيمي', tone: 'warning',
  });
  if (record.status === 'FAILED') return Object.freeze({
    code: 'ANALYSIS_FAILED', titleAr: 'تعذر إكمال التحليل',
    detailAr: 'توقفت إحدى مراحل الفحص. لا تُعرض هذه المحاولة كتحليل مكتمل.',
    decisionAr: 'لم يصدر قرار تحكيمي', tone: 'danger',
  });
  const readiness = record.incidentReview?.readinessStatus;
  const map = {
    EVIDENCE_INTEGRITY_FAILED: ['فشل التحقق من سلامة الأدلة','توجد مشكلة في بصمة الفيديو أو الإطارات؛ لا يمكن الاعتماد على هذه النتيجة.','danger'],
    INSUFFICIENT_EVIDENCE: ['الأدلة غير كافية','لا تتوفر أدلة مرئية أو زمنية كافية لتقييم الواقعة بأمان.','warning'],
    OFFSIDE_GEOMETRY_NOT_VERIFIABLE: ['هندسة التسلل غير قابلة للتحقق','لا تتوفر معايرة وقياسات هندسية موثوقة لتحديد موقف التسلل.','warning'],
    REFEREE_MODEL_NOT_VALIDATED: ['النموذج التحكيمي غير معتمد','اكتمل الرصد العام، لكن لا يوجد نموذج متخصص اجتاز اختبارات التحقق المستقلة لهذه الفئة.','warning'],
    REVIEW_READY: ['اكتمل فحص الأدلة الأولي','اجتازت الأدلة الفحوص التقنية الأولية فقط. هذا لا يثبت الواقعة ولا يصدر قرارًا تحكيميًا.','success'],
  };
  const [titleAr, detailAr, tone] = map[readiness] ?? map.REFEREE_MODEL_NOT_VALIDATED;
  return Object.freeze({
    code: readiness ?? 'REFEREE_MODEL_NOT_VALIDATED',
    titleAr, detailAr, tone,
    decisionAr: 'لم يصدر قرار تحكيمي',
  });
}
