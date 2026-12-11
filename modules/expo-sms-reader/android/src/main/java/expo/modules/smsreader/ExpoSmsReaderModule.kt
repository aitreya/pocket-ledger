package expo.modules.smsreader

import android.provider.Telephony
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reads financial SMS from the device inbox. Phase 2 uses the pull entry point
 * (`getMessagesSince`) called on app foreground. READ_SMS must be granted before
 * calling — otherwise the content query throws a SecurityException that surfaces
 * as a rejected promise on the JS side.
 */
class ExpoSmsReaderModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ExpoSmsReader")

    AsyncFunction("getMessagesSince") { since: Double ->
      val context = appContext.reactContext
        ?: return@AsyncFunction emptyList<Map<String, Any?>>()

      val projection = arrayOf(
        Telephony.Sms.ADDRESS,
        Telephony.Sms.BODY,
        Telephony.Sms.DATE
      )
      val selection = "${Telephony.Sms.DATE} > ?"
      val selectionArgs = arrayOf(since.toLong().toString())
      val sortOrder = "${Telephony.Sms.DATE} ASC"

      val results = mutableListOf<Map<String, Any?>>()
      context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        projection,
        selection,
        selectionArgs,
        sortOrder
      )?.use { cursor ->
        val addressIdx = cursor.getColumnIndex(Telephony.Sms.ADDRESS)
        val bodyIdx = cursor.getColumnIndex(Telephony.Sms.BODY)
        val dateIdx = cursor.getColumnIndex(Telephony.Sms.DATE)
        while (cursor.moveToNext()) {
          results.add(
            mapOf(
              "address" to if (addressIdx >= 0) cursor.getString(addressIdx) else null,
              "body" to if (bodyIdx >= 0) cursor.getString(bodyIdx) else null,
              "date" to if (dateIdx >= 0) cursor.getLong(dateIdx).toDouble() else 0.0
            )
          )
        }
      }
      results
    }
  }
}
