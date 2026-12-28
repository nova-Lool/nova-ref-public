package com.novaref.vision

import android.content.Context
import android.graphics.ImageFormat
import android.graphics.Rect
import android.graphics.YuvImage
import android.media.Image
import android.media.ImageReader
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.SystemClock
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest

internal object LocalVideoFrameDecoder {
  private const val MAX_FRAME_PIXELS = 16_000_000L
  private const val MAX_FRAME_BYTES = 16 * 1024 * 1024
  private const val MAX_FRAMES = 500

  fun decode(
    context: Context,
    videoUri: String,
    jobId: String,
    startAfterMs: Long,
    intervalMs: Long,
    maxFrames: Int,
    startSequence: Int
  ): Map<String, Any> {
    val uri = Uri.parse(videoUri)
    require(uri.scheme == "file" || uri.scheme == "content") { "UNSUPPORTED_VIDEO_URI" }
    require(jobId.matches(Regex("job-case-[a-z0-9-]+"))) { "INVALID_LOCAL_ANALYSIS_JOB_ID" }
    require(startAfterMs >= 0) { "INVALID_RESUME_TIMESTAMP" }
    require(intervalMs in 100L..60_000L) { "INVALID_FRAME_INTERVAL" }
    require(maxFrames in 1..MAX_FRAMES) { "INVALID_FRAME_LIMIT" }
    require(startSequence in 1..MAX_FRAMES && startSequence + maxFrames - 1 <= MAX_FRAMES) { "INVALID_FRAME_SEQUENCE" }

    val root = File(context.filesDir, "nova-ref-decoded-frames").canonicalFile
    if (!root.exists() && !root.mkdirs()) throw IllegalStateException("FRAME_DIRECTORY_CREATE_FAILED")
    val outputDir = File(root, jobId).canonicalFile
    require(outputDir.path.startsWith(root.path + File.separator)) { "INVALID_FRAME_OUTPUT_PATH" }
    if (!outputDir.exists() && !outputDir.mkdirs()) throw IllegalStateException("FRAME_DIRECTORY_CREATE_FAILED")

    val extractor = MediaExtractor()
    var codec: MediaCodec? = null
    var reader: ImageReader? = null
    val frames = mutableListOf<Map<String, Any>>()
    val createdFiles = mutableListOf<File>()
    var videoTrack = -1
    var rotationDegrees = 0
    var nextTargetUs = if (startAfterMs == 0L && startSequence == 1) 0L else startAfterMs * 1000L + intervalMs * 1000L
    val startedAt = SystemClock.elapsedRealtime()

    try {
      extractor.setDataSource(context, uri, null)
      for (index in 0 until extractor.trackCount) {
        val format = extractor.getTrackFormat(index)
        val mime = format.getString(MediaFormat.KEY_MIME) ?: continue
        if (mime.startsWith("video/")) {
          videoTrack = index
          rotationDegrees = if (format.containsKey(MediaFormat.KEY_ROTATION)) format.getInteger(MediaFormat.KEY_ROTATION) else 0
          break
        }
      }
      require(videoTrack >= 0) { "VIDEO_TRACK_NOT_FOUND" }
      extractor.selectTrack(videoTrack)
      if (startAfterMs > 0) extractor.seekTo(startAfterMs * 1000L, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)

      val inputFormat = extractor.getTrackFormat(videoTrack)
      val mime = inputFormat.getString(MediaFormat.KEY_MIME) ?: throw IllegalArgumentException("VIDEO_MIME_MISSING")
      val width = inputFormat.getInteger(MediaFormat.KEY_WIDTH)
      val height = inputFormat.getInteger(MediaFormat.KEY_HEIGHT)
      require(width > 0 && height > 0 && width.toLong() * height.toLong() <= MAX_FRAME_PIXELS) { "VIDEO_DIMENSIONS_UNSUPPORTED" }
      require(width % 2 == 0 && height % 2 == 0) { "VIDEO_DIMENSIONS_UNSUPPORTED" }

      reader = ImageReader.newInstance(width, height, ImageFormat.YUV_420_888, 2)
      codec = MediaCodec.createDecoderByType(mime)
      codec.configure(inputFormat, reader.surface, null, 0)
      codec.start()

      val info = MediaCodec.BufferInfo()
      var inputDone = false
      var outputDone = false
      var sampleCount = 0L

      while (!outputDone && frames.size < maxFrames) {
        if (!inputDone) {
          val inputIndex = codec.dequeueInputBuffer(10_000)
          if (inputIndex >= 0) {
            val inputBuffer = codec.getInputBuffer(inputIndex) ?: throw IllegalStateException("DECODER_INPUT_BUFFER_UNAVAILABLE")
            inputBuffer.clear()
            val sampleSize = extractor.readSampleData(inputBuffer, 0)
            if (sampleSize < 0) {
              codec.queueInputBuffer(inputIndex, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              val sampleTimeUs = extractor.sampleTime
              codec.queueInputBuffer(inputIndex, 0, sampleSize, sampleTimeUs, extractor.sampleFlags)
              extractor.advance()
              sampleCount++
              if (sampleCount > 20_000_000L) throw IllegalStateException("VIDEO_SAMPLE_LIMIT_EXCEEDED")
            }
          }
        }

        val outputIndex = codec.dequeueOutputBuffer(info, 10_000)
        when {
          outputIndex >= 0 -> {
            val isEos = (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0
            val ptsUs = info.presentationTimeUs
            val shouldCapture = !isEos && ptsUs >= nextTargetUs && frames.size < maxFrames
            if (shouldCapture) {
              codec.releaseOutputBuffer(outputIndex, true)
              val image = awaitImage(reader, 2_000L)
              try {
                val jpeg = imageToJpeg(image)
                if (jpeg.size > MAX_FRAME_BYTES) throw IllegalArgumentException("DECODED_FRAME_TOO_LARGE")
                val sequence = startSequence + frames.size
                val name = "frame-" + sequence.toString().padStart(6, '0') + ".jpg"
                val file = File(outputDir, name)
                createdFiles.add(file)
                FileOutputStream(file).use { it.write(jpeg) }
                val actualPtsUs = ptsUs
                frames.add(
                  mapOf(
                    "sequence" to sequence,
                    "timestampUs" to actualPtsUs,
                    "timestampMs" to (actualPtsUs.toDouble() / 1000.0),
                    "requestedTimestampMs" to (nextTargetUs.toDouble() / 1000.0),
                    "frameFileName" to name,
                    "uri" to Uri.fromFile(file).toString(),
                    "sha256" to sha256(jpeg),
                    "width" to image.width,
                    "height" to image.height,
                    "rotationDegrees" to rotationDegrees
                  )
                )
                nextTargetUs = actualPtsUs + intervalMs * 1000L
              } finally {
                image.close()
              }
            } else {
              codec.releaseOutputBuffer(outputIndex, false)
            }
            if (isEos) outputDone = true
          }
          outputIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> Unit
          outputIndex == MediaCodec.INFO_TRY_AGAIN_LATER -> if (inputDone && (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true
        }
        if (inputDone && outputIndex < 0 && sampleCount == 0L) outputDone = true
      }

      return mapOf(
        "status" to "DECODED",
        "timestampSource" to "MEDIACODEC_BUFFER_INFO_PRESENTATION_TIME_US",
        "analysisScope" to "LOCAL_FRAME_EXTRACTION_ONLY",
        "jobId" to jobId,
        "sourceUriScheme" to uri.scheme!!,
        "rotationDegrees" to rotationDegrees,
        "decodedFrameCount" to frames.size,
        "endOfStream" to outputDone,
        "nextTargetUs" to nextTargetUs,
        "elapsedMs" to (SystemClock.elapsedRealtime() - startedAt),
        "frames" to frames
      )
    } catch (error: Exception) {
      createdFiles.forEach { it.delete() }
      throw IllegalStateException(
        "LOCAL_VIDEO_DECODE_FAILED: ${error.javaClass.simpleName}: ${error.message ?: "no detail"}".take(500),
        error
      )
    } finally {
      try { codec?.stop() } catch (_: Exception) { }
      try { codec?.release() } catch (_: Exception) { }
      try { reader?.close() } catch (_: Exception) { }
      extractor.release()
    }
  }


  fun deleteJob(context: Context, jobId: String): Boolean {
    require(jobId.matches(Regex("job-case-[a-z0-9-]+"))) { "INVALID_LOCAL_ANALYSIS_JOB_ID" }
    val root = File(context.filesDir, "nova-ref-decoded-frames").canonicalFile
    if (!root.exists()) return true
    require(root.isDirectory) { "INVALID_FRAME_ROOT" }
    val outputDir = File(root, jobId).canonicalFile
    require(outputDir.path.startsWith(root.path + File.separator)) { "INVALID_FRAME_OUTPUT_PATH" }
    if (!outputDir.exists()) return true
    require(outputDir.isDirectory) { "INVALID_FRAME_OUTPUT_DIRECTORY" }
    return outputDir.deleteRecursively()
  }

  fun resolve(context: Context, jobId: String, frameFileNames: List<String>): List<Map<String, Any>> {
    require(jobId.matches(Regex("job-case-[a-z0-9-]+"))) { "INVALID_LOCAL_ANALYSIS_JOB_ID" }
    require(frameFileNames.size <= 500) { "INVALID_FRAME_LIST_LIMIT" }
    val root = File(context.filesDir, "nova-ref-decoded-frames").canonicalFile
    val outputDir = File(root, jobId).canonicalFile
    require(outputDir.path.startsWith(root.path + File.separator)) { "INVALID_FRAME_OUTPUT_PATH" }
    return frameFileNames.map { name ->
      require(name.matches(Regex("frame-[a-zA-Z0-9_-]+\\.jpg"))) { "INVALID_DECODED_FRAME_NAME" }
      val file = File(outputDir, name).canonicalFile
      require(file.path.startsWith(outputDir.path + File.separator) && file.isFile) { "DECODED_FRAME_NOT_FOUND" }
      require(file.length() in 1..MAX_FRAME_BYTES.toLong()) { "DECODED_FRAME_SIZE_INVALID" }
      val bytes = file.inputStream().use { it.readBytes() }
      val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
      android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
      require(bounds.outWidth > 0 && bounds.outHeight > 0 &&
        bounds.outWidth.toLong() * bounds.outHeight.toLong() <= MAX_FRAME_PIXELS) { "DECODED_FRAME_INVALID" }
      mapOf(
        "frameFileName" to name,
        "uri" to Uri.fromFile(file).toString(),
        "sha256" to sha256(bytes),
        "width" to bounds.outWidth,
        "height" to bounds.outHeight
      )
    }
  }

  private fun awaitImage(reader: ImageReader, timeoutMs: Long): Image {
    val deadline = SystemClock.elapsedRealtime() + timeoutMs
    while (SystemClock.elapsedRealtime() < deadline) {
      val image = reader.acquireNextImage()
      if (image != null) return image
      SystemClock.sleep(5)
    }
    throw IllegalStateException("DECODER_FRAME_SURFACE_TIMEOUT")
  }

  private fun imageToJpeg(image: Image): ByteArray {
    require(image.format == ImageFormat.YUV_420_888) { "UNSUPPORTED_DECODER_PIXEL_FORMAT" }
    val width = image.width
    val height = image.height
    val ySize = width * height
    val chromaWidth = width / 2
    val chromaHeight = height / 2
    val nv21 = ByteArray(ySize + chromaWidth * chromaHeight * 2)
    copyPlane(image.planes[0], width, height, nv21, 0, 1)
    var offset = ySize
    val v = image.planes[2]
    val u = image.planes[1]
    for (row in 0 until chromaHeight) {
      for (column in 0 until chromaWidth) {
        nv21[offset++] = samplePlane(v, column, row)
        nv21[offset++] = samplePlane(u, column, row)
      }
    }
    val output = ByteArrayOutputStream()
    val yuv = YuvImage(nv21, ImageFormat.NV21, width, height, null)
    if (!yuv.compressToJpeg(Rect(0, 0, width, height), 88, output)) {
      throw IllegalStateException("FRAME_JPEG_ENCODING_FAILED")
    }
    return output.toByteArray()
  }

  private fun copyPlane(plane: Image.Plane, width: Int, height: Int, output: ByteArray, offset: Int, outputPixelStride: Int) {
    for (row in 0 until height) {
      for (column in 0 until width) {
        output[offset + row * width + column * outputPixelStride] = samplePlane(plane, column, row)
      }
    }
  }

  private fun samplePlane(plane: Image.Plane, column: Int, row: Int): Byte {
    val buffer = plane.buffer
    val index = buffer.position() + row * plane.rowStride + column * plane.pixelStride
    return buffer.get(index)
  }

  private fun sha256(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it.toInt() and 0xff) }
}
