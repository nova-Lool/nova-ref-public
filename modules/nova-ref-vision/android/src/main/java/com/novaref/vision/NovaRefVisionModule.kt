package com.novaref.vision

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.SystemClock
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.framework.image.MPImage
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.objectdetector.ObjectDetector
import com.google.mediapipe.tasks.vision.objectdetector.ObjectDetectorResult
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.security.MessageDigest

private const val MODEL_ASSET = "efficientdet_lite0_int8.tflite"
private const val MODEL_ID = "mediapipe-efficientdet-lite0-int8-coco-v1"
private const val MAX_FRAME_BYTES = 16 * 1024 * 1024

class NovaRefVisionModule : Module() {
  private val detectorLock = Any()
  private var detector: ObjectDetector? = null

  override fun definition() = ModuleDefinition {
    Name("NovaRefVision")

    AsyncFunction("getModelStatus") {
      val context = appContext.reactContext
        ?: throw IllegalStateException("ANDROID_CONTEXT_UNAVAILABLE")
      synchronized(detectorLock) {
        val assetAvailable = try {
          context.assets.open(MODEL_ASSET).use { true }
        } catch (_: Exception) {
          false
        }
        if (!assetAvailable) {
          mapOf(
            "platform" to "android",
            "modelId" to MODEL_ID,
            "modelAvailable" to false,
            "status" to "MODEL_NOT_INSTALLED",
            "modelError" to "MODEL_ASSET_MISSING",
            "modelScope" to "GENERIC_COCO_OBJECT_DETECTION_ONLY",
            "refereeDecisionModel" to false
          )
        } else {
          try {
            getOrCreateDetector(context)
            mapOf(
              "platform" to "android",
              "modelId" to MODEL_ID,
              "modelAvailable" to true,
              "status" to "MODEL_READY",
              "modelError" to null,
              "modelScope" to "GENERIC_COCO_OBJECT_DETECTION_ONLY",
              "refereeDecisionModel" to false
            )
          } catch (error: Exception) {
            detector?.close()
            detector = null
            val detail = "${error.javaClass.simpleName}: ${error.message ?: "no native detail"}".take(500)
            mapOf(
              "platform" to "android",
              "modelId" to MODEL_ID,
              "modelAvailable" to false,
              "status" to "MODEL_INITIALIZATION_FAILED",
              "modelError" to detail,
              "modelScope" to "GENERIC_COCO_OBJECT_DETECTION_ONLY",
              "refereeDecisionModel" to false
            )
          }
        }
      }
    }

    AsyncFunction("probeVideo") { videoUri: String ->
      val uri = Uri.parse(videoUri)
      if (uri.scheme != "file" && uri.scheme != "content") {
        throw IllegalArgumentException("UNSUPPORTED_VIDEO_URI")
      }
      val context = appContext.reactContext
        ?: throw IllegalStateException("ANDROID_CONTEXT_UNAVAILABLE")
      val retriever = android.media.MediaMetadataRetriever()
      try {
        retriever.setDataSource(context, uri)
        val durationMs = retriever.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
        val width = retriever.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull()
        val height = retriever.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull()
        val rotation = retriever.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
        val frameRate = if (android.os.Build.VERSION.SDK_INT >= 23) {
          retriever.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_CAPTURE_FRAMERATE)?.toFloatOrNull()
        } else null
        if (durationMs == null || durationMs <= 0L || width == null || width <= 0 || height == null || height <= 0) {
          throw IllegalArgumentException("VIDEO_METADATA_INCOMPLETE")
        }
        mapOf(
          "status" to "PROBED",
          "durationMs" to durationMs,
          "width" to width,
          "height" to height,
          "rotationDegrees" to rotation,
          "captureFrameRate" to frameRate,
          "timestampSource" to "ANDROID_MEDIA_METADATA_RETRIEVER",
          "analysisScope" to "METADATA_PREFLIGHT_ONLY"
        )
      } catch (error: Exception) {
        throw IllegalArgumentException(
          "VIDEO_PROBE_FAILED: ${error.javaClass.simpleName}: ${error.message ?: "no detail"}".take(500)
        )
      } finally {
        retriever.release()
      }
    }

    // Decode selected frames with MediaExtractor/MediaCodec presentation timestamps.
    // This produces local evidence frames only; it never performs referee decisions.
    AsyncFunction("decodeVideoFrames") {
      videoUri: String,
      jobId: String,
      startAfterMs: Long,
      intervalMs: Long,
      maxFrames: Int,
      startSequence: Int ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("ANDROID_CONTEXT_UNAVAILABLE")
      LocalVideoFrameDecoder.decode(context, videoUri, jobId, startAfterMs, intervalMs, maxFrames, startSequence)
    }

    AsyncFunction("resolveDecodedFrames") { jobId: String, frameFileNames: List<String> ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("ANDROID_CONTEXT_UNAVAILABLE")
      LocalVideoFrameDecoder.resolve(context, jobId, frameFileNames)
    }

    // Remove only a validated job directory under the app-private decoded-frame root.
    AsyncFunction("deleteDecodedFrameJob") { jobId: String ->
      LocalVideoFrameDecoder.deleteJob(appContext.reactContext
        ?: throw IllegalStateException("ANDROID_CONTEXT_UNAVAILABLE"), jobId)
    }

    AsyncFunction("detectFrame") { imageUri: String, timestampSeconds: Double, timestampBasis: String, rotationDegrees: Int ->
      synchronized(detectorLock) {
        val context = appContext.reactContext
          ?: throw IllegalStateException("ANDROID_CONTEXT_UNAVAILABLE")
        val activeDetector = getOrCreateDetector(context)
        val bytes = readFrameBytes(context, imageUri)
        val sourceHash = sha256(bytes)
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0 ||
          bounds.outWidth > 4096 || bounds.outHeight > 4096 ||
          bounds.outWidth.toLong() * bounds.outHeight.toLong() > 16_000_000L
        ) throw IllegalArgumentException("FRAME_DIMENSIONS_UNSUPPORTED")
        val options = BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.ARGB_8888 }
        val decodedBitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
          ?: throw IllegalArgumentException("FRAME_DECODE_FAILED")
        if (rotationDegrees !in listOf(0, 90, 180, 270)) {
          decodedBitmap.recycle()
          throw IllegalArgumentException("INVALID_FRAME_ROTATION")
        }
        val bitmap = if (rotationDegrees == 0) decodedBitmap else {
          val matrix = android.graphics.Matrix().apply { postRotate(rotationDegrees.toFloat()) }
          Bitmap.createBitmap(decodedBitmap, 0, 0, decodedBitmap.width, decodedBitmap.height, matrix, true)
            .also { if (it !== decodedBitmap) decodedBitmap.recycle() }
        }
        val startedAt = SystemClock.elapsedRealtime()
        var mpImage: MPImage? = null
        try {
          mpImage = BitmapImageBuilder(bitmap).build()
          val result: ObjectDetectorResult = activeDetector.detect(mpImage)
          val elapsed = SystemClock.elapsedRealtime() - startedAt
          val detections = result.detections().mapNotNull { detection ->
            val category = detection.categories()
              .filter { it.categoryName() == "person" || it.categoryName() == "sports ball" }
              .maxByOrNull { it.score() } ?: return@mapNotNull null
            val box = detection.boundingBox()
            val left = box.left.toDouble().coerceIn(0.0, bitmap.width.toDouble())
            val top = box.top.toDouble().coerceIn(0.0, bitmap.height.toDouble())
            val right = box.right.toDouble().coerceIn(left, bitmap.width.toDouble())
            val bottom = box.bottom.toDouble().coerceIn(top, bitmap.height.toDouble())
            mapOf(
              "label" to category.categoryName(),
              "score" to category.score().toDouble(),
              "x" to left / bitmap.width.toDouble(),
              "y" to top / bitmap.height.toDouble(),
              "width" to (right - left) / bitmap.width.toDouble(),
              "height" to (bottom - top) / bitmap.height.toDouble()
            )
          }
          mapOf(
            "status" to "COMPLETED",
            "modelId" to MODEL_ID,
            "modelScope" to "GENERIC_COCO_OBJECT_DETECTION_ONLY",
            "refereeDecisionModel" to false,
            "timestampSeconds" to timestampSeconds,
            "timestampBasis" to timestampBasis,
            "sourceFrameSha256" to sourceHash,
            "imageWidth" to bitmap.width,
            "imageHeight" to bitmap.height,
            "inferenceMs" to elapsed,
            "detections" to detections
          )
        } finally {
          mpImage?.close()
          bitmap.recycle()
        }
      }
    }

    OnDestroy {
      synchronized(detectorLock) {
        detector?.close()
        detector = null
      }
    }
  }

  private fun getOrCreateDetector(context: android.content.Context): ObjectDetector {
    detector?.let { return it }
    val baseOptions = BaseOptions.builder().setModelAssetPath(MODEL_ASSET).build()
    val options = ObjectDetector.ObjectDetectorOptions.builder()
      .setBaseOptions(baseOptions)
      .setScoreThreshold(0.35f)
      .setMaxResults(30)
      .build()
    return ObjectDetector.createFromOptions(context, options).also { detector = it }
  }

  private fun readFrameBytes(context: android.content.Context, imageUri: String): ByteArray {
    val uri = Uri.parse(imageUri)
    val stream: InputStream = when (uri.scheme) {
      "content" -> context.contentResolver.openInputStream(uri)
        ?: throw IllegalArgumentException("FRAME_UNREADABLE")
      "file" -> context.contentResolver.openInputStream(uri)
        ?: throw IllegalArgumentException("FRAME_UNREADABLE")
      else -> throw IllegalArgumentException("UNSUPPORTED_FRAME_URI")
    }
    stream.use { input ->
      val output = ByteArrayOutputStream()
      val buffer = ByteArray(16 * 1024)
      var total = 0
      while (true) {
        val count = input.read(buffer)
        if (count < 0) break
        total += count
        if (total > MAX_FRAME_BYTES) throw IllegalArgumentException("FRAME_TOO_LARGE")
        output.write(buffer, 0, count)
      }
      if (total == 0) throw IllegalArgumentException("FRAME_EMPTY")
      return output.toByteArray()
    }
  }

  private fun sha256(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it.toInt() and 0xff) }
}
