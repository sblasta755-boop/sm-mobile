package za.co.soma360.wear

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.material.Chip
import androidx.wear.compose.material.ChipDefaults
import androidx.wear.compose.material.CircularProgressIndicator
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.Text
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val REFRESH_MS = 15_000L
private const val LINK_POLL_MS = 3_000L
private val Warning = Color(0xFFFFB74D)

private val KIND_LABELS = mapOf(
    "assistance" to "Needs help",
    "bill" to "Wants the bill",
    "complaint" to "Complaint",
    "menu" to "Wants the menu",
)

@Composable
fun App(store: TokenStore, deviceName: String, keepOn: (Boolean) -> Unit) {
    var token by remember { mutableStateOf(store.read()) }
    MaterialTheme {
        val current = token
        if (current == null) {
            DisposableEffect(Unit) {
                keepOn(true)
                onDispose { keepOn(false) }
            }
            LinkScreen(deviceName) {
                store.write(it)
                token = it
            }
        } else {
            HomeScreen(current) {
                store.clear()
                token = null
            }
        }
    }
}

@Composable
private fun LinkScreen(deviceName: String, onLinked: (String) -> Unit) {
    var code by remember { mutableStateOf<LinkCode?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        while (true) {
            try {
                val link = code ?: Api.startLink(deviceName).also { code = it }
                val token = Api.collect(link)
                problem = null
                if (token != null) {
                    onLinked(token)
                    return@LaunchedEffect
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                // An expired code gets a fresh one; anything else is shown and retried.
                if (e.status == 404) code = null else problem = e.message
            } catch (e: Exception) {
                problem = "No connection"
            }
            delay(LINK_POLL_MS)
        }
    }

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        val shown = code
        if (shown == null) {
            CircularProgressIndicator()
        } else {
            Text("Type this in the app", fontSize = 12.sp, textAlign = TextAlign.Center)
            Text(shown.code, fontSize = 32.sp, fontWeight = FontWeight.Bold)
            Text("Notification settings, Smart watch", fontSize = 11.sp, textAlign = TextAlign.Center)
        }
        problem?.let { Text(it, fontSize = 11.sp, color = Warning, textAlign = TextAlign.Center) }
    }
}

@Composable
private fun HomeScreen(token: String, onSignedOut: () -> Unit) {
    var feed by remember { mutableStateOf<Feed?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    // "Need help" and "Unlink" ask for a second tap, so a sleeve cannot press them.
    var armed by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val owner = LocalLifecycleOwner.current

    suspend fun refresh() {
        try {
            feed = Api.feed(token)
        } catch (e: CancellationException) {
            throw e
        } catch (e: ApiException) {
            if (e.status == 401) onSignedOut() else notice = e.message
        } catch (e: Exception) {
            notice = "No connection"
        }
    }

    // Only while the app is in front: no background polling to drain the battery.
    LaunchedEffect(owner) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                refresh()
                delay(REFRESH_MS)
            }
        }
    }

    // One action at a time: every button is off until the server has answered.
    fun send(work: suspend () -> String?) {
        if (busy) return
        busy = true
        armed = null
        scope.launch {
            try {
                notice = work()
                refresh()
            } catch (e: CancellationException) {
                throw e
            } catch (e: ApiException) {
                if (e.status == 401) onSignedOut() else notice = e.message
            } catch (e: Exception) {
                notice = "Not sent. Try again."
            } finally {
                busy = false
            }
        }
    }

    val data = feed
    ScalingLazyColumn(modifier = Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        item { Heading(data?.userName ?: "Loading") }
        if (busy || data == null) item { CircularProgressIndicator() }
        notice?.let { item { Note(it, Warning) } }
        if (data != null) {
            if (!data.clockedIn) item { Note("Not clocked in. Clock in on your phone.", Warning) }

            val asking = data.tables.flatMap { table -> table.waiting.map { table to it } }
            val open = data.unclaimed
            if (asking.isEmpty() && open.isEmpty()) item { Note("No one is waiting") }
            asking.forEach { (table, ask) ->
                item {
                    val times = if (ask.count > 1) " x${ask.count}" else ""
                    Heading("${table.name}: ${KIND_LABELS[ask.kind] ?: ask.kind}$times")
                }
                item { Action("On my way", !busy) { send { Api.action(token, "on_my_way", sessionId = table.sessionId, kind = ask.kind) } } }
                item { Action("Done", !busy, primary = false) { send { Api.action(token, "done", sessionId = table.sessionId, kind = ask.kind) } } }
            }
            open.forEach { table ->
                item { Heading("${table.name}: no waiter") }
                if (table.respondingBy == null) {
                    item { Action("I'm going", !busy) { send { Api.action(token, "going", locationId = table.locationId) } } }
                } else {
                    item { Note(if (table.mine) "You are going. Scan its QR." else "${table.respondingBy} is going") }
                }
            }

            if (data.ready.isNotEmpty()) {
                item { Heading("Ready to collect") }
                data.ready.forEach { item(key = it.id) { Note("${it.table}: order ${it.orderNumber}, ${it.station}") } }
            }

            val quiet = data.tables.filter { it.risk != "ok" && it.waiting.isEmpty() }
            quiet.forEach { table ->
                item { Heading("${table.name}: check on it") }
                table.reason?.let { item { Note(it) } }
                item { Action("Attended", !busy) { send { Api.action(token, "attended", sessionId = table.sessionId) } } }
            }
            item { Note("${data.tables.size} open table${if (data.tables.size == 1) "" else "s"}") }

            item {
                Action(if (armed == "help") "Tap again to call" else "Need help", !busy, primary = armed == "help") {
                    if (armed == "help") send { Api.assist(token) } else armed = "help"
                }
            }
            item {
                Action(if (armed == "unlink") "Tap again to unlink" else "Unlink watch", !busy, primary = false) {
                    if (armed == "unlink") {
                        send {
                            Api.unlink(token)
                            onSignedOut()
                            null
                        }
                    } else {
                        armed = "unlink"
                    }
                }
            }
        }
    }
}

@Composable
private fun Heading(text: String) {
    Text(text, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
}

@Composable
private fun Note(text: String, color: Color = Color.LightGray) {
    Text(text, modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp), fontSize = 12.sp, color = color, textAlign = TextAlign.Center)
}

@Composable
private fun Action(label: String, enabled: Boolean, primary: Boolean = true, onClick: () -> Unit) {
    Chip(
        label = { Text(label, modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center) },
        onClick = onClick,
        enabled = enabled,
        colors = if (primary) ChipDefaults.primaryChipColors() else ChipDefaults.secondaryChipColors(),
        modifier = Modifier.fillMaxWidth(),
    )
}
