import {useCallback,useEffect,useRef,useState,type ComponentRef} from 'react';
import {ActivityIndicator,Image,RefreshControl,ScrollView,Text,TouchableOpacity,View} from 'react-native';
import {useFocusEffect,Link} from 'expo-router';
import {getLocalEvidenceSource,listLocalEvidence,verifyLocalEvidence,type SavedEvidenceFrame,type SavedEvidenceSummary} from '../../src/evidence/localEvidenceStore';
import {runChunkedLocalVideoAnalysis,type ChunkedAnalysisSummary} from '../../src/evidence/localChunkedAnalysisRunner';
import {loadLocalAnalysisPresentationPage} from '../../src/evidence/localAnalysisPresentationPage';
import {listLocalAnalyses,type LocalAnalysisRecord} from '../../src/evidence/localAnalysisStore';
import {detectLocalFrame,getLocalVisionStatus,type LocalFrameDetectionResult,type LocalVisionStatus} from '../../src/vision/localObjectDetection';
import {cancelLocalVideoAnalysis,decodeNextLocalEvidenceBatch,pauseLocalVideoAnalysis} from '../../src/evidence/localVideoDecodePipeline';
import {saveLocalAnalysis} from '../../src/evidence/localAnalysisStore';
import {buildTemporalTracklets,summarizeFramePerformance,type TemporalTracklets} from '../../src/vision/temporalDetectionTracker.mjs';
import {buildTrackletObservationIndex} from '../../src/vision/trackletObservationIndex.mjs';
import {buildTrackletPathTrails} from '../../src/vision/trackletPathTrails.mjs';
import {evaluateDecisionReadiness, type IncidentType} from '../../src/referee/decisionEvidenceGate.mjs';
import {describeDecisionReadiness, localizeEvidenceRequirement, localizeReadinessReason} from '../../src/referee/readinessPresentation.mjs';
import {reconcileEvidenceSelection} from '../../src/evidence/newEvidenceSelection.mjs';
import {buildEvidenceTimelineEntries} from '../../src/evidence/evidenceTimeline.mjs';
import {resolveIfabRuleset} from '../../src/laws/ifabRulesetResolver.mjs';
import {scanCandidateWindows} from '../../src/vision/candidateEventScanner.mjs';
import {findTemporalBallPlayerCues} from '../../src/vision/temporalBallPlayerCues.mjs';
import {auditTemporalCoverage} from '../../src/vision/temporalCoverageAudit.mjs';
import {scanDenseLocalCandidateWindows,type DenseCandidateScanResult} from '../../src/vision/localDenseCandidateScan';
import {getOrderedDecodedFrameCheckpoints,mergeDecodedFrameCheckpoints} from '../../src/evidence/decodedFrameCheckpointMerge.mjs';

const C={bg:'#070B14',surface:'#0D1625',panel:'#111E30',line:'#263B56',mint:'#75E2CF',cyan:'#6ABCEB',white:'#F3F7FC',muted:'#9EADC2',amber:'#F0C77A',red:'#F08E8E'};
type AuditState='idle'|'running'|'passed'|'failed';
type PipelinePhase='idle'|'verifying'|'decoding'|'detecting'|'tracking'|'saving';
type VisionFrameResult={frame:SavedEvidenceFrame;result:LocalFrameDetectionResult};
function Stage({number,title,subtitle,state}:{number:string;title:string;subtitle:string;state:'passed'|'failed'|'blocked'|'pending'}) {
 const color=state==='passed'?C.mint:state==='failed'?C.red:state==='blocked'?C.amber:C.muted;
 const label=state==='passed'?'مكتمل / VERIFIED':state==='failed'?'فشل / FAILED':state==='blocked'?'متوقف بوضوح / BLOCKED':'لم يبدأ / NOT RUN';
 return <View style={{flexDirection:'row',gap:12,paddingVertical:12,borderTopWidth:1,borderTopColor:C.line}}>
  <View style={{width:30,height:30,borderRadius:10,backgroundColor:'#14243A',alignItems:'center',justifyContent:'center'}}><Text style={{color:C.cyan,fontWeight:'900'}}>{number}</Text></View>
  <View style={{flex:1,gap:4}}><Text style={{color:C.white,fontSize:13,fontWeight:'900'}}>{title}</Text><Text style={{color:C.muted,fontSize:11,lineHeight:17}}>{subtitle}</Text></View>
  <Text style={{color,fontSize:9,fontWeight:'900',alignSelf:'center'}}>{label}</Text>
 </View>;
}
export default function AnalysisRoomScreen(){
 const [items,setItems]=useState<SavedEvidenceSummary[]>([]);
 const [selected,setSelected]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [refreshing,setRefreshing]=useState(false);
 const [audit,setAudit]=useState<AuditState>('idle');
 const [integrity,setIntegrity]=useState<boolean|null>(null);
 const [error,setError]=useState('');
 const [modelStatus,setModelStatus]=useState<LocalVisionStatus|null>(null);
 const [visionResults,setVisionResults]=useState<VisionFrameResult[]>([]);
 const [activeTimelineFrame,setActiveTimelineFrame]=useState<string|null>(null);
 const scrollRef=useRef<ComponentRef<typeof ScrollView>|null>(null);
 const frameOffsetsRef=useRef<Record<string,number>>({});
 const [visionBusy,setVisionBusy]=useState(false);
 const [pipelinePhase,setPipelinePhase]=useState<PipelinePhase>('idle');
 const [failedPhase,setFailedPhase]=useState<PipelinePhase|null>(null);
 const [visionProgress,setVisionProgress]=useState(0);
 const [visionTotalFrames,setVisionTotalFrames]=useState(0);
 const [savedAnalysisId,setSavedAnalysisId]=useState<string|null>(null);
 const [savedAnalysis,setSavedAnalysis]=useState<LocalAnalysisRecord|null>(null);
 const [temporalTrackCount,setTemporalTrackCount]=useState(0);
 const [temporalTracking,setTemporalTracking]=useState<TemporalTracklets|null>(null);
 const [performanceSummary,setPerformanceSummary]=useState<ReturnType<typeof summarizeFramePerformance>|null>(null);
 const [candidateScan,setCandidateScan]=useState<ReturnType<typeof scanCandidateWindows>|null>(null);
 const [temporalBallPlayerCues,setTemporalBallPlayerCues]=useState<ReturnType<typeof findTemporalBallPlayerCues>|null>(null);
 const [temporalCoverage,setTemporalCoverage]=useState<ReturnType<typeof auditTemporalCoverage>|null>(null);
 const [denseScan,setDenseScan]=useState<DenseCandidateScanResult|null>(null);
 const [chunkedSummary,setChunkedSummary]=useState<ChunkedAnalysisSummary|null>(null);
 const [chunkedPage,setChunkedPage]=useState<{pageIndex:number;pageCount:number;totalResults:number}|null>(null);
 const [chunkedPageBusy,setChunkedPageBusy]=useState(false);
 const incidentType:IncidentType='OTHER';
 const autoRunAttemptedRef=useRef<Set<string>>(new Set());
 const knownEvidenceIdsRef=useRef<Set<string>|null>(null);
 const previousSelectedRef=useRef<string|null>(null);
 const cancelRequestedRef=useRef(false);
 const pauseRequestedRef=useRef(false);
 const runPipelineRef=useRef<()=>Promise<void>>(async()=>{});
 const load=useCallback(async()=>{try{
  const found=await listLocalEvidence();
  const reconciliation=reconcileEvidenceSelection(
   found.map(item=>item.id),
   knownEvidenceIdsRef.current===null?null:[...knownEvidenceIdsRef.current],
   null,
  );
  knownEvidenceIdsRef.current=new Set(reconciliation.knownIds);
  // Use the functional state value: load is intentionally stable and must not
  // capture a stale selection from the first render.
  setSelected(current=>reconciliation.addedIds.length>0
   ?reconciliation.addedIds[0]
   :current&&found.some(item=>item.id===current)?current:found[0]?.id??null);
  setItems(found);setError('');
 }catch(e){setError(e instanceof Error?e.message:'تعذر قراءة أرشيف الأدلة المحلي.');}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();void getLocalVisionStatus().then(setModelStatus);},[load]);
 useFocusEffect(useCallback(()=>{void load();void getLocalVisionStatus().then(setModelStatus);},[load]));
 const current=items.find(x=>x.id===selected)??null;
 useEffect(()=>{
  if(previousSelectedRef.current===selected)return;
  previousSelectedRef.current=selected;
  setAudit('idle');setIntegrity(null);setActiveTimelineFrame(null);frameOffsetsRef.current={};
  setVisionResults([]);setVisionProgress(0);setVisionTotalFrames(0);setChunkedSummary(null);setChunkedPage(null);setSavedAnalysisId(null);setSavedAnalysis(null);setTemporalTrackCount(0);setTemporalTracking(null);
  setPerformanceSummary(null);setCandidateScan(null);setTemporalBallPlayerCues(null);setTemporalCoverage(null);setDenseScan(null);setFailedPhase(null);setError('');
 },[selected]);
 useEffect(()=>{
  if(!selected){setSavedAnalysis(null);return;}
  let active=true;
  void listLocalAnalyses().then(records=>{
   if(!active)return;
   const record=records.find(item=>item.evidenceId===selected)??null;
   setSavedAnalysis(record);setTemporalTracking(record?.temporalTracking??null);
   setTemporalTrackCount(record?.temporalTracking?.tracks.length??0);
  }).catch(()=>{if(active)setSavedAnalysis(null);});
  return()=>{active=false;};
 },[selected]);
 const readiness=current&&integrity!==null?evaluateDecisionReadiness({
  incidentType,
  sourceIntegrityVerified:integrity===true,
  usableFrameCount:current.frames.length,
  sourceTimestampsVerified:current.frames.length>0&&current.frames.every(frame=>frame.timestampBasis==='actual'),
  relevantMomentVerified:false,
  unobstructedRelevantView:false,
  independentViewAvailable:false,
  specializedModelValidated:false,
  modelMatchesIncidentType:false,
  modelCalibrationPassed:false,
  humanReviewAvailable:false,
 }):null;
 const readinessView=describeDecisionReadiness(readiness);
 const integrityStatus=integrity===true?'passed':integrity===false?'failed':audit==='running'&&pipelinePhase==='verifying'?'running':'pending';
 const integrityPresentation=integrityStatus==='passed'
  ?{label:'تم التحقق من سلامة الأدلة',detail:'تمت مطابقة بصمة SHA-256 للفيديو الأصلي وجميع الإطارات المحفوظة مع السجل المحلي.',tone:C.mint}
  :integrityStatus==='failed'
   ?{label:'فشل التحقق — الأدلة غير موثوقة',detail:'لم تتطابق بصمة الفيديو أو أحد الإطارات مع السجل المحلي. أُوقف التحليل ولا يجوز استخدام هذه الحزمة للاستنتاج.',tone:C.red}
   :integrityStatus==='running'
    ?{label:'جارٍ التحقق من البصمات…',detail:'يُعاد حساب SHA-256 للفيديو الأصلي والإطارات قبل تشغيل أي رصد.',tone:C.cyan}
    :{label:'لم يبدأ التحقق بعد',detail:'وجود بصمة محفوظة لا يعني أنها تحققت. شغّل الفحص المحلي أولًا؛ لا تُعرض سلامة الأدلة على أنها مؤكدة قبل اكتماله.',tone:C.amber};
 const chooseEvidence=(id:string)=>{if(visionBusy)return;setSelected(id);setAudit('idle');setIntegrity(null);setActiveTimelineFrame(null);frameOffsetsRef.current={};setVisionResults([]);setVisionProgress(0);setVisionTotalFrames(0);setChunkedSummary(null);setChunkedPage(null);setSavedAnalysisId(null);setTemporalTrackCount(0);setTemporalTracking(null);setPerformanceSummary(null);setCandidateScan(null);setTemporalBallPlayerCues(null);setTemporalCoverage(null);setDenseScan(null);setFailedPhase(null);setError('');};
 const runAutomaticLocalPipeline=async()=>{
  if(!current||visionBusy||audit==='running')return;
  const pipelineStartedAt=Date.now();
  let activePhase:PipelinePhase='verifying';
  cancelRequestedRef.current=false;
  pauseRequestedRef.current=false;
  setAudit('running');setIntegrity(null);setVisionBusy(true);setPipelinePhase('verifying');setFailedPhase(null);setActiveTimelineFrame(null);frameOffsetsRef.current={};setVisionResults([]);setVisionProgress(0);setSavedAnalysisId(null);setTemporalTrackCount(0);setPerformanceSummary(null);setCandidateScan(null);setTemporalBallPlayerCues(null);setDenseScan(null);setError('');
  try{
   // Integrity is a hard precondition: never run inference on altered or incomplete evidence.
   const valid=await verifyLocalEvidence(current.id);
   if(cancelRequestedRef.current)throw new Error('ANALYSIS_CANCELLED_BY_USER');if(pauseRequestedRef.current)throw new Error('ANALYSIS_PAUSED_BY_USER');
   setIntegrity(valid);setAudit(valid?'passed':'failed');
   if(!valid)throw new Error('EVIDENCE_INTEGRITY_FAILED: بصمة الفيديو أو أحد الإطارات لا تطابق السجل المحلي.');
   const verifiedSource=await getLocalEvidenceSource(current.id);
   const expectedDurationSeconds=verifiedSource.durationMs!==null&&verifiedSource.durationMs>0?verifiedSource.durationMs/1000:null;
   const status=await getLocalVisionStatus();setModelStatus(status);
   if(cancelRequestedRef.current)throw new Error('ANALYSIS_CANCELLED_BY_USER');if(pauseRequestedRef.current)throw new Error('ANALYSIS_PAUSED_BY_USER');
   if(!status.modelAvailable)throw new Error('LOCAL_MODEL_UNAVAILABLE: نموذج الرصد المحلي غير متاح في هذه النسخة.');
   activePhase='decoding';setPipelinePhase('decoding');
   // Decode in bounded resumable batches. Each native invocation releases its
   // codec/surface resources; checkpoints let the next batch continue by actual PTS.
   const decodedCheckpointMap=new Map<number,Awaited<ReturnType<typeof decodeNextLocalEvidenceBatch>>['frames'][number]>();
   let decodedEndOfStream=false;
   let decodedRotationDegrees=0;
   let decodeBatchCount=0;
   while(!decodedEndOfStream && decodedCheckpointMap.size<500 && decodeBatchCount<5){
    if(cancelRequestedRef.current)throw new Error('ANALYSIS_CANCELLED_BY_USER');if(pauseRequestedRef.current)throw new Error('ANALYSIS_PAUSED_BY_USER');
    const batch=await decodeNextLocalEvidenceBatch(current.id,{maxFrames:100});
    if(cancelRequestedRef.current)throw new Error('ANALYSIS_CANCELLED_BY_USER');if(pauseRequestedRef.current)throw new Error('ANALYSIS_PAUSED_BY_USER');
    decodeBatchCount+=1;
    decodedRotationDegrees=batch.rotationDegrees;
    // decodeNextLocalEvidenceBatch returns the cumulative verified checkpoint set.
    // Merge by sequence so previous batches are not duplicated in RAM or progress.
    const uniqueFrameCount=mergeDecodedFrameCheckpoints(decodedCheckpointMap,batch.frames);
    decodedEndOfStream=batch.endOfStream;
    setVisionTotalFrames(uniqueFrameCount);
   }
   const decodedFrames=getOrderedDecodedFrameCheckpoints(decodedCheckpointMap);
   if(!decodedEndOfStream)throw new Error('LOCAL_VIDEO_DECODE_INCOMPLETE: لم يكتمل فك الإطارات ضمن الحد الآمن البالغ 500 إطار؛ لم يتم اعتماد نتيجة جزئية.');
   const analysisFrames:SavedEvidenceFrame[]=decodedFrames.map(frame=>({
    index:frame.sequence,
    timestampSeconds:frame.timestampMs/1000,
    timestampBasis:'actual',
    width:frame.width,
    height:frame.height,
    imageFileName:frame.frameFileName,
    sha256:frame.sha256,
    uri:frame.uri,
   }));
   if(analysisFrames.length===0)throw new Error('NO_DECODABLE_VIDEO_FRAMES: لم يتم استخراج إطارات قابلة للتحقق من الفيديو.');
   setVisionTotalFrames(analysisFrames.length);
   activePhase='detecting';setPipelinePhase('detecting');
   const completed:VisionFrameResult[]=[];
   for(let index=0;index<analysisFrames.length;index+=1){
    if(cancelRequestedRef.current)throw new Error('ANALYSIS_CANCELLED_BY_USER');if(pauseRequestedRef.current)throw new Error('ANALYSIS_PAUSED_BY_USER');
    const frame=analysisFrames[index];
    const result=await detectLocalFrame(frame.uri,frame.timestampSeconds,frame.timestampBasis,frame.sha256,decodedRotationDegrees);
    if(cancelRequestedRef.current)throw new Error('ANALYSIS_CANCELLED_BY_USER');if(pauseRequestedRef.current)throw new Error('ANALYSIS_PAUSED_BY_USER');
    completed.push({frame,result});
    if(index===0)setActiveTimelineFrame(frame.imageFileName);
    // Throttle React/UI updates to every five frames; keep the complete result set in memory for persistence.
    if(index===0||(index+1)%5===0||index===analysisFrames.length-1){
     setVisionResults([...completed]);
     setVisionProgress(index+1);
    }
   }
   if(cancelRequestedRef.current)throw new Error('ANALYSIS_CANCELLED_BY_USER');if(pauseRequestedRef.current)throw new Error('ANALYSIS_PAUSED_BY_USER');
   activePhase='tracking';setPipelinePhase('tracking');
   const temporalTracking=buildTemporalTracklets(completed.map(({frame,result})=>({index:frame.index,timestampSeconds:frame.timestampSeconds,timestampBasis:frame.timestampBasis,detections:result.detections})));
   setTemporalTrackCount(temporalTracking.tracks.length);setTemporalTracking(temporalTracking);
   const temporalCues=findTemporalBallPlayerCues(temporalTracking);
   setTemporalBallPlayerCues(temporalCues);
   const sampledObservations=completed.map(({frame,result})=>({index:frame.index,timestampSeconds:frame.timestampSeconds,timestampBasis:frame.timestampBasis,detections:result.detections}));
   const coverage=auditTemporalCoverage(sampledObservations,{expectedDurationSeconds});
   setTemporalCoverage(coverage);
   const sparseCandidates=scanCandidateWindows(sampledObservations);
   setCandidateScan(sparseCandidates);
   let denseResult:DenseCandidateScanResult|null=null;
   if(sparseCandidates.candidates.length>0){
    if(cancelRequestedRef.current)throw new Error('ANALYSIS_CANCELLED_BY_USER');
    denseResult=await scanDenseLocalCandidateWindows(current.id,sparseCandidates.candidates.map(candidate=>({candidateId:candidate.candidateId,timestampSeconds:candidate.timestampSeconds,timestampBasis:candidate.timestampBasis})));
    if(cancelRequestedRef.current)throw new Error('ANALYSIS_CANCELLED_BY_USER');
    setDenseScan(denseResult);
   }
   const performance=summarizeFramePerformance(completed.map(item=>item.result.inferenceMs),Date.now()-pipelineStartedAt);
   setPerformanceSummary(performance);
   if(cancelRequestedRef.current)throw new Error('ANALYSIS_CANCELLED_BY_USER');if(pauseRequestedRef.current)throw new Error('ANALYSIS_PAUSED_BY_USER');
   activePhase='saving';setPipelinePhase('saving');
   // Persist a conservative incident-specific readiness snapshot with the local record.
   // Current generic COCO detections cannot verify the incident moment, view obstruction,
   // specialist model, or calibrated referee criteria; therefore this must abstain.
   const incidentReviewResult=evaluateDecisionReadiness({
    incidentType,
    sourceIntegrityVerified:true,
    usableFrameCount:completed.length,
    sourceTimestampsVerified:completed.length>0&&completed.every(item=>item.frame.timestampBasis==='actual'),
    relevantMomentVerified:false,
    unobstructedRelevantView:false,
    independentViewAvailable:false,
    specializedModelValidated:false,
    modelMatchesIncidentType:false,
    modelCalibrationPassed:false,
    humanReviewAvailable:false,
   });
   const candidateAuditReasons=['TEMPORAL_COVERAGE_STATUS:'+coverage.status,'TEMPORAL_COVERAGE_MAX_GAP_SECONDS:'+(coverage.maxObservedGapSeconds??'UNKNOWN'),'TEMPORAL_COVERAGE_GAPS_OVER_LIMIT:'+coverage.gapsOverLimit,'TEMPORAL_BOUNDARY_COVERAGE:'+coverage.boundaryCoverage,'TEMPORAL_START_GAP_SECONDS:'+(coverage.startBoundaryGapSeconds??'UNKNOWN'),'TEMPORAL_END_GAP_SECONDS:'+(coverage.endBoundaryGapSeconds??'UNKNOWN'),'SOURCE_DURATION_SECONDS:'+(coverage.expectedDurationSeconds??'UNKNOWN'),'GENERIC_CANDIDATE_SCAN_STATUS:'+sparseCandidates.status,'GENERIC_CANDIDATE_COUNT:'+sparseCandidates.candidates.length,'TEMPORAL_BALL_PLAYER_CUE_STATUS:'+temporalCues.status,'TEMPORAL_BALL_PLAYER_CUE_COUNT:'+temporalCues.cues.length,...temporalCues.cues.slice(0,50).map(cue=>'BALL_APPROACH_CUE:'+cue.closestApproachSeconds.toFixed(3)+'s;MIN_IMAGE_DISTANCE:'+cue.minimumImagePlaneDistance),...sparseCandidates.candidates.slice(0,100).map(candidate=>'CANDIDATE:'+candidate.candidateType+'@'+candidate.timestampSeconds.toFixed(3)+'s'),...(denseResult?['DENSE_RESCAN_STATUS:'+denseResult.status,'DENSE_RESCAN_WINDOWS:'+denseResult.windows.length,'DENSE_RESCAN_FRAMES:'+denseResult.totalDecodedFrames]:['DENSE_RESCAN_NOT_RUN_NO_CANDIDATES'])];
   const incidentReview={
    incidentType,
    readinessStatus:incidentReviewResult.status,
    reasons:[...incidentReviewResult.reasons,...candidateAuditReasons],
    missingEvidence:[...incidentReviewResult.missingEvidence],
    decision:'NO_AUTOMATED_REFEREE_VERDICT' as const,
    verdictPermitted:false as const,
    humanReviewRequired:false as const,
    evaluatedAt:new Date().toISOString(),
   };
   // Match date and competition transition data are not yet captured by local evidence intake.
   // Fail closed: persist the explicit missing-data state instead of guessing an IFAB edition.
   const ruleset=resolveIfabRuleset({});
   const rulesetReview={
    status:ruleset.status,
    edition:ruleset.edition,
    effectiveFrom:ruleset.effectiveFrom,
    sourceStatus:ruleset.sourceStatus,
    reason:ruleset.reason,
    missing:[...ruleset.missing],
    legalAssessmentPermitted:false as const,
    ...(ruleset.selectedBy ? {selectedBy:ruleset.selectedBy} : {}),
    ...(ruleset.transitionReview ? {transitionReview:{...ruleset.transitionReview}} : {}),
   };
   const saved=await saveLocalAnalysis({
    evidenceId:current.id,
    incidentReview,
    rulesetReview,
    temporalTracking,
    performance,
    sourceVideoSha256:current.sha256,
    frames:completed.map(({frame,result})=>({imageFileName:frame.imageFileName,timestampSeconds:frame.timestampSeconds,timestampBasis:frame.timestampBasis,sha256:frame.sha256,result})),
   });
   setSavedAnalysisId(saved.id);setSavedAnalysis(saved);setFailedPhase(null);
  }catch(e){
   const message=e instanceof Error?e.message:'تعذر إكمال مسار التحليل المحلي.';
   if(message==='ANALYSIS_PAUSED_BY_USER'){
    try{await pauseLocalVideoAnalysis(current.id);}catch(pauseError){setError('تعذر حفظ نقطة الاستكمال: '+(pauseError instanceof Error?pauseError.message:'UNKNOWN_PAUSE_ERROR'));}
   }else if(message==='ANALYSIS_CANCELLED_BY_USER'){
    try{await cancelLocalVideoAnalysis(current.id);}catch(cleanupError){setError('تم الإيقاف، لكن تعذر تأكيد تنظيف ملفات الإطارات المؤقتة: '+(cleanupError instanceof Error?cleanupError.message:'UNKNOWN_CLEANUP_ERROR'));}
   }
   setFailedPhase(activePhase);
   setError(message==='ANALYSIS_PAUSED_BY_USER'?'تم إيقاف التنفيذ مؤقتًا؛ نقاط فك الفيديو وإطاراتها محفوظة محليًا. سيُستكمل بعد إعادة فتح التطبيق، وقد يُعاد تشغيل رصد الإطارات.':message==='ANALYSIS_CANCELLED_BY_USER'?'تم إلغاء التحليل وتنظيف إطاراته المؤقتة.':message);
  }finally{cancelRequestedRef.current=false;pauseRequestedRef.current=false;setVisionBusy(false);setPipelinePhase('idle');}
 };

 const runBoundedChunkedPipeline=async()=>{
  if(!current||visionBusy)return;
  cancelRequestedRef.current=false;pauseRequestedRef.current=false;
  setAudit('running');setIntegrity(null);setVisionBusy(true);setPipelinePhase('verifying');setFailedPhase(null);
  setError('');setVisionResults([]);setVisionProgress(0);setVisionTotalFrames(0);setChunkedSummary(null);setChunkedPage(null);
  try{
   const valid=await verifyLocalEvidence(current.id);
   setIntegrity(valid);setAudit(valid?'passed':'failed');
   if(!valid)throw new Error('EVIDENCE_INTEGRITY_FAILED: بصمة الفيديو أو أحد الإطارات لا تطابق السجل المحلي.');
   const status=await getLocalVisionStatus();setModelStatus(status);
   if(!status.modelAvailable)throw new Error('LOCAL_MODEL_UNAVAILABLE: نموذج الرصد المحلي غير متاح.');
   setPipelinePhase('decoding');
   const summary=await runChunkedLocalVideoAnalysis(current.id,{
    shouldStop:()=>cancelRequestedRef.current?'cancel':pauseRequestedRef.current?'pause':null,
    onProgress:progress=>{setVisionProgress(progress.completedFrames);setPipelinePhase('detecting');},
   });
   setChunkedSummary(summary);setVisionProgress(summary.completedFrames);setVisionTotalFrames(summary.completedFrames);
   if(summary.status==='CANCELLED'){
    setVisionResults([]);setChunkedPage(null);setError('تم إلغاء التحليل وتنظيف بيانات المهمة المحلية.');
   }else if(summary.status==='PAUSED'){
    setError('تم الإيقاف المؤقت بعد حفظ آخر دفعة مكتملة. اضغط استكمال التحليل لمتابعة المهمة المحلية نفسها.');
   }else{
    setPipelinePhase('saving');
    if(summary.completedFrames===0)throw new Error('NO_DECODABLE_VIDEO_FRAMES');
    const first=await loadLocalAnalysisPresentationPage({jobId:summary.jobId,pageIndex:0});
    setVisionResults(first.frames);setChunkedPage({pageIndex:first.pageIndex,pageCount:first.pageCount,totalResults:first.totalResults});
    setActiveTimelineFrame(first.frames[0]?.frame.imageFileName??null);
    setError('');
    setFailedPhase(null);
   }
  }catch(e){
   setFailedPhase('detecting');setError(e instanceof Error?e.message:'تعذر إكمال التحليل المحلي المقسّم.');
  }finally{
   cancelRequestedRef.current=false;pauseRequestedRef.current=false;setVisionBusy(false);setPipelinePhase('idle');
  }
 };
 const loadChunkedPage=async(pageIndex:number)=>{
  if(!chunkedSummary||chunkedSummary.status!=='COMPLETED'||chunkedPageBusy)return;
  setChunkedPageBusy(true);
  try{
   const page=await loadLocalAnalysisPresentationPage({jobId:chunkedSummary.jobId,pageIndex});
   setVisionResults(page.frames);setChunkedPage({pageIndex:page.pageIndex,pageCount:page.pageCount,totalResults:page.totalResults});
   setActiveTimelineFrame(page.frames[0]?.frame.imageFileName??null);
  }catch(e){setError(e instanceof Error?e.message:'تعذر تحميل صفحة النتائج والتحقق منها.');}
  finally{setChunkedPageBusy(false);}
 };
 void runAutomaticLocalPipeline; // Retained temporarily as a migration reference; production UI now uses the bounded runner.
 runPipelineRef.current=runBoundedChunkedPipeline;
 useEffect(()=>{
  if(!current||!modelStatus?.modelAvailable||loading)return;
  const evidenceId=current.id;
  let active=true;
  void listLocalAnalyses().then(records=>{
   if(!active||autoRunAttemptedRef.current.has(evidenceId))return;
   autoRunAttemptedRef.current.add(evidenceId);
   // New evidence is scanned automatically once. Existing saved analyses are not duplicated.
   if(!records.some(record=>record.evidenceId===evidenceId))void runPipelineRef.current();
  }).catch(()=>{
   // Keep the manual run action available if local history cannot be read.
  });
  return()=>{active=false;};
 },[current?.id,modelStatus?.modelAvailable,loading]);
 const refresh=async()=>{setRefreshing(true);await load();const status=await getLocalVisionStatus();setModelStatus(status);setRefreshing(false);};
 const panel={backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:19,padding:16,gap:11} as const;
 const state=audit==='passed'?'passed':audit==='failed'?'failed':'pending';
 const persistedInferenceComplete=savedAnalysis?.status==='OBJECT_DETECTION_COMPLETED'
  &&savedAnalysis.frameCount>0
  &&savedAnalysis.frames.length===savedAnalysis.frameCount
  &&savedAnalysis.frames.every(frame=>frame.timestampBasis==='actual'&&/^[a-fA-F0-9]{64}$/.test(frame.sha256));
 const liveInferenceComplete=Boolean(chunkedSummary?.status==='COMPLETED')||visionTotalFrames>0&&visionResults.length===visionTotalFrames&&!visionBusy;
 const stage04=liveInferenceComplete||persistedInferenceComplete?'passed':modelStatus?.modelAvailable?'pending':'blocked';
 const detectedCount=visionResults.length>0
  ?visionResults.reduce((sum,item)=>sum+item.result.detections.length,0)
  :(persistedInferenceComplete?(savedAnalysis?.detectionCount??0):0);
 const timelineFrames=visionResults.length>0
  ?visionResults.map(({frame,result})=>({imageFileName:frame.imageFileName,timestampSeconds:frame.timestampSeconds,timestampBasis:frame.timestampBasis,detections:result.detections}))
  :savedAnalysis?.frames??[];
 const timelineEntries=buildEvidenceTimelineEntries(timelineFrames);
 const trackletObservationIndex=buildTrackletObservationIndex(temporalTracking);
 const trackletPathTrails=buildTrackletPathTrails(temporalTracking);
 type TrackletPathSegment={trackId:string;label:string;from:{x:number;y:number};to:{x:number;y:number};fromTimestampSeconds:number;toTimestampSeconds:number;gapSeconds:number};
 const trackletPathSegments=trackletPathTrails.segmentsByFrame as Record<string,TrackletPathSegment[]>;
 const fragmentationDiagnostics=temporalTracking?.associationDiagnostics.filter(item=>item.type==='POSSIBLE_TRACKLET_FRAGMENTATION')??[];
 return <ScrollView ref={scrollRef} style={{flex:1,backgroundColor:C.bg}} contentContainerStyle={{padding:19,paddingTop:56,paddingBottom:42,gap:16}} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.mint}/>}>
  <View style={{gap:5}}><Text style={{color:C.mint,fontSize:10,fontWeight:'900',letterSpacing:2}}>NOVA REF / LOCAL ANALYSIS ROOM</Text><Text style={{color:C.white,fontSize:27,fontWeight:'900'}}>غرفة التحليل المحلية</Text><Text style={{color:C.muted,fontSize:12,lineHeight:20}}>مشاهدة الأدلة والرصد البصري على الهاتف. لا يغادر الفيديو أو الإطارات هذا الجهاز.</Text></View>
  <View style={{backgroundColor:'#102923',borderColor:'#32645D',borderWidth:1,borderRadius:16,padding:14,gap:5}}><Text style={{color:C.mint,fontWeight:'900'}}>LOCAL-ONLY EVIDENCE BOUNDARY</Text><Text style={{color:C.white,fontSize:11,lineHeight:19}}>يعمل الرصد داخل Android على الإطارات المحفوظة محليًا. لا توجد اتصالات Supabase أو Gemini أو خدمات شبكية في مسار الفيديو. الرصد العام ليس حكمًا تحكيميًا.</Text></View>
  <View style={panel}><Text style={{color:C.white,fontSize:16,fontWeight:'900'}}>اختيار ملف الأدلة / Select evidence</Text>
   {loading?<ActivityIndicator color={C.mint}/>:items.length===0?<View style={{gap:9}}><Text style={{color:C.muted,fontSize:12}}>لا توجد أدلة محلية محفوظة على هذا الجهاز بعد.</Text><Link href="/(tabs)/case" style={{color:C.mint,fontWeight:'900'}}>فتح استوديو الفيديو ←</Link></View>:items.map(item=><TouchableOpacity key={item.id} disabled={visionBusy} onPress={()=>chooseEvidence(item.id)} style={{borderWidth:1,borderColor:selected===item.id?C.mint:C.line,backgroundColor:selected===item.id?'#122A2A':'#0B1422',borderRadius:12,padding:12,gap:5}}><Text style={{color:C.white,fontWeight:'800',fontSize:12}} numberOfLines={1}>{item.originalFileName||item.id}</Text><Text style={{color:C.muted,fontSize:10}}>{new Date(item.createdAt).toLocaleString()} · {item.frameCount} إطارات · {Math.round(item.sizeBytes/1024/1024*10)/10} MB</Text></TouchableOpacity>)}
  </View>
  {current?<><View style={[panel,{borderColor:'#31516C'}]}>
   <Text style={{color:C.cyan,fontSize:10,fontWeight:'900',letterSpacing:1}}>AUTOMATIC ANALYSIS / NO MANUAL CLASSIFICATION</Text>
   <Text style={{color:C.white,fontSize:18,fontWeight:'900'}}>تحليل تلقائي دون إدخال نوع الواقعة</Text>
   <Text style={{color:C.muted,fontSize:11,lineHeight:19}}>لا يُطلب منك تحديد الواقعة أو الدقيقة أو اللاعبين أو رسم خطوط. يحاول النظام تصنيف الوقائع تلقائيًا عندما يتوفر نموذج متخصص اجتاز التحقق. النموذج الحالي يرصد الأشخاص والكرة فقط، ولذلك لا يدّعي تصنيفًا تحكيميًا.</Text>
   <View style={{backgroundColor:'#0B1422',borderRadius:13,padding:13,gap:7}}>
    <Text style={{color:C.cyan,fontSize:10,fontWeight:'900'}}>AUTOMATIC RESULT STATUS</Text>
    <Text style={{color:C.amber,fontSize:15,fontWeight:'900'}}>لم يصدر قرار تحكيمي</Text>
    <Text style={{color:C.white,fontSize:11,lineHeight:18}}>سيظهر التقرير الفني تلقائيًا بعد اكتمال الرصد، مع فصل المشاهدات الفعلية عن الاستنتاجات غير المتاحة.</Text>
    <Text style={{color:C.amber,fontSize:10,fontWeight:'900'}}>REFEREE_MODEL_NOT_VALIDATED · NO_DECISION_ISSUED</Text>
   </View>
  </View><View style={panel}><View style={{gap:4}}><Text style={{color:C.cyan,fontSize:10,fontWeight:'900',letterSpacing:1}}>EVIDENCE PREFLIGHT / 01</Text><Text style={{color:C.white,fontSize:17,fontWeight:'900'}}>بوابة التحقق من الأدلة</Text></View>
   <Stage number="01" title="ملف المصدر والبيانات الوصفية" subtitle="تم العثور على سجل القضية محليًا؛ التحقق من سلامته يظهر في المرحلة التالية." state={current?'passed':'pending'}/>
   <Stage number="02" title="سلامة الفيديو والإطارات SHA-256" subtitle="يُعاد حساب بصمة الفيديو وكل إطار محفوظ ومقارنتها بالسجل." state={audit==='running'?'pending':audit==='idle'?'pending':state}/>
   <Stage number="03" title="توفر نموذج الرصد العام على الجهاز" subtitle={modelStatus?.modelAvailable?(visionResults.length>0?'تم تهيئة MediaPipe بنجاح وتشغيل النموذج على عينة هذه القضية؛ هذا لا يثبت دقة الرصد.':'تم تحميل ملف النموذج وتهيئة محرك MediaPipe فعليًا على الجهاز.'):(modelStatus?.modelError?('فشل تهيئة المحرك: '+modelStatus.modelError):'ملف النموذج غير موجود أو وحدة Android الأصلية غير متاحة.')} state={modelStatus?.modelAvailable?'passed':'blocked'}/>
   <Stage number="04" title="استدلال فعلي على الإطارات المحفوظة" subtitle={visionResults.length?('تم فحص '+visionResults.length+' إطارًا ورصد '+detectedCount+' عنصرًا عامًا.'):(persistedInferenceComplete?'تم استعادة سجل استدلال محلي مكتمل: '+(savedAnalysis?.frameCount??0)+' إطارًا و'+detectedCount+' رصد عام.':'لم يتم تشغيل الاستدلال بعد؛ لن نعرض نتائج افتراضية.')} state={stage04}/>
   <Stage number="05" title="تصنيف الواقعة والتحليل القانوني" subtitle="متوقف: لا يوجد بعد نموذج متخصص مُتحقق منه لقرارات التحكيم." state="blocked"/>
   {audit==='passed'?<Text style={{color:C.mint,fontSize:12,fontWeight:'800'}}>نجح فحص سلامة النسخة المحلية قبل الرصد.</Text>:null}
   {audit==='failed'?<Text style={{color:C.red,fontSize:12,fontWeight:'800'}}>فشل شرط سلامة الأدلة أو أحد متطلبات التحليل. لا يصدر قرار تحكيمي.</Text>:null}
   {!!error?<View style={{backgroundColor:'#261D16',borderColor:'#70522E',borderWidth:1,borderRadius:12,padding:12,gap:9}}>
    <Text style={{color:C.amber,fontSize:11,fontWeight:'900'}}>تعذر إكمال المحاولة / ANALYSIS ATTEMPT NEEDS RETRY</Text>
    <Text accessibilityLiveRegion="polite" style={{color:C.white,fontSize:11,lineHeight:18}}>{error}</Text>
    {failedPhase?<Text style={{color:C.muted,fontSize:9}}>توقفت المحاولة عند: {failedPhase==='verifying'?'التحقق من سلامة الأدلة':failedPhase==='decoding'?'فك إطارات الفيديو محليًا':failedPhase==='detecting'?'الرصد المحلي للإطارات':failedPhase==='tracking'?'تنظيم الرصد الزمني':'حفظ سجل التحليل'}.</Text>:null}
    <TouchableOpacity accessibilityRole="button" disabled={!modelStatus?.modelAvailable||visionBusy} onPress={()=>void runPipelineRef.current()} style={{backgroundColor:'#6A4A25',borderRadius:10,padding:12,alignItems:'center',opacity:!modelStatus?.modelAvailable||visionBusy?0.5:1}}>
     <Text style={{color:C.white,fontWeight:'900'}}>إعادة المحاولة من البداية / RETRY SAFELY</Text>
    </TouchableOpacity>
    <Text style={{color:C.muted,fontSize:9}}>تبدأ المحاولة من فحص SHA-256 مجددًا ولا تستكمل إطارًا جزئيًا باعتباره نتيجة مكتملة.</Text>
   </View>:null}
   <Text style={{color:C.muted,fontSize:10,lineHeight:17}}>بصمة المصدر المسجلة: {current.sha256}</Text>
  </View>
  <View style={[panel,{borderColor:modelStatus?.modelAvailable?'#32645D':'#57452A'}]}>
   <Text style={{color:C.cyan,fontSize:10,fontWeight:'900',letterSpacing:1}}>ON-DEVICE VISION / 02</Text>
   <Text style={{color:C.white,fontSize:18,fontWeight:'900'}}>رصد اللاعبين والكرة</Text>
   <Text style={{color:C.muted,fontSize:11,lineHeight:19}}>النموذج الحالي EfficientDet-Lite0 (COCO) يرصد عناصر عامة مثل person وsports ball. لا يتعرف على المخالفات ولا يقرر التسلل أو صحة الهدف.</Text>
   <Text style={{color:modelStatus?.modelAvailable?C.mint:C.amber,fontSize:11,fontWeight:'900'}}>{modelStatus?.modelAvailable?'MODEL READY · ANDROID LOCAL':'MODEL NOT READY · '+(modelStatus?.status??'CHECKING')}</Text>{modelStatus?.modelError?<Text selectable style={{color:C.amber,fontSize:10,lineHeight:16}}>تفاصيل الخطأ الأصلي: {modelStatus.modelError}</Text>:null}
   <TouchableOpacity disabled={!modelStatus?.modelAvailable||visionBusy||audit==='running'} onPress={()=>void runBoundedChunkedPipeline()} style={{backgroundColor:modelStatus?.modelAvailable?'#1D4C50':'#263348',borderRadius:12,padding:14,alignItems:'center',opacity:visionBusy||audit==='running'||!modelStatus?.modelAvailable?0.55:1}}>
    <Text style={{color:C.white,fontWeight:'900'}}>{visionBusy?('جارٍ الفحص والرصد '+visionProgress+'/'+(visionTotalFrames||'—')+'…'):'ابدأ التحليل المحلي التلقائي / RUN LOCAL ANALYSIS'}</Text>
   </TouchableOpacity>
   <Text style={{color:C.muted,fontSize:10,lineHeight:17}}>بضغطة واحدة: التحقق من سلامة المصدر، ثم فك الفيديو والاستدلال المحلي على دفعات متتابعة لا تتجاوز 32 إطارًا. تُحفظ النتائج محليًا وتُعرض صفحة واحدة في كل مرة. هذا رصد عام وليس تحليلًا تحكيميًا متخصصًا، ولا يضمن فحص كل إطار.</Text>
   {visionBusy?<View style={{height:5,backgroundColor:'#263348',borderRadius:5,overflow:'hidden'}}><View style={{height:5,width:(visionProgress/Math.max(visionTotalFrames,1)*100)+'%',backgroundColor:C.mint}}/></View>:null}
    {visionBusy?<Text accessibilityLiveRegion="polite" style={{color:C.cyan,fontSize:10,fontWeight:'900'}}>{pipelinePhase==='verifying'?'المرحلة 1/5 · التحقق من سلامة الأدلة':pipelinePhase==='decoding'?'المرحلة 2/5 · فك إطارات الفيديو محليًا':pipelinePhase==='detecting'?'المرحلة 3/5 · رصد الإطارات محليًا':pipelinePhase==='tracking'?'المرحلة 4/5 · تنظيم الرصد الزمني':pipelinePhase==='saving'?'المرحلة 5/5 · حفظ سجل التحليل محليًا':'جارٍ تجهيز التحليل'}</Text>:null}
   {visionBusy&&pipelinePhase!=='saving'?<>
    <TouchableOpacity accessibilityRole="button" onPress={()=>{pauseRequestedRef.current=true;setError('جارٍ إيقاف التحليل بعد اكتمال الدفعة الحالية…');}} style={{borderWidth:1,borderColor:C.amber,borderRadius:11,padding:11,alignItems:'center'}}><Text style={{color:C.amber,fontWeight:'900'}}>إيقاف مؤقت مع حفظ الاستكمال / PAUSE & RESUME</Text></TouchableOpacity>
    <TouchableOpacity accessibilityRole="button" onPress={()=>{cancelRequestedRef.current=true;setError('جارٍ إلغاء التحليل وتنظيف ملفاته المؤقتة…');}} style={{borderWidth:1,borderColor:C.red,borderRadius:11,padding:11,alignItems:'center'}}><Text style={{color:C.red,fontWeight:'900'}}>إلغاء وتنظيف / CANCEL & CLEAN</Text></TouchableOpacity>
   </>:null}
   {chunkedSummary?<View style={{backgroundColor:'#0B1422',borderRadius:12,padding:12,gap:6}}><Text style={{color:C.cyan,fontWeight:'900'}}>BOUNDED LOCAL ANALYSIS</Text><Text style={{color:C.white,fontSize:11}}>الحالة: {chunkedSummary.status} · دفعات: {chunkedSummary.batchCount} · إطارات: {chunkedSummary.completedFrames}</Text><Text style={{color:C.amber,fontSize:10}}>النطاق: رصد COCO عام فقط · لا نموذج تحكيمي · لا قرار آلي.</Text>{chunkedSummary.status==='PAUSED'?<TouchableOpacity disabled={visionBusy} onPress={()=>void runBoundedChunkedPipeline()} style={{backgroundColor:'#31516C',padding:10,borderRadius:9,alignItems:'center'}}><Text style={{color:C.white,fontWeight:'900'}}>استكمال المهمة المحفوظة / RESUME</Text></TouchableOpacity>:null}</View>:null}
   {chunkedPage?<View style={{backgroundColor:'#0B1422',borderRadius:12,padding:12,gap:8}}><Text style={{color:C.cyan,fontWeight:'900'}}>RESULT PAGES · صفحة نتائج موثقة</Text><Text style={{color:C.white,fontSize:11}}>الصفحة {chunkedPage.pageIndex+1} من {chunkedPage.pageCount} · إجمالي النتائج {chunkedPage.totalResults} · الحد الأقصى 32 إطارًا بالصفحة</Text><View style={{flexDirection:'row',gap:8}}><TouchableOpacity disabled={chunkedPage.pageIndex===0||chunkedPageBusy} onPress={()=>void loadChunkedPage(chunkedPage.pageIndex-1)} style={{flex:1,padding:10,borderRadius:9,backgroundColor:'#263348',opacity:chunkedPage.pageIndex===0||chunkedPageBusy?0.4:1}}><Text style={{color:C.white,textAlign:'center',fontWeight:'900'}}>السابق</Text></TouchableOpacity><TouchableOpacity disabled={chunkedPage.pageIndex+1>=chunkedPage.pageCount||chunkedPageBusy} onPress={()=>void loadChunkedPage(chunkedPage.pageIndex+1)} style={{flex:1,padding:10,borderRadius:9,backgroundColor:'#263348',opacity:chunkedPage.pageIndex+1>=chunkedPage.pageCount||chunkedPageBusy?0.4:1}}><Text style={{color:C.white,textAlign:'center',fontWeight:'900'}}>التالي</Text></TouchableOpacity></View>{chunkedPageBusy?<ActivityIndicator color={C.mint}/>:null}</View>:null}
   {visionResults.length>0?<Text style={{color:C.mint,fontSize:11,fontWeight:'800'}}>الصفحة الحالية: {visionResults.length} إطارًا من إجمالي {visionTotalFrames} · {detectedCount} رصد عام في الصفحة. النتائج محفوظة محليًا في دفعات؛ لا تُحمّل جميع الإطارات إلى الذاكرة. لا يوجد حكم تحكيمي.</Text>:null}
   {temporalCoverage?<View style={[panel,{borderColor:temporalCoverage.status==='SAMPLED_TEMPORAL_COVERAGE_ONLY'?'#32645D':'#70522E'}]}><Text style={{color:C.cyan,fontWeight:'900'}}>TEMPORAL COVERAGE AUDIT · LOCAL ONLY</Text><Text style={{color:C.white,fontSize:12,fontWeight:'900'}}>{temporalCoverage.status==='SAMPLED_TEMPORAL_COVERAGE_ONLY'?'فجوات العينة ضمن الحد المحدد':'تغطية العينة الزمنية غير مكتملة أو غير قابلة للتحقق'}</Text><Text style={{color:C.white,fontSize:10}}>إطارات ذات توقيت فعلي: {temporalCoverage.actualTimestampCount}/{temporalCoverage.frameCount} · أكبر فجوة: {temporalCoverage.maxObservedGapSeconds===null?'غير متاح':temporalCoverage.maxObservedGapSeconds.toFixed(2)+' ثانية'} · فجوات أكبر من الحد: {temporalCoverage.gapsOverLimit}</Text><Text style={{color:C.white,fontSize:10}}>حدود المقطع: البداية {temporalCoverage.startBoundaryGapSeconds===null?'غير متاح':temporalCoverage.startBoundaryGapSeconds.toFixed(2)+' ث'} · النهاية {temporalCoverage.endBoundaryGapSeconds===null?'المدة الأصلية غير متاحة':temporalCoverage.endBoundaryGapSeconds.toFixed(2)+' ث'} · {temporalCoverage.boundaryCoverage==='UNKNOWN'?'مدة الفيديو الأصلية غير موثقة':temporalCoverage.boundaryCoverage==='WITHIN_TOLERANCE'?'ضمن هامش التغطية':'فجوة عند حدود المقطع'}</Text><Text style={{color:C.amber,fontSize:9,lineHeight:15}}>حتى عند اجتياز الفحص، هذا لا يعني فحص كل إطار؛ قد تقع واقعة قصيرة بين العينات. لا يُستنتج غياب مخالفة ولا يصدر قرار تحكيمي.</Text></View>:null}
   {temporalBallPlayerCues?<View style={[panel,{borderColor:'#57452A'}]}><Text style={{color:C.cyan,fontWeight:'900'}}>TEMPORAL PLAYER / BALL CUES · LOCAL ONLY</Text><Text style={{color:C.white,fontSize:13,fontWeight:'900'}}>مؤشرات اقتراب الكرة من مسارات الأشخاص</Text><Text style={{color:C.amber,fontSize:11,fontWeight:'900'}}>عدد المؤشرات: {temporalBallPlayerCues.cues.length} · لا تثبت لمس الكرة أو الاستحواذ أو المخالفة.</Text>{temporalBallPlayerCues.cues.slice(0,10).map(cue=><Text key={cue.cueId} style={{color:C.muted,fontSize:10}}>• اقتراب بصري محتمل · أقرب مسافة {cue.minimumImagePlaneDistance.toFixed(3)} من أبعاد الصورة · {cue.closestApproachSeconds.toFixed(2)} ث · {cue.sharedObservationCount} مشاهدات متزامنة</Text>)}{temporalBallPlayerCues.excludedAmbiguousTrackletCount>0?<Text style={{color:C.amber,fontSize:10}}>استُبعدت مسارات ملتبسة: {temporalBallPlayerCues.excludedAmbiguousTrackletCount}.</Text>:null}<Text style={{color:C.amber,fontSize:9,lineHeight:15}}>المؤشرات مبنية على صناديق رصد عامة ومسارات مؤقتة في مستوى الصورة فقط؛ لا تمثل هوية لاعب أو تلامسًا فعليًا أو دليلًا تحكيميًا. لا يصدر قرار آلي.</Text></View>:null}
   {candidateScan?<View style={[panel,{borderColor:'#57452A'}]}><Text style={{color:C.cyan,fontWeight:'900'}}>AUTOMATIC EVENT TRIAGE · LOCAL ONLY</Text><Text style={{color:C.white,fontSize:15,fontWeight:'900'}}>فحص مرشحات الوقائع وإعادة المسح المكثف</Text><Text style={{color:C.white,fontSize:11}}>حالة الفحص: {candidateScan.status==='CANDIDATE_WINDOWS_FOUND'?'تم العثور على مرشحات قرب بصري':'لم تظهر مرشحات قرب في العينة'}</Text><Text style={{color:C.amber,fontSize:11,fontWeight:'900'}}>عدد المرشحات: {candidateScan.candidates.length} · ليست مخالفات مؤكدة أو لمسات كرة.</Text>{candidateScan.candidates.slice(0,12).map(candidate=><Text key={candidate.candidateId} style={{color:C.muted,fontSize:10}}>• {candidate.candidateType==='PERSON_PROXIMITY_CANDIDATE'?'تقارب بين شخصين':'كرة بالقرب من شخص'} · {candidate.timestampSeconds.toFixed(2)} ثانية · ثقة كشف العناصر {Math.round(candidate.confidence*100)}%</Text>)}{denseScan?<><Text style={{color:C.mint,fontSize:11,fontWeight:'900'}}>إعادة المسح المكثف: {denseScan.status}</Text><Text style={{color:C.white,fontSize:10}}>نوافذ: {denseScan.windows.length} · إطارات مفكوكة: {denseScan.totalDecodedFrames} · زمن الاستدلال: {denseScan.totalInferenceMs.toFixed(1)} ms</Text>{denseScan.unscannedCandidateIds.length>0?<Text style={{color:C.amber,fontSize:10,fontWeight:'900'}}>تنبيه تغطية: {denseScan.unscannedCandidateIds.length} مرشح لم يُفحص بسبب حد النوافذ · الحالة PARTIAL</Text>:null}</>:candidateScan.candidates.length===0?<Text style={{color:C.muted,fontSize:10}}>لم تُشغّل إعادة المسح المكثف لعدم وجود مرشحات في العينة الأولية.</Text>:<Text style={{color:C.amber,fontSize:10}}>إعادة المسح المكثف قيد التنفيذ أو لم تكتمل.</Text>}<Text style={{color:C.amber,fontSize:9,lineHeight:16}}>هذه مؤشرات تقريب هندسي لصناديق الرصد العامة فقط؛ لا تثبت تلامسًا أو مخالفة أو تسللًا. الإطارات المؤقتة تُحذف بعد كل نافذة، ولا يصدر أي قرار تحكيمي.</Text></View>:null}
    {temporalTracking?<View style={{backgroundColor:'#0B1422',borderColor:'#31516C',borderWidth:1,borderRadius:12,padding:12,gap:7}}>
     <Text style={{color:C.cyan,fontWeight:'900',fontSize:11}}>TEMPORAL MOTION EVIDENCE · تحليل حركة بصري محلي</Text>
     <Text style={{color:C.white,fontSize:11}}>مسارات مؤقتة: {temporalTracking.tracks.length} · لا تمثل هويات لاعبين.</Text>
     {temporalTracking.tracks.slice(0,16).map(track=><View key={track.id} style={{borderTopWidth:1,borderTopColor:C.line,paddingTop:7,gap:3}}>
      <Text style={{color:C.white,fontSize:10,fontWeight:'900'}}>{track.id} · {track.label==='sports ball'?'كرة مرصودة':'شخص مرصود'} · {track.observationCount} مشاهدات</Text>
      {track.motion.status==='IMAGE_PLANE_MOTION_ESTIMATE_ONLY'
       ?<Text style={{color:C.mint,fontSize:10}}>تقدير حركة الصورة: X {track.motion.velocityXPerSecond.toFixed(3)} /ث · Y {track.motion.velocityYPerSecond.toFixed(3)} /ث · سرعة بصرية {track.motion.speedNormalizedPerSecond.toFixed(3)} /ث · اتجاه {track.motion.directionDegrees.toFixed(0)}° · عينات PTS فعلية {track.motion.sampleCount}</Text>
       :<Text style={{color:C.amber,fontSize:10}}>لا يكفي عدد التوقيتات الفعلية لحساب الحركة ({track.motion.sampleCount} عينة فعلية؛ يلزم 3 على الأقل).</Text>}
     </View>)}
     {fragmentationDiagnostics.length>0?<View style={{backgroundColor:'#241D13',borderColor:'#70522E',borderWidth:1,borderRadius:10,padding:10,gap:5}}>
      <Text style={{color:C.amber,fontSize:10,fontWeight:'900'}}>POSSIBLE TRACKLET BREAKS · تنبيهات انقطاع المسار</Text>
      <Text style={{color:C.white,fontSize:10}}>تنبيهات محتملة: {fragmentationDiagnostics.length} · لم يتم دمج المسارات تلقائيًا.</Text>
      {fragmentationDiagnostics.slice(0,8).map((item,index)=><Text key={index} style={{color:C.muted,fontSize:9}}>• {item.previousTrackId} ← {item.newTrackId} · {item.reason==='TEMPORAL_GAP_EXCEEDED'?'فجوة زمنية أكبر من حد الربط':'تجاوز حد القرب المكاني'} · {item.timestampSeconds.toFixed(2)} ث · مسافة مركزية {item.centerDistance.toFixed(3)}</Text>)}
      <Text style={{color:C.amber,fontSize:9,lineHeight:14}}>هذه تنبيهات مراجعة لاحتمال انقسام مسار واحد إلى مسارين؛ لا تثبت أن الجسم واحد، وقد تكون أجسامًا مختلفة. غياب التنبيه لا يثبت صحة التتبع.</Text>
     </View>:null}
     <Text style={{color:C.muted,fontSize:9,lineHeight:15}}>تقدير الحركة في مستوى الصورة وبإحداثيات مطبّعة فقط، وليس سرعة حقيقية على أرض الملعب أو مسارًا مستمرًا. لا يُستخدم لإثبات مخالفة أو هوية أو قرار تحكيمي.</Text>
    </View>:null}
    {performanceSummary?<View style={{backgroundColor:'#0B1422',borderRadius:12,padding:12,gap:5}}><Text style={{color:C.cyan,fontWeight:'900',fontSize:11}}>LOCAL PERFORMANCE · قياس هذه العينة</Text><Text style={{color:C.white,fontSize:11}}>متوسط الاستدلال: {performanceSummary.meanInferenceMs.toFixed(1)} ms · P95: {performanceSummary.p95InferenceMs.toFixed(1)} ms</Text><Text style={{color:C.white,fontSize:11}}>إجمالي زمن الاستدلال: {performanceSummary.totalInferenceMs.toFixed(1)} ms · زمن المسار: {performanceSummary.pipelineElapsedMs} ms</Text><Text style={{color:C.white,fontSize:11}}>معدل معالجة العينة: {performanceSummary.sampledInferenceFps?.toFixed(2)??'—'} إطار/ثانية · عدد الإطارات: {performanceSummary.measuredFrames}</Text><Text style={{color:C.muted,fontSize:9}}>قياس تشغيل محلي لهذه العينة والجهاز فقط؛ لا يمثل دقة النموذج أو أداء كل الهواتف.</Text></View>:null}
   {savedAnalysisId?<Link href="/(tabs)/report" style={{color:C.mint,fontWeight:'900'}}>فتح سجل التحليلات والتقارير المحلية ←</Link>:null}
  </View>
  {timelineEntries.length>0?<View style={[panel,{borderColor:'#31516C'}]}>
   <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><View style={{gap:3}}><Text style={{color:C.cyan,fontSize:10,fontWeight:'900',letterSpacing:1}}>EVIDENCE TIMELINE / خط الأدلة الزمني</Text><Text style={{color:C.white,fontSize:16,fontWeight:'900'}}>انتقل مباشرة إلى أي إطار</Text></View><Text style={{color:C.muted,fontSize:10}}>{timelineEntries.length} إطار</Text></View>
   <Text style={{color:C.muted,fontSize:10,lineHeight:17}}>الأوقات المعروضة هي أوقات استخراج الإطارات؛ قد تكون مطلوبة وليست توقيتًا فعليًا من مشغل الفيديو. اضغط على أي نقطة للانتقال إلى دليلها.</Text>
   {visionResults.length===0&&savedAnalysis?<Text style={{color:C.mint,fontSize:9,fontWeight:'900'}}>RESTORED FROM SAVED LOCAL ANALYSIS · {savedAnalysis.id}</Text>:null}
   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8,paddingVertical:4}}>
    {timelineEntries.map(entry=><TouchableOpacity key={entry.key} accessibilityRole="button" accessibilityState={{selected:activeTimelineFrame===entry.key}} onPress={()=>{setActiveTimelineFrame(entry.key);const y=frameOffsetsRef.current[entry.key];if(typeof y==='number')scrollRef.current?.scrollTo({y:Math.max(0,y-18),animated:true});}} style={{minWidth:104,borderWidth:1,borderColor:activeTimelineFrame===entry.key?C.mint:C.line,backgroundColor:activeTimelineFrame===entry.key?'#15302F':'#0B1422',borderRadius:12,padding:10,gap:5}}>
     <Text style={{color:activeTimelineFrame===entry.key?C.mint:C.white,fontSize:11,fontWeight:'900'}}>إطار {entry.index}</Text>
     <Text style={{color:C.cyan,fontSize:12,fontWeight:'900'}}>{entry.timestampSeconds.toFixed(2)} ث</Text>
     <Text style={{color:entry.timestampBasis==='actual'?C.mint:C.amber,fontSize:8}}>{entry.timestampBasis==='actual'?'توقيت فعلي':'توقيت مطلوب'}</Text>
     <Text style={{color:C.muted,fontSize:9}}>{entry.detectionCount} رصد عام</Text>
    </TouchableOpacity>)}
   </ScrollView>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}><Text style={{color:C.mint,fontSize:9}}>● توقيت فعلي</Text><Text style={{color:C.amber,fontSize:9}}>● توقيت مطلوب</Text><Text style={{color:C.muted,fontSize:9}}>الرصد ليس حكمًا تحكيميًا</Text></View>
  </View>:null}
  {savedAnalysis&&visionResults.length===0&&activeTimelineFrame?(
   <View style={[panel,{borderColor:C.mint}]}>
    <Text style={{color:C.mint,fontWeight:'900'}}>إطار محفوظ من سجل سابق · SAVED FRAME OBSERVATION</Text>
    {savedAnalysis.frames.filter(frame=>frame.imageFileName===activeTimelineFrame).map(frame=><View key={frame.imageFileName} style={{gap:6}}>
     <Text style={{color:C.white,fontWeight:'900'}}>الإطار {frame.index} · {frame.timestampSeconds.toFixed(2)} ثانية</Text>
     <Text style={{color:frame.timestampBasis==='actual'?C.mint:C.amber,fontSize:10}}>{frame.timestampBasis==='actual'?'توقيت فعلي':'توقيت مطلوب'}</Text>
     <Text style={{color:C.muted,fontSize:10}}>الاستدلال المسجل: {frame.inferenceMs} ms · عدد الرصود العامة: {frame.detections.length}</Text>
     {frame.detections.length?frame.detections.map((detection,index)=><Text key={index} style={{color:C.white,fontSize:11}}>{detection.label} · {Math.round(detection.score*100)}%</Text>):<Text style={{color:C.muted,fontSize:11}}>لم تُسجل عناصر مرصودة في هذا الإطار.</Text>}
     <Text style={{color:C.amber,fontSize:9}}>بيانات مستعادة من سجل الرصد المحلي؛ ليست إعادة تشغيل للتحليل أو حكمًا تحكيميًا.</Text>
    </View>)}
   </View>
  ):null}
  {visionResults.filter(({frame})=>frame.imageFileName===activeTimelineFrame).map(({frame,result},index)=><View key={frame.imageFileName} onLayout={event=>{frameOffsetsRef.current[frame.imageFileName]=event.nativeEvent.layout.y;}} style={[panel,{borderColor:activeTimelineFrame===frame.imageFileName?C.mint:C.line}]}>
   <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Text style={{color:C.white,fontWeight:'900'}}>الإطار {index+1}</Text><View style={{alignItems:'flex-end',gap:2}}><Text style={{color:C.cyan,fontSize:10,fontWeight:'800'}}>{frame.timestampSeconds.toFixed(2)} ثانية</Text><Text style={{color:frame.timestampBasis==='actual'?C.mint:C.amber,fontSize:8,fontWeight:'800'}}>{frame.timestampBasis==='actual'?'توقيت فعلي من المشغل':'توقيت مطلوب للاستخراج'}</Text></View></View>
   <View style={{width:'100%',aspectRatio:frame.width/frame.height,position:'relative',overflow:'hidden',borderRadius:12,backgroundColor:'#03060B'}}>
    <Image source={{uri:frame.uri}} resizeMode="stretch" style={{width:'100%',height:'100%'}}/>
    {(trackletPathSegments[String(frame.index)]??[]).map((segment,segmentIndex)=>{
     const x1=segment.from.x*frame.width,y1=segment.from.y*frame.height;
     const x2=segment.to.x*frame.width,y2=segment.to.y*frame.height;
     const length=Math.hypot(x2-x1,y2-y1),angle=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
     return <View key={segment.trackId+'-'+segmentIndex} pointerEvents="none" style={{position:'absolute',left:(((x1+x2)/2-length/2)/frame.width*100)+'%',top:(((y1+y2)/2)/frame.height*100)+'%',width:(length/frame.width*100)+'%',height:2,backgroundColor:segment.label==='sports ball'?C.amber:C.cyan,opacity:0.9,transform:[{rotate:angle+'deg'}]}}/>;
    })}
    {result.detections.map((detection,detectionIndex)=>{const trackId=trackletObservationIndex.get(`${frame.index}:${detectionIndex}`);return <View key={detectionIndex} style={{position:'absolute',left:(detection.x*100)+'%',top:(detection.y*100)+'%',width:(detection.width*100)+'%',height:(detection.height*100)+'%',borderWidth:2,borderColor:detection.label==='sports ball'?C.amber:C.mint,borderRadius:3}}>{trackId?<Text style={{position:'absolute',left:-2,top:-19,backgroundColor:'#102A3B',color:C.white,fontSize:8,fontWeight:'900',paddingHorizontal:4,paddingVertical:2,borderRadius:4}}>{trackId}</Text>:null}</View>;})}
   </View>
   {result.detections.length===0?<Text style={{color:C.muted,fontSize:11}}>لم تُرصد عناصر أعلى من عتبة الثقة في هذا الإطار.</Text>:result.detections.map((detection,detectionIndex)=><Text key={detectionIndex} style={{color:C.white,fontSize:11}}>{detection.label} · {Math.round(detection.score*100)}% {detection.label==='sports ball'?'· كرة رياضية (رصد عام)':''}</Text>)}
   <Text style={{color:C.cyan,fontSize:9}}>المسار المرئي: {(trackletPathSegments[String(frame.index)]??[]).length} مقطعًا بصريًا مرتبطًا بتوقيت PTS فعلي.</Text><Text style={{color:C.muted,fontSize:9}}>استدلال {result.inferenceMs} ms · SHA-256 {result.sourceFrameSha256.slice(0,16)}…</Text>
  </View>)}
  <View style={[panel,{borderColor:'#57452A',backgroundColor:'#211B13'}]}><Text style={{color:C.amber,fontWeight:'900'}}>الحالة التحكيمية / REFEREE DECISION STATUS</Text><Text style={{color:C.white,fontSize:19,fontWeight:'900'}}>غير متاح — النموذج المتخصص لم يُعتمد</Text><Text style={{color:'#D7C8AC',fontSize:11,lineHeight:19}}>حتى مع نجاح رصد اللاعبين والكرة، لا يمكن استنتاج تسلل أو مخالفة أو ركلة جزاء أو صحة هدف. يلزم نموذج زمني متخصص، وأدلة هندسية مناسبة، واجتياز اختبارات تحقق مستقلة قبل تفعيل أي قرار آلي.</Text><Text style={{color:C.amber,fontSize:10,fontWeight:'900'}}>INSUFFICIENT_EVIDENCE · REFEREE_MODEL_NOT_VALIDATED · NO_DECISION_ISSUED</Text></View></>:null}
  <View style={{gap:7}}><Text style={{color:C.muted,fontSize:10,textAlign:'center'}}>NOVA REF · TRUTH IN EVERY DETAIL. FAIRNESS IN EVERY DECISION.</Text><Link href="/(tabs)/case" style={{color:C.mint,textAlign:'center',fontWeight:'900'}}>إضافة فيديو جديد ←</Link></View>
 </ScrollView>;
}
