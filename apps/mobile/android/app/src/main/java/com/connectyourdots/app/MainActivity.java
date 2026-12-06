package com.connectyourdots.app;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(XhsReaderPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
