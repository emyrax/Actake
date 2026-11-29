package app.actake.mobile.alarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import app.actake.mobile.data.LocalStakeCommitment
import java.util.Calendar

object HabitAlarmScheduler {
    const val EXTRA_POOL_ID = "extra_alarm_pool_id"
    const val EXTRA_HABIT_TITLE = "extra_alarm_habit_title"

    fun scheduleCommitmentAlarm(context: Context, commitment: LocalStakeCommitment) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val triggerAtMillis = computeNextTriggerMillis(commitment.alarmHour, commitment.alarmMinute)

        val intent = Intent(context, HabitAlarmReceiver::class.java).apply {
            putExtra(EXTRA_POOL_ID, commitment.id)
            putExtra(EXTRA_HABIT_TITLE, commitment.title)
        }
        val requestCode = commitment.id.hashCode()
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        runCatching {
            val info = AlarmManager.AlarmClockInfo(triggerAtMillis, pendingIntent)
            alarmManager.setAlarmClock(info, pendingIntent)
        }.onFailure {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
        }
    }

    private fun computeNextTriggerMillis(hour: Int, minute: Int): Long {
        val now = Calendar.getInstance()
        val target = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour.coerceIn(0, 23))
            set(Calendar.MINUTE, minute.coerceIn(0, 59))
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        if (target.timeInMillis <= now.timeInMillis) {
            target.add(Calendar.DAY_OF_YEAR, 1)
        }
        return target.timeInMillis
    }
}

/**
 * Persistent native alarm audio + haptic controller that refuses to stay silent
 * until live CameraX AI proof passes verification.
 */
object AlarmToneController {
    private var mediaPlayer: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private var active: Boolean = false

    fun isRinging(): Boolean = active

    fun start(context: Context) {
        if (active) return
        active = true
        val appCtx = context.applicationContext

        runCatching {
            val alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            mediaPlayer = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                setDataSource(appCtx, alarmUri)
                isLooping = true
                prepare()
                start()
            }
        }

        runCatching {
            vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = appCtx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vm.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                appCtx.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            val pattern = longArrayOf(0L, 450L, 250L, 450L, 600L)
            vibrator?.vibrate(VibrationEffect.createWaveform(pattern, 0))
        }
    }

    fun stop() {
        active = false
        runCatching {
            mediaPlayer?.stop()
            mediaPlayer?.release()
        }
        mediaPlayer = null
        runCatching { vibrator?.cancel() }
        vibrator = null
    }
}
