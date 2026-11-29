package com.zipconvo.app;

import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import androidx.annotation.OptIn;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.PlaybackParameters;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.ExoPlayer;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.List;
import java.util.Locale;

/**
 * One player for a whole Listen session. Speech and the quiet gap tone are items
 * on this player, never two streams at once. The player stays in the playing
 * state between lines so the lock screen does not treat the session as idle.
 */
@OptIn(markerClass = UnstableApi.class)
final class ListenOutput {

    interface LineCallback {
        void onDone(String error);
    }

    /** One spoken step, plus the quiet gap that follows it, owned by this player. */
    static final class ScriptCue {
        String text = "";
        String lang = "en-US";
        String phase = "question";
        String shown = "";
        String prompt = "";
        float rate = 1f;
        int gapMs;
        int cardIndex;
        byte[] audio;
        boolean forceFail;
        File file;
        boolean ready;
        boolean failed;
    }

    interface ScriptListener {
        void onLine(ScriptCue cue, boolean unsupported);
        void onDone(String error);
    }

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private ExoPlayer player;
    private TextToSpeech tts;
    private boolean ttsReady;
    private boolean userPaused;
    private Runnable whenTtsReady;
    private boolean speaking;
    private File toneFile;
    private int token;
    private String activeUtterance = "";
    private LineCallback pending;
    private volatile boolean scriptMode;
    private boolean scriptLoop;
    private boolean synthBusy;
    private boolean waitingReady;
    private boolean gapArmed;
    private int cursor = -1;
    private int cursorBusy = -1;
    private int gapRemaining;
    private long gapDeadline;
    private long speechStartedAt;
    private List<ScriptCue> script = List.of();
    private ScriptListener scriptListener;
    private final Runnable speechWatch = new Runnable() {
        @Override
        public void run() {
            if (!speaking || player == null) {
                return;
            }
            noteSpeechEnded();
            if (speaking) {
                main.postDelayed(this, 80);
            }
        }
    };
    private final Runnable endGap = () -> {
        gapArmed = false;
        gapRemaining = 0;
        if (userPaused || !scriptMode) {
            return;
        }
        advanceScript();
    };

    ListenOutput(Context context) {
        this.context = context.getApplicationContext();
    }

    void start() {
        if (player != null) {
            if (!userPaused) {
                player.play();
            }
            return;
        }
        toneFile = writeTone();
        if (toneFile == null) {
            return;
        }
        player = new ExoPlayer.Builder(context).build();
        player.setAudioAttributes(
            new AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH)
                .build(),
            false
        );
        player.setWakeMode(C.WAKE_MODE_LOCAL);
        player.addListener(new Player.Listener() {
            @Override
            public void onMediaItemTransition(MediaItem mediaItem, int reason) {
                if (!speaking || player == null) {
                    return;
                }
                if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO && player.getCurrentMediaItemIndex() > 0) {
                    noteSpeechEnded();
                }
            }

            @Override
            public void onPlaybackStateChanged(int state) {
                if (speaking && state == Player.STATE_ENDED) {
                    noteSpeechEnded();
                }
            }

            @Override
            public void onPlayerError(PlaybackException error) {
                if (!speaking) {
                    holdGap();
                    return;
                }
                speaking = false;
                main.removeCallbacks(speechWatch);
                holdGap();
                if (scriptMode) {
                    onScriptSpeechEnded();
                    return;
                }
                finish("failed");
            }
        });
        tts = new TextToSpeech(context, status -> main.post(() -> {
            ttsReady = status == TextToSpeech.SUCCESS;
            if (ttsReady && whenTtsReady != null) {
                Runnable job = whenTtsReady;
                whenTtsReady = null;
                job.run();
            }
            if (ttsReady && tts != null) {
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {
                    }

                    @Override
                    public void onDone(String utteranceId) {
                        main.post(() -> {
                            if (!utteranceId.equals(activeUtterance)) {
                                return;
                            }
                            if (utteranceId.startsWith("script-")) {
                                finishSynth(true);
                                return;
                            }
                            File file = new File(context.getCacheDir(), "listen-tts.wav");
                            playFile(file, 1f);
                        });
                    }

                    @Override
                    public void onError(String utteranceId) {
                        main.post(() -> {
                            if (!utteranceId.equals(activeUtterance)) {
                                return;
                            }
                            if (utteranceId.startsWith("script-")) {
                                finishSynth(false);
                                return;
                            }
                            finish("unsupported");
                        });
                    }
                });
            }
        }));
        holdGap();
    }

    void setPaused(boolean paused) {
        userPaused = paused;
        main.post(() -> {
            if (player == null) {
                return;
            }
            if (paused) {
                if (gapArmed) {
                    gapRemaining = (int) Math.max(0, gapDeadline - SystemClock.uptimeMillis());
                    gapArmed = false;
                    main.removeCallbacks(endGap);
                }
                player.pause();
                return;
            }
            player.play();
            if (!scriptMode) {
                return;
            }
            if (gapRemaining > 0 && !speaking) {
                beginGap(gapRemaining);
                return;
            }
            if (waitingReady) {
                playCursor();
            }
        });
    }

    boolean scriptRunning() {
        return scriptMode;
    }

    void playScript(List<ScriptCue> cues, int start, boolean loop, ScriptListener listener) {
        main.post(() -> {
            abortScript("aborted");
            script = cues == null ? List.of() : cues;
            scriptLoop = loop;
            scriptListener = listener;
            scriptMode = true;
            synthBusy = false;
            waitingReady = false;
            cursor = Math.max(0, Math.min(start, Math.max(0, script.size() - 1)));
            if (player == null) {
                start();
            }
            if (script.isEmpty()) {
                abortScript(null);
                return;
            }
            if (player != null) {
                holdGap();
            }
            clearScriptFiles();
            pumpSynth();
            playCursor();
        });
    }

    void skipCard(int delta) {
        main.post(() -> {
            if (!scriptMode || script.isEmpty()) {
                return;
            }
            main.removeCallbacks(endGap);
            gapArmed = false;
            gapRemaining = 0;
            int target = delta < 0 ? previousCardStart() : nextCardStart();
            if (target < 0) {
                if (delta > 0 && scriptLoop && !script.isEmpty()) {
                    cursor = 0;
                    waitingReady = false;
                    playCursor();
                    return;
                }
                abortScript(null);
                return;
            }
            cursor = target;
            waitingReady = false;
            playCursor();
        });
    }

    void replayCard() {
        main.post(() -> {
            if (!scriptMode || script.isEmpty() || cursor < 0 || cursor >= script.size()) {
                return;
            }
            main.removeCallbacks(endGap);
            gapArmed = false;
            gapRemaining = 0;
            int card = script.get(cursor).cardIndex;
            int target = cursor;
            while (target > 0 && script.get(target - 1).cardIndex == card) {
                target -= 1;
            }
            cursor = target;
            waitingReady = false;
            playCursor();
        });
    }

    void restartScript() {
        main.post(() -> {
            if (!scriptMode || script.isEmpty()) {
                return;
            }
            main.removeCallbacks(endGap);
            gapArmed = false;
            gapRemaining = 0;
            cursor = 0;
            waitingReady = false;
            playCursor();
        });
    }

    void speakText(String text, String lang, float rate, LineCallback callback) {
        main.post(() -> {
            if (player == null) {
                start();
            }
            if (text == null || text.isBlank()) {
                callback.onDone(null);
                return;
            }
            if (!ttsReady || tts == null) {
                whenTtsReady = () -> speakText(text, lang, rate, callback);
                main.postDelayed(() -> {
                    if (whenTtsReady == null) {
                        return;
                    }
                    whenTtsReady = null;
                    callback.onDone("unsupported");
                }, 2500);
                return;
            }
            cancelLocked();
            pending = callback;
            Locale locale = Locale.forLanguageTag(lang == null ? "en-US" : lang.replace('_', '-'));
            int availability = tts.setLanguage(locale);
            if (availability == TextToSpeech.LANG_MISSING_DATA || availability == TextToSpeech.LANG_NOT_SUPPORTED) {
                pending = null;
                callback.onDone("unsupported");
                return;
            }
            float speed = rate > 0f ? rate : 1f;
            tts.setSpeechRate(speed);
            int mine = ++token;
            activeUtterance = "line-" + mine;
            File file = new File(context.getCacheDir(), "listen-tts.wav");
            int queued = tts.synthesizeToFile(text, null, file, activeUtterance);
            if (queued != TextToSpeech.SUCCESS) {
                activeUtterance = "";
                pending = null;
                callback.onDone("unsupported");
            }
        });
    }

    void playMp3(byte[] audio, float rate, LineCallback callback) {
        main.post(() -> {
            if (player == null) {
                start();
            }
            if (audio == null || audio.length < 32) {
                callback.onDone("unsupported");
                return;
            }
            cancelLocked();
            pending = callback;
            File file = new File(context.getCacheDir(), "listen-line.mp3");
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(audio);
            } catch (Exception error) {
                pending = null;
                callback.onDone("failed");
                return;
            }
            playFile(file, rate > 0f ? rate : 1f);
        });
    }

    void cancel() {
        main.post(this::cancelLocked);
    }

    void stop() {
        main.post(() -> {
            cancelLocked();
            if (tts != null) {
                tts.stop();
                tts.shutdown();
                tts = null;
            }
            ttsReady = false;
            if (player != null) {
                player.release();
                player = null;
            }
        });
    }

    private void playFile(File file, float rate) {
        if (player == null || toneFile == null || (pending == null && !scriptMode)) {
            finish("failed");
            return;
        }
        speaking = true;
        speechStartedAt = SystemClock.uptimeMillis();
        player.setRepeatMode(Player.REPEAT_MODE_OFF);
        player.setPlaybackParameters(new PlaybackParameters(rate > 0f ? rate : 1f));
        player.setMediaItems(
            List.of(MediaItem.fromUri(Uri.fromFile(file)), MediaItem.fromUri(Uri.fromFile(toneFile))),
            0,
            0
        );
        player.prepare();
        if (userPaused) {
            player.pause();
        } else {
            player.play();
        }
        main.removeCallbacks(speechWatch);
        main.post(speechWatch);
    }

    private void holdGap() {
        if (player == null || toneFile == null) {
            return;
        }
        speaking = false;
        player.setPlaybackParameters(new PlaybackParameters(1f));
        player.setRepeatMode(Player.REPEAT_MODE_ONE);
        player.setMediaItem(MediaItem.fromUri(Uri.fromFile(toneFile)));
        player.prepare();
        if (userPaused) {
            player.pause();
        } else {
            player.play();
        }
    }

    private void cancelLocked() {
        activeUtterance = "";
        synthBusy = false;
        main.removeCallbacks(speechWatch);
        main.removeCallbacks(endGap);
        gapArmed = false;
        gapRemaining = 0;
        if (tts != null) {
            tts.stop();
        }
        boolean was = speaking || pending != null;
        speaking = false;
        boolean script = scriptMode;
        abortScript("aborted");
        if (player != null) {
            holdGap();
        }
        if (was && !script) {
            finish("aborted");
        }
    }

    private void noteSpeechEnded() {
        if (!speaking || player == null) {
            return;
        }
        if (SystemClock.uptimeMillis() - speechStartedAt < 250) {
            return;
        }
        if (player.getCurrentMediaItemIndex() == 0) {
            long duration = player.getDuration();
            long position = player.getCurrentPosition();
            if (duration <= 0 || position + 180 < duration) {
                return;
            }
        }
        speaking = false;
        main.removeCallbacks(speechWatch);
        player.setPlaybackParameters(new PlaybackParameters(1f));
        if (scriptMode) {
            onScriptSpeechEnded();
            return;
        }
        player.setRepeatMode(Player.REPEAT_MODE_ONE);
        holdGap();
        finish(null);
    }

    private void onScriptSpeechEnded() {
        if (!scriptMode || cursor < 0 || cursor >= script.size()) {
            return;
        }
        beginGap(script.get(cursor).gapMs);
    }

    private void playCursor() {
        if (!scriptMode || cursor < 0 || cursor >= script.size()) {
            return;
        }
        ScriptCue cue = script.get(cursor);
        if (!cue.ready) {
            waitingReady = true;
            holdGap();
            pumpSynth();
            return;
        }
        waitingReady = false;
        if (cue.failed || cue.file == null) {
            if (scriptListener != null) {
                scriptListener.onLine(cue, true);
            }
            beginGap(cue.gapMs);
            return;
        }
        if (scriptListener != null) {
            scriptListener.onLine(cue, false);
        }
        playFile(cue.file, cue.audio != null ? cue.rate : 1f);
    }

    private void beginGap(int ms) {
        main.removeCallbacks(endGap);
        gapArmed = false;
        if (!scriptMode) {
            return;
        }
        int wait = Math.max(0, ms);
        gapRemaining = wait;
        holdGap();
        if (wait <= 0) {
            main.post(endGap);
            return;
        }
        if (userPaused) {
            return;
        }
        gapDeadline = SystemClock.uptimeMillis() + wait;
        gapArmed = true;
        main.postDelayed(endGap, wait);
    }

    private void advanceScript() {
        if (!scriptMode || userPaused) {
            return;
        }
        cursor += 1;
        if (cursor >= script.size()) {
            if (scriptLoop && !script.isEmpty()) {
                cursor = 0;
            } else {
                abortScript(null);
                return;
            }
        }
        playCursor();
    }

    private int nextCardStart() {
        if (cursor < 0 || cursor >= script.size()) {
            return -1;
        }
        int card = script.get(cursor).cardIndex;
        for (int index = cursor + 1; index < script.size(); index++) {
            if (script.get(index).cardIndex != card) {
                return index;
            }
        }
        return -1;
    }

    private int previousCardStart() {
        if (script.isEmpty()) {
            return 0;
        }
        int card = cursor >= 0 && cursor < script.size() ? script.get(cursor).cardIndex : script.get(0).cardIndex;
        int previous = card;
        for (ScriptCue cue : script) {
            if (cue.cardIndex < card) {
                previous = cue.cardIndex;
            }
        }
        for (int index = 0; index < script.size(); index++) {
            if (script.get(index).cardIndex == previous) {
                return index;
            }
        }
        return 0;
    }

    private void pumpSynth() {
        if (synthBusy || !scriptMode) {
            return;
        }
        int index = nextUnready(cursor < 0 ? 0 : cursor);
        if (index < 0) {
            return;
        }
        ScriptCue cue = script.get(index);
        if (cue.forceFail || cue.text == null || cue.text.isBlank()) {
            cue.failed = true;
            cue.ready = true;
            markReady(index);
            pumpSynth();
            return;
        }
        if (cue.audio != null) {
            cue.file = writeBytes(cue.audio, "listen-script-" + index + ".mp3");
            cue.failed = cue.file == null;
            cue.ready = true;
            markReady(index);
            pumpSynth();
            return;
        }
        if (!ttsReady || tts == null) {
            whenTtsReady = this::pumpSynth;
            return;
        }
        Locale locale = Locale.forLanguageTag(cue.lang == null ? "en-US" : cue.lang.replace('_', '-'));
        int availability = tts.setLanguage(locale);
        if (availability == TextToSpeech.LANG_MISSING_DATA || availability == TextToSpeech.LANG_NOT_SUPPORTED) {
            cue.failed = true;
            cue.ready = true;
            markReady(index);
            pumpSynth();
            return;
        }
        synthBusy = true;
        cursorBusy = index;
        tts.setSpeechRate(cue.rate > 0f ? cue.rate : 1f);
        activeUtterance = "script-" + index + "-" + SystemClock.uptimeMillis();
        File file = new File(context.getCacheDir(), "listen-script-" + index + ".wav");
        int queued = tts.synthesizeToFile(cue.text, null, file, activeUtterance);
        if (queued != TextToSpeech.SUCCESS) {
            synthBusy = false;
            activeUtterance = "";
            cue.failed = true;
            cue.ready = true;
            markReady(index);
            pumpSynth();
        }
    }

    private int nextUnready(int from) {
        if (script.isEmpty()) {
            return -1;
        }
        int start = Math.max(0, from);
        for (int step = 0; step < script.size(); step++) {
            int index = (start + step) % script.size();
            if (!script.get(index).ready) {
                return index;
            }
        }
        return -1;
    }

    private void finishSynth(boolean wrote) {
        synthBusy = false;
        int index = cursorBusy;
        activeUtterance = "";
        if (index < 0 || index >= script.size()) {
            pumpSynth();
            return;
        }
        ScriptCue cue = script.get(index);
        File file = new File(context.getCacheDir(), "listen-script-" + index + ".wav");
        cue.file = wrote && file.exists() && file.length() > 44 ? file : null;
        cue.failed = cue.file == null;
        cue.ready = true;
        markReady(index);
        pumpSynth();
    }

    private void markReady(int index) {
        if (scriptMode && waitingReady && index == cursor) {
            playCursor();
        }
    }

    private void abortScript(String error) {
        if (!scriptMode && scriptListener == null) {
            return;
        }
        scriptMode = false;
        waitingReady = false;
        gapArmed = false;
        gapRemaining = 0;
        main.removeCallbacks(endGap);
        ScriptListener listener = scriptListener;
        scriptListener = null;
        script = List.of();
        if (listener != null) {
            listener.onDone(error);
        }
    }

    private void clearScriptFiles() {
        File[] files = context.getCacheDir().listFiles((dir, name) -> name.startsWith("listen-script-"));
        if (files == null) {
            return;
        }
        for (File file : files) {
            if (!file.delete()) {
                file.deleteOnExit();
            }
        }
    }

    private File writeBytes(byte[] body, String name) {
        if (body == null || body.length < 32) {
            return null;
        }
        File file = new File(context.getCacheDir(), name);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(body);
            return file;
        } catch (Exception error) {
            return null;
        }
    }

    private void finish(String error) {
        LineCallback callback = pending;
        pending = null;
        speaking = false;
        if (callback != null) {
            callback.onDone(error);
        }
    }

    private File writeTone() {
        int sampleRate = 48000;
        int frames = sampleRate;
        byte[] body = new byte[frames * 2];
        for (int frame = 0; frame < frames; frame++) {
            double wave = Math.sin((2 * Math.PI * 200 * frame) / sampleRate);
            short sample = (short) (wave * 16);
            body[frame * 2] = (byte) (sample & 0xff);
            body[frame * 2 + 1] = (byte) ((sample >> 8) & 0xff);
        }
        byte[] wav = new byte[44 + body.length];
        ByteBuffer header = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);
        header.put(new byte[] {'R', 'I', 'F', 'F'});
        header.putInt(36 + body.length);
        header.put(new byte[] {'W', 'A', 'V', 'E'});
        header.put(new byte[] {'f', 'm', 't', ' '});
        header.putInt(16);
        header.putShort((short) 1);
        header.putShort((short) 1);
        header.putInt(sampleRate);
        header.putInt(sampleRate * 2);
        header.putShort((short) 2);
        header.putShort((short) 16);
        header.put(new byte[] {'d', 'a', 't', 'a'});
        header.putInt(body.length);
        System.arraycopy(body, 0, wav, 44, body.length);
        File file = new File(context.getCacheDir(), "listen-gap.wav");
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(wav);
            return file;
        } catch (Exception error) {
            return null;
        }
    }
}
