package expo.modules.imap

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.OutputStream
import java.net.ConnectException
import java.net.InetSocketAddress
import java.net.NoRouteToHostException
import java.net.Socket
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SNIHostName
import javax.net.ssl.SNIServerName
import javax.net.ssl.SSLException
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

/**
 * A minimal IMAP-over-TLS transport. It only knows the wire framing: open a
 * verified TLS connection, send one tagged command, and read every response
 * line (including `{n}` literals) up to the tagged completion. All protocol
 * logic (LOGIN, LIST, EXAMINE, SEARCH, FETCH parsing, MIME) lives in
 * TypeScript, where it is unit-tested.
 *
 * Bytes cross the bridge as ISO-8859-1 strings (one char per byte) so JS can
 * decode transfer encodings and charsets itself.
 *
 * Commands may carry the account password (LOGIN), so nothing here logs
 * commands or responses, and error messages never include them.
 */
class ExpoImapModule : Module() {
  // One thread owns the socket: commands are serialised and blocking network
  // I/O never runs on a shared Expo queue.
  private val executor: ExecutorService = Executors.newSingleThreadExecutor()
  private var session: ImapSession? = null

  override fun definition() = ModuleDefinition {
    Name("ExpoImap")

    AsyncFunction("connect") { host: String, port: Int, timeoutMs: Int, promise: Promise ->
      runOnExecutor(promise) {
        session?.closeQuietly()
        session = null
        val opened = ImapSession.open(host, port, timeoutMs)
        session = opened
        opened.greeting
      }
    }

    AsyncFunction("command") { command: String, promise: Promise ->
      runOnExecutor(promise) {
        val current = session ?: throw ImapError("ERR_IMAP_CLOSED", "Not connected")
        try {
          current.command(command)
        } catch (e: Exception) {
          // After a transport failure the stream position is unknown: drop it.
          if (e !is ImapError || e.code != "ERR_IMAP_PROTOCOL") {
            current.closeQuietly()
            session = null
          }
          throw e
        }
      }
    }

    AsyncFunction("close") { promise: Promise ->
      runOnExecutor(promise) {
        session?.closeQuietly()
        session = null
        null
      }
    }

    OnDestroy {
      try {
        executor.execute {
          session?.closeQuietly()
          session = null
        }
      } catch (_: RejectedExecutionException) {
        // Already shut down.
      }
      executor.shutdown()
    }
  }

  private fun runOnExecutor(promise: Promise, block: () -> Any?) {
    try {
      executor.execute {
        try {
          promise.resolve(block())
        } catch (e: ImapError) {
          promise.reject(e.code, e.message, null)
        } catch (e: SocketTimeoutException) {
          promise.reject("ERR_IMAP_TIMEOUT", "The mail server did not respond in time", null)
        } catch (e: SSLException) {
          promise.reject("ERR_IMAP_TLS", "Secure connection failed (${e.javaClass.simpleName})", null)
        } catch (e: UnknownHostException) {
          promise.reject("ERR_IMAP_CONNECT", "Could not find the mail server", null)
        } catch (e: ConnectException) {
          promise.reject("ERR_IMAP_CONNECT", "Could not connect to the mail server", null)
        } catch (e: NoRouteToHostException) {
          promise.reject("ERR_IMAP_CONNECT", "No network route to the mail server", null)
        } catch (e: IOException) {
          promise.reject("ERR_IMAP_IO", "Network error (${e.javaClass.simpleName})", null)
        } catch (e: Throwable) {
          promise.reject("ERR_IMAP_IO", "Unexpected error (${e.javaClass.simpleName})", null)
        }
      }
    } catch (_: RejectedExecutionException) {
      promise.reject("ERR_IMAP_CLOSED", "IMAP module is shutting down", null)
    }
  }
}

internal class ImapError(val code: String, message: String) : Exception(message)

internal class ImapSession private constructor(private val socket: SSLSocket) {
  private val input = BufferedInputStream(socket.inputStream, 64 * 1024)
  private val output: OutputStream = socket.outputStream
  private var tagCounter = 0
  var greeting: String = ""
    private set

  companion object {
    private const val MAX_RESPONSE_BYTES = 16 * 1024 * 1024
    private const val MAX_LINE_BYTES = 1024 * 1024
    private val LITERAL = Regex("\\{(\\d{1,9})\\+?\\}$")

    fun open(host: String, port: Int, timeoutMs: Int): ImapSession {
      val plain = Socket()
      val tls: SSLSocket
      try {
        plain.connect(InetSocketAddress(host, port), timeoutMs)
        plain.soTimeout = timeoutMs
        val factory = SSLSocketFactory.getDefault() as SSLSocketFactory
        // Layering over a connected socket with the host name sets SNI; Gmail
        // serves a placeholder certificate without it.
        tls = factory.createSocket(plain, host, port, true) as SSLSocket
      } catch (e: Exception) {
        try { plain.close() } catch (_: IOException) {}
        throw e
      }
      try {
        try {
          val params = tls.sslParameters
          params.serverNames = listOf<SNIServerName>(SNIHostName(host))
          tls.sslParameters = params
        } catch (_: IllegalArgumentException) {
          // Host is an IP literal: no SNI.
        }
        tls.soTimeout = timeoutMs
        tls.startHandshake()
        // SSLSocket checks the chain but not the host name.
        if (!HttpsURLConnection.getDefaultHostnameVerifier().verify(host, tls.session)) {
          throw ImapError("ERR_IMAP_TLS", "The server certificate does not match $host")
        }
        val session = ImapSession(tls)
        val greeting = session.readLine()
        if (!greeting.startsWith("* OK") && !greeting.startsWith("* PREAUTH")) {
          throw ImapError("ERR_IMAP_CONNECT", "The server refused the connection")
        }
        session.greeting = greeting
        return session
      } catch (e: Exception) {
        try { tls.close() } catch (_: IOException) {}
        throw e
      }
    }
  }

  /**
   * Sends `<tag> <command>` and returns `{ status, text, responses }`, where
   * each response is a list of segments: even indexes are text, odd indexes
   * are the literal that followed the preceding `{n}`.
   */
  fun command(command: String): Map<String, Any?> {
    if (command.any { it == '\r' || it == '\n' || it.code > 0x7e }) {
      throw ImapError("ERR_IMAP_PROTOCOL", "Commands must be single-line ASCII")
    }
    tagCounter += 1
    val tag = "A$tagCounter"
    output.write("$tag $command\r\n".toByteArray(Charsets.ISO_8859_1))
    output.flush()

    val responses = mutableListOf<List<String>>()
    var total = 0
    while (true) {
      val segments = mutableListOf<String>()
      var line = readLine()
      total += line.length
      while (true) {
        val match = LITERAL.find(line)
        if (match == null) {
          segments.add(line)
          break
        }
        val size = match.groupValues[1].toInt()
        if (total + size > MAX_RESPONSE_BYTES) {
          throw ImapError("ERR_IMAP_TOO_LARGE", "The server response is too large")
        }
        segments.add(line)
        segments.add(readExactly(size))
        total += size
        line = readLine()
        total += line.length
      }
      if (total > MAX_RESPONSE_BYTES) {
        throw ImapError("ERR_IMAP_TOO_LARGE", "The server response is too large")
      }
      val first = segments[0]
      if (segments.size == 1 && first.startsWith("$tag ")) {
        val rest = first.substring(tag.length + 1)
        val space = rest.indexOf(' ')
        val status = if (space < 0) rest else rest.substring(0, space)
        val text = if (space < 0) "" else rest.substring(space + 1)
        return mapOf(
          "status" to status.uppercase(),
          "text" to text,
          "responses" to responses
        )
      }
      if (segments.size == 1 && first.startsWith("+")) {
        // The client never sends literals, so a continuation request means the
        // server misread the command. Bail out rather than hang.
        throw ImapError("ERR_IMAP_IO", "Unexpected continuation request from the server")
      }
      responses.add(segments)
    }
  }

  fun closeQuietly() {
    try {
      socket.close()
    } catch (_: IOException) {
    }
  }

  private fun readLine(): String {
    val buffer = ByteArrayOutputStream(256)
    while (true) {
      val b = input.read()
      if (b < 0) throw ImapError("ERR_IMAP_CLOSED", "The mail server closed the connection")
      if (b == '\n'.code) break
      buffer.write(b)
      if (buffer.size() > MAX_LINE_BYTES) {
        throw ImapError("ERR_IMAP_TOO_LARGE", "The server sent an overlong line")
      }
    }
    val bytes = buffer.toByteArray()
    val length = if (bytes.isNotEmpty() && bytes[bytes.size - 1] == '\r'.code.toByte()) {
      bytes.size - 1
    } else {
      bytes.size
    }
    return String(bytes, 0, length, Charsets.ISO_8859_1)
  }

  private fun readExactly(size: Int): String {
    val bytes = ByteArray(size)
    var offset = 0
    while (offset < size) {
      val read = input.read(bytes, offset, size - offset)
      if (read < 0) throw ImapError("ERR_IMAP_CLOSED", "The mail server closed the connection")
      offset += read
    }
    return String(bytes, Charsets.ISO_8859_1)
  }
}
