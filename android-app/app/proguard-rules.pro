# Keep Kotlinx Serialization models and Solana Mobile classes intact under R8
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt

-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class app.actake.mobile.data.**$$serializer { *; }
-keepclassmembers class app.actake.mobile.data.** {
    *** Companion;
}
-keepclasseswithmembers class app.actake.mobile.data.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# Solana Mobile Wallet Adapter & Funkatronics
-keep class com.solana.mobilewalletadapter.** { *; }
-keep class com.solana.publickey.** { *; }
-keep class com.solana.transaction.** { *; }
-keep class com.funkatronics.** { *; }

# osmdroid native map tile caching
-keep class org.osmdroid.** { *; }
-dontwarn org.osmdroid.**
