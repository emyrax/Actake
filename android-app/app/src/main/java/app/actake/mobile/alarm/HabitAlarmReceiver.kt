package app.actake.mobile.alarm

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import app.actake.mobile.MainActivity

class HabitAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val poolId = intent.getStringExtra(HabitAlarmScheduler.EXTRA_POOL_ID) ?: return
        val habitTitle = intent.getStringExtra(HabitAlarmScheduler.EXTRA_HABIT_TITLE) ?: "Actake Habit Cutoff"

        AlarmToneController.start(context)

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Actake Habit Alarms",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "High-priority daily accountability alarms requiring live camera proof."
            enableVibration(true)
        }
        nm.createNotificationChannel(channel)

        val launchIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(HabitAlarmScheduler.EXTRA_POOL_ID, poolId)
            putExtra(HabitAlarmScheduler.EXTRA_HABIT_TITLE, habitTitle)
        }

        val fullScreenPending = PendingIntent.getActivity(
            context,
            poolId.hashCode(),
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("Beat the Alarm: $habitTitle")
            .setContentText("Tap now to capture live CameraX proof and protect your stake.")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setFullScreenIntent(fullScreenPending, true)
            .setContentIntent(fullScreenPending)
            .setOngoing(true)
            .setAutoCancel(true)
            .build()

        nm.notify(poolId.hashCode(), notification)
    }

    companion object {
        private const val CHANNEL_ID = "actake_habit_alarms_v1"
    }
}
