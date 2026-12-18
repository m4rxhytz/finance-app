# Keep Capacitor core, annotations, and custom Finance plugins safe under R8
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.annotation.PluginMethod <methods>;
}
-keep class com.getcapacitor.** { *; }
-keep class com.finanzasve.app.** { *; }
-keep class org.apache.cordova.** { *; }
-keep class androidx.core.content.FileProvider { *; }
-keep class androidx.webkit.** { *; }
-keep class * extends androidx.work.Worker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keepattributes *Annotation*
-keepattributes Signature
-dontwarn org.apache.cordova.**
-dontwarn com.getcapacitor.**
