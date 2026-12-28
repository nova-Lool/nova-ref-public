package com.novaref.vision

import android.net.Uri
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

  @Test
  fun decodesWebmContainerLocally() {
    verifyFixture("decoder-fixture.webm", "job-case-test-webm")
  }
}
