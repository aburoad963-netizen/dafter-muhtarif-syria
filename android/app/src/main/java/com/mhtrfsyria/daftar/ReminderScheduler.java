package com.mhtrfsyria.daftar;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

public final class ReminderScheduler {
    private static final String PREFS = "dm_reminders";
    private static final String CHANNEL_ID = "account_reminders";
    private static final int FIRST_REQUEST_CODE = 10000;

    private ReminderScheduler() {
    }

    public static void sync(Context context, String json) {
        cancelAll(context);
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONObject scheduledIds = new JSONObject();
        int nextRequestCode = Math.max(prefs.getInt("next_request_code", FIRST_REQUEST_CODE), FIRST_REQUEST_CODE);
        long now = System.currentTimeMillis();
        try {
            JSONArray reminders = new JSONArray(json == null ? "[]" : json);
            for (int i = 0; i < reminders.length(); i++) {
                JSONObject reminder = reminders.optJSONObject(i);
                if (reminder == null) continue;
                String id = reminder.optString("id", "").trim();
                long triggerAt = reminder.optLong("triggerAt", 0L);
                if (id.isEmpty() || triggerAt <= now) continue;
                int requestCode = nextRequestCode++;
                schedule(context, requestCode, triggerAt,
                        reminder.optString("title", "تذكير جديد"),
                        reminder.optString("body", ""));
                scheduledIds.put(id, requestCode);
            }
        } catch (Exception ignored) {
        }
        prefs.edit()
                .putString("scheduled_ids", scheduledIds.toString())
                .putString("reminders_json", json == null ? "[]" : json)
                .putInt("next_request_code", nextRequestCode)
                .apply();
    }

    public static void rescheduleAll(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        sync(context, prefs.getString("reminders_json", "[]"));
    }

    private static void cancelAll(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        try {
            JSONObject ids = new JSONObject(prefs.getString("scheduled_ids", "{}"));
            JSONArray codes = ids.names();
            if (codes != null && alarmManager != null) {
                for (int i = 0; i < codes.length(); i++) {
                    int requestCode = ids.optInt(codes.optString(i), 0);
                    if (requestCode > 0) {
                        PendingIntent pendingIntent = reminderPendingIntent(context, requestCode, "", "");
                        alarmManager.cancel(pendingIntent);
                        pendingIntent.cancel();
                    }
                }
            }
        } catch (Exception ignored) {
        }
        prefs.edit().remove("scheduled_ids").apply();
    }

    private static void schedule(Context context, int requestCode, long triggerAt, String title, String body) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;
        PendingIntent pendingIntent = reminderPendingIntent(context, requestCode, title, body);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && alarmManager.canScheduleExactAlarms()) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
            }
        } catch (SecurityException ignored) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent);
        }
    }

    private static PendingIntent reminderPendingIntent(Context context, int requestCode, String title, String body) {
        Intent intent = new Intent(context, ReminderReceiver.class)
                .setAction(ReminderReceiver.ACTION_REMINDER)
                .putExtra(ReminderReceiver.EXTRA_REQUEST_CODE, requestCode)
                .putExtra(ReminderReceiver.EXTRA_TITLE, title)
                .putExtra(ReminderReceiver.EXTRA_BODY, body);
        return PendingIntent.getBroadcast(context, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static void showNotification(Context context, int requestCode, String title, String body) {
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "تذكيرات الحسابات",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("تنبيهات مواعيد الدفعات والتذكيرات");
            channel.enableVibration(true);
            manager.createNotificationChannel(channel);
        }

        Intent openIntent = new Intent(context, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(context, requestCode, openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title == null || title.trim().isEmpty() ? "تذكير جديد" : title)
                .setContentText(body == null || body.trim().isEmpty() ? "حان موعد التذكير" : body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body == null ? "" : body))
                .setContentIntent(contentIntent)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_ALL);
        try {
            manager.notify(requestCode, builder.build());
        } catch (SecurityException ignored) {
        }
    }
}
