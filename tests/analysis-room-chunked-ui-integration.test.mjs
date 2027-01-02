import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const screen = readFileSync(new URL('../app/(tabs)/analysis.tsx', import.meta.url), 'utf8');
const runner = readFileSync(new URL('../src/evidence/localChunkedAnalysisRunner.ts', import.meta.url), 'utf8');

test('Analysis Room invokes bounded local runner for manual and automatic analysis', () => {
  assert.match(screen, /runChunkedLocalVideoAnalysis/);
  assert.match(screen, /runPipelineRef\.current=runBoundedChunkedPipeline/);
  assert.match(screen, /onPress=\{\(\)=>void runBoundedChunkedPipeline\(\)\}/);
});

test('Analysis Room uses bounded result-page hydration and explicit page navigation', () => {
  assert.match(screen, /loadLocalAnalysisPresentationPage/);
  assert.match(screen, /loadChunkedPage/);
  assert.match(screen, /pageIndex\+1/);
  assert.match(screen, /pageIndex-1/);
  assert.match(screen, /الحد الأقصى 32 إطارًا بالصفحة/);
});

test('pause, resume and cancellation are routed to persisted chunk boundaries', () => {
  assert.match(screen, /shouldStop:\(\)=>cancelRequestedRef\.current\?'cancel':pauseRequestedRef\.current\?'pause':null/);
  assert.match(screen, /استكمال المهمة المحفوظة \/ RESUME/);
  assert.match(screen, /cancelRequestedRef\.current=true/);
  assert.match(screen, /pauseRequestedRef\.current=true/);
});

test('production Analysis Room no longer claims the legacy 500-frame cap is the active path', () => {
  assert.match(screen, /runChunkedLocalVideoAnalysis/);
  assert.match(runner, /maxFrames:\s*32/);
  assert.match(runner, /batch\.inferredFrames > 32 \|\| batch\.results\.length > 32/);
  assert.doesNotMatch(screen, /بحد أقصى 500 إطارًا عبر مدة الفيديو/);
});
