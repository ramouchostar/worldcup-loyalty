package be.boosteats.cuisine

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.TypedValue
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.TextView
import java.util.UUID

/**
 * ADR 0114, première tranche : une application d'ESSAI. Elle liste les appareils Bluetooth déjà liés à la tablette, imprime le
 * ticket d'essai sur celui qu'on choisit, puis relâche la liaison (pour laisser l'imprimante aux autres applications).
 * Ni compte, ni commande, ni réseau : le but est de savoir si Uber, Deliveroo et Takeaway impriment toujours juste après.
 */
@SuppressLint("MissingPermission")
class MainActivity : Activity() {
    private val spp: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    private lateinit var devices: RadioGroup
    private lateinit var status: TextView
    private val prefs by lazy { getSharedPreferences("cuisine", Context.MODE_PRIVATE) }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(24), dp(24), dp(24))
        }
        root.addView(TextView(this).apply {
            text = "Boosteats Cuisine"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
            setTypeface(typeface, Typeface.BOLD)
        })
        root.addView(TextView(this).apply {
            text = "Version d'essai. Choisis l'imprimante parmi les appareils Bluetooth déjà liés à cette tablette."
            setPadding(0, dp(8), 0, dp(16))
        })
        devices = RadioGroup(this).apply {
            setOnCheckedChangeListener { group, id ->
                val mac = group.findViewById<RadioButton>(id)?.tag as? String
                prefs.edit().putString("mac", mac).apply()
            }
        }
        root.addView(devices)
        root.addView(Button(this).apply {
            text = "Actualiser la liste"
            setOnClickListener { refreshDevices() }
        })
        root.addView(Button(this).apply {
            text = "Imprimer un ticket d'essai"
            setOnClickListener { printTest(1) }
        })
        root.addView(Button(this).apply {
            text = "Imprimer 3 tickets à la suite"
            setOnClickListener { printTest(3) }
        })
        status = TextView(this).apply {
            setPadding(0, dp(16), 0, 0)
            typeface = Typeface.MONOSPACE
        }
        root.addView(status)
        setContentView(ScrollView(this).apply { addView(root) })
        ensurePermission()
    }

    private fun say(message: String, append: Boolean = false) {
        status.text = if (append && status.text.isNotEmpty()) "${status.text}\n$message" else message
    }

    private fun ensurePermission() {
        if (Build.VERSION.SDK_INT >= 31 &&
            checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
        ) {
            say("Android va demander l'autorisation « appareils à proximité » : elle sert à parler à l'imprimante.")
            requestPermissions(arrayOf(Manifest.permission.BLUETOOTH_CONNECT), 1)
        } else {
            refreshDevices()
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            refreshDevices()
        } else {
            say("Sans l'autorisation « appareils à proximité », l'application ne peut pas parler à l'imprimante.")
        }
    }

    private fun adapter(): BluetoothAdapter? =
        (getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

    private fun refreshDevices() {
        val adapter = adapter()
        if (adapter == null) {
            say("Cet appareil n'a pas de Bluetooth.")
            return
        }
        val bonded = try {
            adapter.bondedDevices.toList()
        } catch (e: SecurityException) {
            say("Autorisation Bluetooth refusée.")
            return
        }
        val saved = prefs.getString("mac", null)
        devices.removeAllViews()
        for (d in bonded.sortedBy { it.name ?: "" }) {
            devices.addView(RadioButton(this).apply {
                id = View.generateViewId()
                text = "${d.name ?: "(sans nom)"}  ${d.address}"
                tag = d.address
                isChecked = d.address == saved
            })
        }
        say(if (bonded.isEmpty()) "Aucun appareil Bluetooth lié. Lie d'abord l'imprimante dans les réglages Bluetooth d'Android." else "${bonded.size} appareil(s) lié(s).")
    }

    private fun printTest(times: Int) {
        val mac = prefs.getString("mac", null)
        val adapter = adapter()
        if (mac == null || adapter == null) {
            say("Choisis d'abord l'imprimante dans la liste.")
            return
        }
        say("Envoi…")
        Thread {
            for (i in 1..times) {
                val started = SystemClock.elapsedRealtime()
                val result = try {
                    send(adapter, mac)
                    "Ticket $i envoyé en ${SystemClock.elapsedRealtime() - started} ms, liaison relâchée."
                } catch (e: Exception) {
                    "Ticket $i : ÉCHEC. ${e.javaClass.simpleName} ${e.message ?: ""}"
                }
                runOnUiThread { say(result, append = true) }
                if (result.contains("ÉCHEC")) break
                if (i < times) Thread.sleep(2000)
            }
        }.start()
    }

    /** Se lie à l'imprimante, écrit les octets, attend qu'ils partent, puis ferme : l'imprimante est de nouveau libre. */
    private fun send(adapter: BluetoothAdapter, mac: String) {
        val device = adapter.getRemoteDevice(mac)
        adapter.cancelDiscovery()
        val socket = device.createRfcommSocketToServiceRecord(spp)
        try {
            socket.connect()
            socket.outputStream.write(TestTicket.bytes())
            socket.outputStream.flush()
            Thread.sleep(1500)
        } finally {
            try {
                socket.close()
            } catch (_: Exception) {
            }
        }
    }
}
