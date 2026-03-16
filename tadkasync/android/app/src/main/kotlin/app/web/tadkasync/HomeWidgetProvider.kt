package app.web.tadkasync

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.SharedPreferences
import android.widget.RemoteViews
import es.antonborri.home_widget.HomeWidgetLaunchIntent
import es.antonborri.home_widget.HomeWidgetProvider

class HomeWidgetProvider : HomeWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
        widgetData: SharedPreferences,
    ) {
        for (widgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.home_widget)
            val lunch = widgetData.getString("plan_lunch", "--")
            val dinner = widgetData.getString("plan_dinner", "--")
            val shopping = widgetData.getString("shopping_preview", "No items")

            views.setTextViewText(R.id.plan_lunch, "Lunch: $lunch")
            views.setTextViewText(R.id.plan_dinner, "Dinner: $dinner")
            views.setTextViewText(R.id.shopping_preview, "Groceries: $shopping")

            val pendingIntent = HomeWidgetLaunchIntent.getActivity(context, MainActivity::class.java)
            views.setOnClickPendingIntent(R.id.widget_button, pendingIntent)

            appWidgetManager.updateAppWidget(widgetId, views)
        }
    }
}
