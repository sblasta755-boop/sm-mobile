package za.co.soma360.wear

import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/** The server refused with a status; `message` is what it said, short enough to show on the wrist. */
class ApiException(val status: Int, message: String) : Exception(message)

data class LinkCode(val id: String, val secret: String, val code: String)
data class Waiting(val kind: String, val count: Int)
data class Table(val sessionId: String, val name: String, val risk: String, val reason: String?, val waiting: List<Waiting>)
data class Unclaimed(val locationId: String, val name: String, val respondingBy: String?, val mine: Boolean)
data class Ready(val id: String, val table: String, val orderNumber: Int, val station: String)
data class Feed(val userName: String, val clockedIn: Boolean, val tables: List<Table>, val unclaimed: List<Unclaimed>, val ready: List<Ready>)

/** The /wearables endpoints (backend app/api/v1/wearables.py). */
object Api {
    suspend fun startLink(name: String): LinkCode {
        val json = call("POST", "/wearables/link", body = JSONObject().put("name", name))
        return LinkCode(json.getString("id"), json.getString("secret"), json.getString("code"))
    }

    /** The token once the code has been typed into the person's app, null while still waiting. */
    suspend fun collect(link: LinkCode): String? {
        val json = call("POST", "/wearables/link/${link.id}/collect", headers = mapOf("X-Link-Secret" to link.secret))
        return if (json.getString("status") == "linked") json.getString("token") else null
    }

    suspend fun feed(token: String): Feed {
        val json = call("GET", "/wearables/feed", token)
        return Feed(
            userName = json.getString("userName"),
            clockedIn = json.getBoolean("clockedIn"),
            tables = json.getJSONArray("tables").map { t ->
                Table(
                    t.getString("sessionId"), t.getString("name"), t.getString("riskLevel"), t.text("reason"),
                    t.getJSONArray("waiting").map { Waiting(it.getString("kind"), it.getInt("count")) },
                )
            },
            unclaimed = json.getJSONArray("waiting").map {
                Unclaimed(it.getString("locationId"), it.getString("name"), it.text("respondingByName"), it.getBoolean("mine"))
            },
            ready = json.getJSONArray("ready").map {
                Ready(it.getString("id"), it.getString("table"), it.getInt("orderNumber"), it.getString("station"))
            },
        )
    }

    suspend fun action(token: String, action: String, sessionId: String? = null, locationId: String? = null, kind: String? = null): String {
        val body = JSONObject().put("action", action)
        sessionId?.let { body.put("sessionId", it) }
        locationId?.let { body.put("locationId", it) }
        kind?.let { body.put("kind", it) }
        return call("POST", "/wearables/actions", token, body).getString("message")
    }

    suspend fun assist(token: String): String = call("POST", "/wearables/assist", token).getString("message")

    suspend fun unlink(token: String) {
        call("POST", "/wearables/unlink", token)
    }

    private fun <T> JSONArray.map(transform: (JSONObject) -> T): List<T> = (0 until length()).map { transform(getJSONObject(it)) }

    private fun JSONObject.text(key: String): String? = if (isNull(key)) null else getString(key)

    private suspend fun call(
        method: String,
        path: String,
        token: String? = null,
        body: JSONObject? = null,
        headers: Map<String, String> = emptyMap(),
    ): JSONObject = withContext(Dispatchers.IO) {
        val connection = URL(BuildConfig.API_BASE_URL + path).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = 8000
            connection.readTimeout = 8000
            connection.setRequestProperty("Accept", "application/json")
            token?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
            headers.forEach { (key, value) -> connection.setRequestProperty(key, value) }
            if (method == "POST") {
                connection.setRequestProperty("Content-Type", "application/json")
                connection.doOutput = true
                connection.outputStream.use { it.write((body ?: JSONObject()).toString().toByteArray()) }
            }
            val status = connection.responseCode
            val stream = if (status < 400) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (status >= 400) {
                val detail = runCatching { JSONObject(text).getJSONObject("detail").getString("message") }.getOrNull()
                throw ApiException(status, detail ?: "Server said no ($status)")
            }
            JSONObject(text)
        } finally {
            connection.disconnect()
        }
    }
}
