-keep class com.kyaramanager.mobile.webview.** { *; }
-keep class com.kyaramanager.mobile.core.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.google.zxing.** { *; }
-keep class com.journeyapps.barcodescanner.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
