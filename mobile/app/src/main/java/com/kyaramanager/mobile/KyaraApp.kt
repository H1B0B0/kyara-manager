package com.kyaramanager.mobile

import android.app.Application

class KyaraApp : Application() {
    lateinit var runtime: KyaraRuntime
        private set

    override fun onCreate() {
        super.onCreate()
        runtime = KyaraRuntime(applicationContext)
    }
}
