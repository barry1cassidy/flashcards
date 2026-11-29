package com.zipconvo.app;

import android.Manifest;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "ListenPlayback",
    permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications")
    }
)
public class ListenPlaybackPlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "startAfterPermission");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void startAfterPermission(PluginCall call) {
        begin(call);
    }

    @PluginMethod
    public void expectOwnAudio(PluginCall call) {
        ListenPlaybackService.expectOwnAudio();
        call.resolve();
    }

    @PluginMethod
    public void setKeepAlive(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void speakText(PluginCall call) {
        String text = call.getString("text", "");
        String lang = call.getString("lang", "en-US");
        float rate = call.getData() == null ? 1f : (float) call.getData().optDouble("rate", 1);
        whenReady(call, service -> service.outputSpeak(text, lang, rate, error -> finishLine(call, error)));
    }

    @PluginMethod
    public void playClip(PluginCall call) {
        byte[] audio;
        try {
            audio = Base64.decode(call.getString("audio", ""), Base64.DEFAULT);
        } catch (Exception error) {
            finishLine(call, "unsupported");
            return;
        }
        float rate = call.getData() == null ? 1f : (float) call.getData().optDouble("rate", 1);
        whenReady(call, service -> service.outputPlay(audio, rate, error -> finishLine(call, error)));
    }

    @PluginMethod
    public void playScript(PluginCall call) {
        JSONArray rows = call.getData() == null ? null : call.getData().optJSONArray("lines");
        if (rows == null) {
            finishLine(call, "failed");
            return;
        }
        java.util.ArrayList<ListenOutput.ScriptCue> cues = new java.util.ArrayList<>();
        try {
            for (int index = 0; index < rows.length(); index++) {
                JSONObject item = rows.getJSONObject(index);
                ListenOutput.ScriptCue cue = new ListenOutput.ScriptCue();
                cue.text = item.optString("text", "");
                cue.lang = item.optString("lang", "en-US");
                cue.phase = item.optString("phase", "question");
                cue.shown = item.optString("line", cue.text);
                cue.prompt = item.optString("prompt", "");
                cue.rate = (float) item.optDouble("rate", 1);
                cue.gapMs = item.optInt("gapMs", 0);
                cue.cardIndex = item.optInt("cardIndex", 0);
                cue.forceFail = item.optBoolean("unsupported", false);
                String audio = item.optString("audio", "");
                if (!audio.isEmpty()) {
                    cue.audio = Base64.decode(audio, Base64.DEFAULT);
                }
                cues.add(cue);
            }
        } catch (Exception error) {
            finishLine(call, "failed");
            return;
        }
        int start = call.getInt("start", 0);
        boolean loop = Boolean.TRUE.equals(call.getBoolean("loop", false));
        whenReady(call, service -> service.playScript(cues, start, loop, new ListenOutput.ScriptListener() {
            @Override
            public void onLine(ListenOutput.ScriptCue cue, boolean unsupported) {
                JSObject data = new JSObject();
                data.put("action", unsupported ? "unsupported" : "line");
                data.put("cardIndex", cue.cardIndex);
                data.put("phase", cue.phase);
                data.put("line", cue.shown);
                data.put("prompt", cue.prompt);
                notifyListeners("action", data);
            }

            @Override
            public void onDone(String error) {
                finishLine(call, error);
            }
        }));
    }

    @PluginMethod
    public void skip(PluginCall call) {
        ListenPlaybackService service = ListenPlaybackService.current();
        if (service != null) {
            service.scriptSkip(call.getInt("delta", 1));
        }
        call.resolve();
    }

    @PluginMethod
    public void replay(PluginCall call) {
        ListenPlaybackService service = ListenPlaybackService.current();
        if (service != null) {
            service.scriptReplay();
        }
        call.resolve();
    }

    @PluginMethod
    public void restart(PluginCall call) {
        ListenPlaybackService service = ListenPlaybackService.current();
        if (service != null) {
            service.scriptRestart();
        }
        call.resolve();
    }

    @PluginMethod
    public void cancelLine(PluginCall call) {
        ListenPlaybackService service = ListenPlaybackService.current();
        if (service != null) {
            service.outputCancel();
        }
        call.resolve();
    }

    @PluginMethod
    public void update(PluginCall call) {
        ListenPlaybackService.update(
            call.getString("title", "ZipCONVO"),
            call.getString("artist", ""),
            Boolean.TRUE.equals(call.getBoolean("paused", false))
        );
        if (call.getData() != null && call.getData().has("sleepAt")) {
            ListenPlaybackService.armSleep(call.getData().optLong("sleepAt", 0));
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        ListenPlaybackService.stop(getContext());
        call.resolve();
    }

    void notifyAction(String action) {
        JSObject data = new JSObject();
        data.put("action", action);
        notifyListeners("action", data);
    }

    private void finishLine(PluginCall call, String error) {
        if (error == null || error.isEmpty()) {
            call.resolve();
            return;
        }
        JSObject data = new JSObject();
        data.put("error", error);
        call.resolve(data);
    }

    private void whenReady(PluginCall call, java.util.function.Consumer<ListenPlaybackService> action) {
        Handler handler = new Handler(Looper.getMainLooper());
        int[] tries = new int[] {0};
        Runnable[] attempt = new Runnable[1];
        attempt[0] = () -> {
            ListenPlaybackService service = ListenPlaybackService.current();
            if (service != null) {
                action.accept(service);
                return;
            }
            if (tries[0]++ > 25) {
                finishLine(call, "failed");
                return;
            }
            handler.postDelayed(attempt[0], 40);
        };
        handler.post(attempt[0]);
    }

    private void begin(PluginCall call) {
        long sleepAt = call.getData() != null && call.getData().has("sleepAt")
            ? call.getData().optLong("sleepAt", 0)
            : 0;
        ListenPlaybackService.start(
            getContext(),
            this,
            call.getString("title", "ZipCONVO"),
            call.getString("artist", ""),
            sleepAt
        );
        call.resolve();
    }
}
