plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Firebase is switched on automatically when app/google-services.json is present.
// Without it the app runs in Demo mode with sample data stored on the phone only.
val hasFirebaseConfig = file("google-services.json").exists()
if (hasFirebaseConfig) {
    apply(plugin = "com.google.gms.google-services")
}

// The department's name, address, phone, email and hours: config/department.json (keys starting with "_" are notes).
@Suppress("UNCHECKED_CAST")
val departmentInfo: Map<String, String> = (groovy.json.JsonSlurper().parse(rootProject.file("config/department.json")) as Map<String, Any?>)
    .filterKeys { !it.startsWith("_") }
    .mapValues { (_, v) -> v?.toString().orEmpty() }

android {
    namespace = "com.nmconnect"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.nmconnect"
        minSdk = 26
        targetSdk = 35
        // CI passes its run number so every published build is a newer version.
        versionCode = (System.getenv("VERSION_CODE") ?: "1").toInt()
        versionName = "0.2." + (System.getenv("VERSION_CODE") ?: "0")
        buildConfigField("boolean", "USE_FIREBASE", hasFirebaseConfig.toString())
        // Patients sign in with email for now. Set to true to switch the patient app to
        // mobile number + SMS code (needs the Phone provider and Blaze plan, see docs/FIREBASE_SETUP.md).
        buildConfigField("boolean", "PATIENT_PHONE_LOGIN", "false")
        // Department contact details live in one file, config/department.json, shared with the iPhone web app.
        for ((key, value) in departmentInfo) {
            buildConfigField("String", "DEPT_" + key.uppercase(), "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\"")
        }
    }

    // One codebase, two apps:
    //   patient -> "NMConnect", given to patients (QR code / download link). Patient login only.
    //   staff   -> "NMConnect Staff", installed on department phones. Staff login only.
    flavorDimensions += "audience"
    productFlavors {
        create("patient") {
            dimension = "audience"
            buildConfigField("String", "AUDIENCE", "\"PATIENT\"")
            resValue("string", "app_name", "NMConnect")
        }
        create("staff") {
            dimension = "audience"
            applicationIdSuffix = ".staff"
            buildConfigField("String", "AUDIENCE", "\"STAFF\"")
            resValue("string", "app_name", "NMConnect Staff")
        }
    }

    // Release signing comes from GitHub secrets (see docs/DISTRIBUTION.md). The same key must be
    // used for every release, otherwise phones refuse to install updates over the old version.
    val keystorePath = System.getenv("SIGNING_KEYSTORE_PATH")
    signingConfigs {
        if (keystorePath != null) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("SIGNING_STORE_PASSWORD")
                keyAlias = System.getenv("SIGNING_KEY_ALIAS")
                keyPassword = System.getenv("SIGNING_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            if (keystorePath != null) signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    lint {
        // Don't block publishing on lint warnings; CI still reports them.
        checkReleaseBuilds = false
    }
    testOptions {
        unitTests {
            // Robolectric screenshot tests (app/src/test/.../shots) need the app's resources.
            isIncludeAndroidResources = true
            all { it.systemProperty("roborazzi.test.record", "true") }
        }
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.navigation:navigation-compose:2.8.5")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")

    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    // "Continue with Google" for patients (Android Credential Manager).
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")

    debugImplementation("androidx.compose.ui:ui-tooling")

    testImplementation("junit:junit:4.13.2")
    // Screenshots of the staff screens without a phone (CI job "Staff screen pictures").
    testImplementation(composeBom)
    testImplementation("androidx.compose.ui:ui-test-junit4")
    testImplementation("org.robolectric:robolectric:4.14.1")
    testImplementation("io.github.takahirom.roborazzi:roborazzi:1.36.0")
    testImplementation("io.github.takahirom.roborazzi:roborazzi-compose:1.36.0")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
