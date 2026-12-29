/**
 * Arabic presentation layer for evidence readiness.
 * This translates technical gate output; it never changes the gate or issues a verdict.
 */
const STATUS_COPY = Object.freeze({
  EVIDENCE_INTEGRITY_FAILED: {
    labelAr: 'فشل التحقق من سلامة الأدلة',
    explanationAr: 'توقّف الفحص لأن بصمة المصدر أو الإطارات لم تُثبت. لا تستخدم هذه الأدلة لإصدار استنتاج.',
    tone: 'danger',
  },
  INSUFFICIENT_EVIDENCE: {
    labelAr: 'الأدلة الحالية غير كافية',
    explanationAr: 'هناك معلومات أو زوايا أو لحظات أساسية غير مثبتة. النتيجة الصحيحة الآن هي الامتناع عن الحكم.',
    tone: 'warning',
  },
  OFFSIDE_GEOMETRY_NOT_VERIFIABLE: {
    labelAr: 'هندسة التسلل غير قابلة للتحقق',
    explanationAr: 'لا تتوفر معايرة وإسقاط هندسي ولحظة لعب الكرة وقياسات عدم يقين معتمدة. لن نرسم خط تسلل تخمينيًا.',
    tone: 'warning',
  },
  REFEREE_MODEL_NOT_VALIDATED: {
    labelAr: 'نموذج القرار التحكيمي غير معتمد',
    explanationAr: 'الرصد العام لا يثبت مخالفة أو تسللًا. لا يوجد حاليًا نموذج متخصص لهذه الواقعة اجتاز التحقق والمعايرة.',
    tone: 'warning',
  },
  REVIEW_READY: {
    labelAr: 'اجتازت الأدلة الفحوص التقنية الأولية',
    explanationAr: 'اجتازت حزمة الأدلة الفحوص التقنية المحددة فقط. لا تُعد هذه النتيجة إثباتًا للواقعة أو قرارًا تحكيميًا آليًا.',
    tone: 'success',
  },
});

const REQUIREMENTS = Object.freeze({
  'verified source and frame hashes': 'التحقق من بصمات الفيديو الأصلي وجميع الإطارات',
  'at least one usable source frame': 'وجود إطار واحد صالح على الأقل من المصدر',
  'verified source timestamps': 'التحقق من الطوابع الزمنية للإطارات',
  'verified incident moment': 'تحديد لحظة الواقعة والتحقق منها',
  'unobstructed view of the relevant action': 'رؤية واضحة وغير محجوبة للحركة محل المراجعة',
  'verified camera calibration': 'معايرة الكاميرا والتحقق منها',
  'verified pitch-plane mapping': 'إسقاط أرضية الملعب والتحقق من مطابقته',
  'verified moment the ball was played': 'تحديد لحظة لعب/لمس الكرة والتحقق منها',
  'verified second-last-opponent context': 'التحقق من موضع ثاني آخر منافس',
  'visible relevant attacker body parts': 'ظهور أجزاء جسم المهاجم ذات الصلة',
  'measurement uncertainty within validated tolerance': 'قياس عدم اليقين ضمن هامش معتمد',
  'quantified position uncertainty within the permitted tolerance': 'قياس عدم يقين الموضع ضمن الحد المسموح',
  incidentType: 'نوع الواقعة غير معروف أو غير مدعوم',
});

const REASONS = Object.freeze({
  UNKNOWN_OR_UNSUPPORTED_INCIDENT_TYPE: 'نوع الواقعة غير معروف أو غير مدعوم.',
  SOURCE_OR_FRAME_INTEGRITY_NOT_VERIFIED: 'تعذر إثبات سلامة الملف الأصلي أو أحد الإطارات.',
  OFFSIDE_GEOMETRY_INPUT_MISSING: 'بيانات هندسة التسلل الأساسية غير متوفرة.',
  OFFSIDE_GEOMETRY_REQUIREMENTS_NOT_MET: 'متطلبات هندسة التسلل أو قياس عدم اليقين لم تكتمل.',
  'ONLY_ONE_VIEW_AVAILABLE; PARALLAX_OR_OCCLUSION_MAY_REMAIN': 'تتوفر زاوية واحدة فقط؛ قد يؤثر اختلاف المنظور أو الحجب على التقييم.',
  NO_VALIDATED_INCIDENT_SPECIFIC_MODEL_AVAILABLE: 'لا يتوفر نموذج متخصص معتمد ومطابق لنوع الواقعة.',
  NO_TRUSTED_ADMITTED_INCIDENT_SPECIFIC_MODEL_REGISTRY: 'لا توجد حاليًا قائمة موثوقة وموقعة تثبت اعتماد نموذج متخصص لهذه الواقعة؛ لذلك يظل إصدار الحكم الآلي محظورًا.',
  EVIDENCE_PACKET_READY_FOR_REVIEW_ONLY: 'اجتازت حزمة الأدلة الفحوص التقنية الأولية فقط، وليست حكمًا تحكيميًا.',
});

export function describeDecisionReadiness(readiness) {
  if (!readiness) return Object.freeze({
    status: 'PENDING',
    labelAr: 'بانتظار فحص سلامة الأدلة',
    explanationAr: 'لم يكتمل فحص سلامة الفيديو والإطارات بعد.',
    tone: 'neutral',
    verdictPermitted: false,
  });
  const copy = STATUS_COPY[readiness.status] ?? STATUS_COPY.INSUFFICIENT_EVIDENCE;
  return Object.freeze({
    status: readiness.status,
    ...copy,
    verdictPermitted: false,
  });
}

export function localizeEvidenceRequirement(value) {
  return REQUIREMENTS[value] ?? 'متطلب أدلة غير مكتمل: ' + String(value);
}

export function localizeReadinessReason(value) {
  return REASONS[value] ?? 'سبب فني: ' + String(value);
}
