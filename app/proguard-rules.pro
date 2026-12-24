# Preserve JavaScript interface methods if minification is enabled in release builds.
-keepattributes *Annotation*
-keepclassmembers class com.losttemple.legends.** {
    @android.webkit.JavascriptInterface <methods>;
}
