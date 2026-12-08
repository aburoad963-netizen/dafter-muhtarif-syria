package com.mhtrfsyria.daftar;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ReminderReceiver extends BroadcastReceiver {
    public static final String ACTION_REMINDER = "com.mhtrfsyria.daftar.ACTION_REMINDER";
    public static final String EXTRA_REQUEST_CODE = "request_code";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_BODY = "body";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || "android.intent.action.QUICKBOOT_POWERON".equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            ReminderScheduler.rescheduleAll(context);
            return;
        }
        if (ACTION_REMINDER.equals(action)) {
            ReminderScheduler.showNotification(
                    context,
                    intent.getIntExtra(EXTRA_REQUEST_CODE, 0),
                    intent.getStringExtra(EXTRA_TITLE),
                    intent.getStringExtra(EXTRA_BODY)
            );
        }
    }
}
