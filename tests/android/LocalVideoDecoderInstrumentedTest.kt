package com.novaref.vision

import android.net.Uri
import android.os.Debug
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.security.MessageDigest

/**
 * Exercises Android MediaExtractor/MediaCodec against synthetic local fixtures.
 * No user media, network access, or external inference service is involved.
 */
@RunWith(AndroidJUnit4::class)
class LocalVideoDecoderInstrumentedTest {
  private fun fixture(name: String): File {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val target = instrumentation.targetContext
    val output = File(target.cacheDir, name)
    instrumentation.context.assets.open(name).use { input ->
      output.outputStream().use { input.copyTo(it) }
    }
    assertTrue("Fixture must be copied into app-private cache", output.isFile && output.length() > 0)
    return output
  }

  private fun sha256(file: File): String =
    MessageDigest.getInstance("SHA-256").digest(file.readBytes())
      .joinToString("") { "%02x".format(it.toInt() and 0xff) }

  private fun verifyFixture(name: String, jobId: String) {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val source = fixture(name)
    val first = LocalVideoFrameDecoder.decode(
      context, Uri.fromFile(source).toString(), jobId, 0L, 250L, 2, 1
    )
    val firstFrames = first["frames"] as List<Map<String, Any>>
    assertEquals("First bounded batch should honor maxFrames", 2, firstFrames.size)
    assertFalse("A deliberately truncated first batch must not claim EOS", first["endOfStream"] as Boolean)

    val lastTimestampMs = (firstFrames.last()["timestampMs"] as Number).toDouble().toLong()
    val second = LocalVideoFrameDecoder.decode(
      context, Uri.fromFile(source).toString(), jobId, lastTimestampMs, 250L, 20, 3
    )
    val secondFrames = second["frames"] as List<Map<String, Any>>
    assertTrue("Resume must decode additional frames", secondFrames.isNotEmpty())

    val allFrames = firstFrames + secondFrames
    val sequences = allFrames.map { (it["sequence"] as Number).toInt() }
    assertEquals("Frame sequence must be contiguous across resume", (1..allFrames.size).toList(), sequences)
    val timestamps = allFrames.map { (it["timestampUs"] as Number).toLong() }
    assertTrue("Decoder PTS must increase across resumed batches", timestamps.zipWithNext().all { it.first < it.second })

    allFrames.forEach { frame ->
      val fileName = frame["frameFileName"] as String
      val resolved = LocalVideoFrameDecoder.resolve(context, jobId, listOf(fileName)).single()
      val decodedFile = File(Uri.parse(resolved["uri"] as String).path!!)
      assertTrue("Decoded frame must exist in app-private storage", decodedFile.isFile)
      assertEquals("Saved frame hash must match decoder manifest", frame["sha256"], sha256(decodedFile))
      assertEquals("Saved frame must be JPEG", 0xff, decodedFile.readBytes()[0].toInt() and 0xff)
    }
  }

  @Test
  fun decodesMp4AndResumesByActualPresentationTimestamp() {
    verifyFixture("decoder-fixture.mp4", "job-case-test-mp4")
  }

  @Test
  fun decodesMovContainerLocally() {
    verifyFixture("decoder-fixture.mov", "job-case-test-mov")
  }

  @Test fun decodesWebmContainerLocally() { verifyFixture("decoder-fixture.webm", "job-case-test-webm") }
  @Test fun preservesNinetyDegreeRotationMetadata() = verifyRotation("decoder-fixture-rot90.mp4", 90, "job-case-rotation-90")
  @Test fun preservesOneHundredEightyDegreeRotationMetadata() = verifyRotation("decoder-fixture-rot180.mp4", 180, "job-case-rotation-180")
  @Test fun preservesTwoHundredSeventyDegreeRotationMetadata() = verifyRotation("decoder-fixture-rot270.mp4", 270, "job-case-rotation-270")

  private fun verifyRotation(name: String, expected: Int, id: String) {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val result = LocalVideoFrameDecoder.decode(context, Uri.fromFile(fixture(name)).toString(), id, 0L, 500L, 2, 1)
    assertEquals(expected, result["rotationDegrees"])
    val frames = result["frames"] as List<Map<String, Any>>
    assertTrue(frames.isNotEmpty())
    assertTrue(frames.all { (it["rotationDegrees"] as Number).toInt() == expected })
  }

  @Test fun boundsMemoryDuringLongVideoBatchDecoding() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val source = fixture("decoder-fixture-long.mp4")
    val baseline = Debug.MemoryInfo().also { Debug.getMemoryInfo(it) }.totalPss
    var peak = baseline; var last = 0L; var sequence = 1; var total = 0; var eos = false
    while (!eos && total < 500) {
      val batch = LocalVideoFrameDecoder.decode(context, Uri.fromFile(source).toString(), "job-case-long-memory", last, 1000L, 20, sequence)
      val frames = batch["frames"] as List<Map<String, Any>>
      total += frames.size; sequence += frames.size
      if (frames.isNotEmpty()) last = (frames.last()["timestampMs"] as Number).toDouble().toLong()
      eos = batch["endOfStream"] as Boolean
      peak = maxOf(peak, Debug.MemoryInfo().also { Debug.getMemoryInfo(it) }.totalPss)
    }
    assertTrue(total >= 30); assertTrue(eos)
    val growth = peak - baseline
    Log.i("NOVA_REF_MEMORY", "baselinePssKb=$baseline peakPssKb=$peak growthKb=$growth decodedFrames=$total")
    assertTrue("Memory growth must remain below 256 MiB", growth < 256 * 1024)
  }


  @Test fun continuesSequenceNumbersBeyondTheFormerFiveHundredFrameCeiling() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val result = LocalVideoFrameDecoder.decode(
      context, Uri.fromFile(fixture("decoder-fixture.mp4")).toString(),
      "job-case-sequence-over-500", 0L, 250L, 2, 501
    )
    val frames = result["frames"] as List<Map<String, Any>>
    assertTrue("A bounded batch must decode beyond the former lifetime frame ceiling", frames.isNotEmpty())
    assertEquals(501, (frames.first()["sequence"] as Number).toInt())
  }

  @Test fun deletesOnlyTheCancelledJobsPrivateFrameDirectory() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val job = File(File(context.filesDir, "nova-ref-decoded-frames"), "job-case-cancel-cleanup")
    assertTrue(job.mkdirs() || job.isDirectory)
    File(job, "temporary-frame.jpg").writeBytes(byteArrayOf(0xff.toByte(), 0xd8.toByte()))
    assertTrue(LocalVideoFrameDecoder.deleteJob(context, "job-case-cancel-cleanup"))
    assertFalse(job.exists())
  }

  @Test fun removesPartialOutputDirectoryAfterDecodeFailure() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val broken = File(context.cacheDir, "broken-video-fixture.mp4"); broken.writeBytes("not-a-video".toByteArray())
    try { LocalVideoFrameDecoder.decode(context, Uri.fromFile(broken).toString(), "job-case-failure-cleanup", 0L, 500L, 2, 1); throw AssertionError("Expected decode failure") }
    catch (_: IllegalStateException) {
      val output = File(File(context.filesDir, "nova-ref-decoded-frames"), "job-case-failure-cleanup")
      assertTrue(!output.exists() || output.listFiles().isNullOrEmpty())
      LocalVideoFrameDecoder.deleteJob(context, "job-case-failure-cleanup")
    }
  }
}
