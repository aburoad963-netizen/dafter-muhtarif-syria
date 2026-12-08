package com.mhtrfsyria.daftar;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.pdf.PdfDocument;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PdfPrintCallbacks;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.UserRecoverableAuthException;
import com.google.android.gms.common.AccountPicker;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Queue;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

/* دُفتر محترف سوريا — جسر أندرويد الأصلي: طباعة/PDF، بصمة، ترخيص، نسخ Google Drive.
   مُنقول عن محاسب محترف سوريا (نفس الحزمة المشتركة) مع إسقاط ميزات لا يحتاجها دفتر
   الديون الأبسط: مسح الباركود بالكاميرا، وتخزين قاعدة بيانات أصلي موازٍ لـ localStorage
   (انظر Task 9 Ruling في سجلّ الخطة). أسماء وتواقيع كل دالة @JavascriptInterface
   محفوظة كما في المرجع كي تبقى استدعاءات www/*.js تعمل دون تعديل. */
public class MainActivity extends BridgeActivity {
    private static final long DOCUMENT_TIMEOUT_MS = 45000L;
    private static final long HTML_TRANSFER_TIMEOUT_MS = 120000L;
    private static final int HTML_TRANSFER_CHUNK_BYTES = 512 * 1024;
    private static final String PRINT_DOC_URL = "https://daftar-print.local/doc.html";
    private static final int NOTIFICATION_PERMISSION_REQUEST = 4201;
    private static final long HTML_TRANSFER_MAX_BYTES = 16L * 1024 * 1024;
    private static final String HTML_TRANSFER_FILE_PREFIX = ".html-transfer-";
    private static final Object PDF_JOB_LOCK = new Object();

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Set<WebView> activeWebViews = Collections.synchronizedSet(new HashSet<>());
    private final Set<HtmlPdfJob> activeHtmlPdfJobs = Collections.synchronizedSet(new HashSet<>());
    private final Queue<Runnable> pdfJobQueue = new ArrayDeque<>();
    private final Map<String, HtmlTransferSession> htmlTransferSessions =
            Collections.synchronizedMap(new HashMap<>());

    private WebView webView;
    private volatile Runnable pendingDriveAction;
    private ActivityResultLauncher<Intent> accountPickerLauncher;
    private ActivityResultLauncher<Intent> consentLauncher;

    private volatile String pendingEmail;
    private volatile String pendingFileName;
    private volatile String pendingJsonContent;

    private Typeface cachedTajawalTypeface;
    private String trustedOrigin = "";
    private boolean pdfJobRunning;
    private boolean pdfQueueStopped;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        applySystemBarInsets();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleNativeBack();
            }
        });

        accountPickerLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                        String email = result.getData().getStringExtra(android.accounts.AccountManager.KEY_ACCOUNT_NAME);
                        if (email != null && webView != null) {
                            webView.post(() -> webView.evaluateJavascript("window.onAndroidGoogleAccountSelected && window.onAndroidGoogleAccountSelected(" + jsQuote(email) + ")", null));
                        }
                    }
                }
        );

        consentLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    Runnable pendingAction = pendingDriveAction;
                    pendingDriveAction = null;
                    String email = pendingEmail;
                    String fileName = pendingFileName;
                    String jsonContent = pendingJsonContent;
                    pendingEmail = null;
                    pendingFileName = null;
                    pendingJsonContent = null;
                    if (result.getResultCode() == RESULT_OK && pendingAction != null) {
                        pendingAction.run();
                    } else if (pendingAction != null && webView != null) {
                        webView.post(() -> webView.evaluateJavascript("window.onDriveBackupsError && window.onDriveBackupsError(" + jsQuote("تم إلغاء منح الصلاحية") + ")", null));
                    } else if (result.getResultCode() == RESULT_OK && email != null) {
                        performDriveUpload(email, fileName, jsonContent, false);
                    } else if (webView != null) {
                        webView.post(() -> webView.evaluateJavascript("window.onAndroidDriveSyncError && window.onAndroidDriveSyncError(" + jsQuote("تم إلغاء منح الصلاحية") + ")", null));
                    }
                }
        );

        setupNativeBridge();
    }

    private void applySystemBarInsets() {
        try {
            Window window = getWindow();
            window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS | WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            WindowCompat.setDecorFitsSystemWindows(window, true);
            window.setStatusBarColor(Color.parseColor("#0F2740"));
            window.setNavigationBarColor(Color.parseColor("#E8E1D3"));

            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
            if (controller != null) {
                controller.setAppearanceLightStatusBars(false); // أيقونات بيضاء على شريط الحالة السماوي
                controller.setAppearanceLightNavigationBars(true); // أيقونات داكنة على شريط التنقل السفلي الفاتح
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        setupNativeBridge();
    }

    @Override
    public void onResume() {
        super.onResume();
        setupNativeBridge();
    }

    private Typeface getAppFontTypeface() {
        if (cachedTajawalTypeface != null) {
            return cachedTajawalTypeface;
        }
        String[] assetPaths = {
                "public/cairo-regular.ttf",
                "cairo-regular.ttf",
                "public/cairo-bold.ttf",
                "cairo-bold.ttf",
                "public/tajawal.ttf",
                "tajawal.ttf"
        };
        for (String path : assetPaths) {
            try {
                cachedTajawalTypeface = Typeface.createFromAsset(getAssets(), path);
                if (cachedTajawalTypeface != null) {
                    return cachedTajawalTypeface;
                }
            } catch (Exception ignored) {
            }
        }
        cachedTajawalTypeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL);
        return cachedTajawalTypeface;
    }

    private void setupNativeBridge() {
        if (this.bridge != null && this.bridge.getWebView() != null) {
            if (webView != this.bridge.getWebView()) {
                webView = this.bridge.getWebView();
                if (webView.getUrl() != null) trustedOrigin = getOrigin(webView.getUrl());
                webView.getSettings().setJavaScriptEnabled(true);
                webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
                webView.addJavascriptInterface(new AndroidNativeBridge(this, webView), "AndroidNative");

                webView.setWebChromeClient(new BridgeWebChromeClient(this.bridge));

                webView.setWebViewClient(new BridgeWebViewClient(this.bridge) {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        try {
                            super.onPageFinished(view, url);
                            view.evaluateJavascript("window.dispatchEvent(new Event('androidnative-ready'))", null);
                        } catch (Exception e) {
                            notifyNativeError("تعذر تحميل الصفحة: " + errorMessage(e));
                        }
                    }
                });
            }
        }
    }

    private void ensureNotificationPermission() {
        if (android.os.Build.VERSION.SDK_INT < 33) return;
        if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                == android.content.pm.PackageManager.PERMISSION_GRANTED) return;
        android.content.SharedPreferences prefs = getSharedPreferences("dm_reminders", MODE_PRIVATE);
        if (prefs.getBoolean("permission_requested", false)) return;
        prefs.edit().putBoolean("permission_requested", true).apply();
        requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},
                NOTIFICATION_PERMISSION_REQUEST);
    }

    /* زر الرجوع يبقى داخل التطبيق دائماً. الخروج فقط من زر «خروج» في نافذة التأكيد. */
    private void handleNativeBack() {
        if (webView == null) return;
        webView.evaluateJavascript(
                "(function(){try{if(typeof window.handleAndroidBack==='function'){return !!window.handleAndroidBack();}}catch(e){}return true;})()",
                result -> {
                    String r = result == null ? "" : result.replace("\"", "").trim();
                    if (!"true".equalsIgnoreCase(r) && !"false".equalsIgnoreCase(r)) {
                        webView.evaluateJavascript(
                                "(function(){try{if(typeof openExitModal==='function')openExitModal();}catch(e){}})()",
                                null
                        );
                    }
                }
        );
    }

    private String getOrigin(String url) {
        try {
            Uri uri = Uri.parse(url);
            String scheme = uri.getScheme();
            if (scheme == null || uri.getHost() == null) return "";
            return scheme + "://" + uri.getHost() + (uri.getPort() >= 0 ? ":" + uri.getPort() : "");
        } catch (Exception e) {
            return "";
        }
    }

    private String safePdfFileName(String fileName) {
        String name = fileName == null ? "" : fileName.trim().replace('\\', '/');
        int slash = name.lastIndexOf('/');
        if (slash >= 0) name = name.substring(slash + 1);
        name = name.replaceAll("[^A-Za-z0-9._-]+", "_");
        if (name.isEmpty() || ".".equals(name) || "..".equals(name)) {
            name = "Statement_" + System.currentTimeMillis() + ".pdf";
        }
        if (!name.toLowerCase(Locale.ROOT).endsWith(".pdf")) name += ".pdf";
        if (name.length() > 120) name = name.substring(0, 115) + ".pdf";
        return name;
    }

    private float drawWrappedText(Canvas canvas, String text, float rightX, float y, float maxWidth, TextPaint paint) {
        if (text == null || text.trim().isEmpty()) return y;
        String trimmed = text.trim();
        StaticLayout layout = StaticLayout.Builder
                .obtain(trimmed, 0, trimmed.length(), paint, Math.max(50, (int) maxWidth))
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setTextDirection(TextDirectionHeuristics.RTL)
                .setLineSpacing(0f, 1.25f)
                .setIncludePad(false)
                .build();
        canvas.save();
        canvas.translate(rightX - layout.getWidth(), y);
        layout.draw(canvas);
        canvas.restore();
        return y + layout.getHeight() + 6f;
    }

    private void createPdfAndShare(String fileName, String htmlDoc, String fallbackText, String paper) {
        if (isFinishing() || isDestroyed()) return;
        final String uniqueFileName = uniquePdfFileName(fileName);
        enqueuePdfJob(() -> {
            if (isFinishing() || isDestroyed()) {
                completePdfJob();
                return;
            }
            if (htmlDoc != null && !htmlDoc.trim().isEmpty()) {
                createHtmlPdfAndShare(uniqueFileName, htmlDoc, fallbackText, paper);
            } else {
                createTextPdfAndShare(uniqueFileName, fallbackText, paper, this::completePdfJob);
            }
        });
    }

    private String uniquePdfFileName(String fileName) {
        String safeName = safePdfFileName(fileName);
        String baseName = safeName.substring(0, safeName.length() - 4);
        return baseName + "_" + System.currentTimeMillis() + "_"
                + UUID.randomUUID().toString().substring(0, 8) + ".pdf";
    }

    private void enqueuePdfJob(Runnable job) {
        boolean startNow;
        synchronized (PDF_JOB_LOCK) {
            if (pdfQueueStopped) return;
            if (pdfJobRunning) {
                pdfJobQueue.add(job);
                startNow = false;
            } else {
                pdfJobRunning = true;
                startNow = true;
            }
        }
        if (startNow) runOnUiThread(job);
    }

    private void completePdfJob() {
        Runnable nextJob;
        synchronized (PDF_JOB_LOCK) {
            if (!pdfJobRunning) return;
            nextJob = pdfJobQueue.poll();
            if (nextJob == null) {
                pdfJobRunning = false;
                return;
            }
        }
        runOnUiThread(nextJob);
    }

    private File getPdfTargetDirectory() throws IOException {
        File baseDir = getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
        File targetDir = baseDir != null ? new File(baseDir, "Statements") : new File(getFilesDir(), "Documents/Statements");
        if (!targetDir.exists() && !targetDir.mkdirs()) {
            targetDir = new File(getCacheDir(), "Statements");
            if (!targetDir.exists() && !targetDir.mkdirs()) throw new IOException("تعذر إنشاء مجلد ملفات PDF");
        }
        if (!targetDir.isDirectory()) throw new IOException("مسار ملفات PDF غير صالح");
        return targetDir;
    }

    private PrintAttributes getDocumentPrintAttributes(String paper) {
        PrintAttributes.MediaSize mediaSize;
        if ("58mm".equals(paper)) {
            mediaSize = new PrintAttributes.MediaSize("thermal58", "Thermal 58mm", 2283, 11693);
        } else if ("a5".equals(paper)) {
            mediaSize = PrintAttributes.MediaSize.ISO_A5;
        } else if ("thermal".equals(paper)) {
            mediaSize = new PrintAttributes.MediaSize("thermal80", "Thermal 80mm", 3150, 11693);
        } else {
            mediaSize = PrintAttributes.MediaSize.ISO_A4;
        }
        return new PrintAttributes.Builder()
                .setMediaSize(mediaSize)
                .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 300, 300))
                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                .build();
    }

    private String prepareHtmlForPrintWebView(String htmlDoc) {
        String html = htmlDoc == null ? "" : htmlDoc;
        String baseTag = "<base href=\"" + PRINT_DOC_URL + "\">";
        if (html.matches("(?s).*(?i)<base\\b[^>]*>.*")) {
            html = html.replaceAll("(?i)<base\\b[^>]*>", baseTag);
        } else if (html.matches("(?s).*(?i)<head\\b[^>]*>.*")) {
            html = html.replaceFirst("(?i)<head\\b[^>]*>", "$0" + baseTag);
        } else {
            html = "<!DOCTYPE html><html dir=\"rtl\" lang=\"ar\"><head><meta charset=\"UTF-8\">"
                    + baseTag + "</head><body>" + html + "</body></html>";
        }
        return html;
    }

    private boolean isAppContentUrl(String url) {
        if (url == null) return true;
        String lower = url.toLowerCase(Locale.ROOT);
        if ("about:blank".equals(lower)) return true;
        if (lower.contains("index.html")) return true;
        if (lower.startsWith("capacitor://") || lower.startsWith("https://localhost")
                || lower.startsWith("http://localhost")
                || lower.contains("appassets.androidplatform.net")
                || lower.contains("/android_asset/")) return true;
        return false;
    }

    private void attachPrintWebView(WebView view) {
        int width = 794;
        int height = 1123;
        ViewGroup root = findViewById(android.R.id.content);
        if (root != null) {
            if (root.getWidth() > 0) {
                width = Math.max(720, root.getWidth());
                height = Math.max(1024, (int) (width * 297f / 210f));
            }
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(width, height);
            lp.leftMargin = -width - 16;
            view.setAlpha(0f);
            view.setVisibility(View.INVISIBLE);
            if (view.getParent() instanceof ViewGroup) {
                ((ViewGroup) view.getParent()).removeView(view);
            }
            root.addView(view, lp);
        }
        view.measure(
                View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
        view.layout(0, 0, width, height);
    }

    private void createHtmlPdfAndShare(String safeFileName, String htmlDoc, String fallbackText, String paper) {
        final HtmlPdfJob job;
        try {
            job = new HtmlPdfJob(safeFileName, htmlDoc, fallbackText, paper);
        } catch (Exception e) {
            notifyNativeError("تعذر تشغيل مولّد PDF: " + errorMessage(e));
            completePdfJob();
            return;
        }
        try {
            job.start();
        } catch (Exception e) {
            job.fail("تعذر تشغيل مولّد PDF: " + errorMessage(e));
        }
    }

    private final class HtmlPdfJob {
        private final String finalFileName;
        private final String htmlDocument;
        private final String fallbackText;
        private final String paper;
        private final WebView view;
        private final AtomicBoolean completed = new AtomicBoolean(false);
        private final AtomicBoolean rendering = new AtomicBoolean(false);
        private final Runnable timeoutRunnable;

        private volatile File temporaryPdf;
        private volatile ParcelFileDescriptor descriptor;
        private volatile CancellationSignal layoutCancellation;
        private volatile CancellationSignal writeCancellation;
        private PrintDocumentAdapter printAdapter;

        HtmlPdfJob(String finalFileName, String htmlDocument, String fallbackText, String paper) {
            this.finalFileName = finalFileName;
            this.htmlDocument = htmlDocument;
            this.fallbackText = fallbackText;
            this.paper = paper;
            this.view = new WebView(MainActivity.this);
            this.timeoutRunnable = () -> fail("انتهت مهلة إنشاء ملف PDF");
            activeWebViews.add(view);
            activeHtmlPdfJobs.add(this);
        }

        void start() {
            mainHandler.postDelayed(timeoutRunnable, DOCUMENT_TIMEOUT_MS);
            try {
                view.setBackgroundColor(Color.WHITE);
                view.getSettings().setJavaScriptEnabled(false);
                view.getSettings().setAllowFileAccess(false);
                view.getSettings().setAllowContentAccess(false);
                view.getSettings().setBuiltInZoomControls(false);
                attachPrintWebView(view);
                view.setWebChromeClient(new WebChromeClient() {
                    @Override
                    public void onProgressChanged(WebView pageView, int newProgress) {
                        if (newProgress >= 100) schedulePdfRender(pageView);
                    }
                });
                view.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView pageView, String url) {
                        if (isAppContentUrl(url)) return;
                        schedulePdfRender(pageView);
                    }

                    @Override
                    public void onReceivedError(WebView pageView, int errorCode, String description, String failingUrl) {
                        if (!rendering.get()) fail(description == null ? "تعذر تحميل مستند PDF" : description);
                    }

                    @Override
                    public void onReceivedError(WebView pageView, WebResourceRequest request, WebResourceError error) {
                        if (request == null || request.isForMainFrame()) {
                            if (!rendering.get()) fail(error == null ? "تعذر تحميل مستند PDF" : error.getDescription().toString());
                        }
                    }

                    @Override
                    public boolean onRenderProcessGone(WebView pageView, RenderProcessGoneDetail detail) {
                        fail("تعذر عرض مستند PDF");
                        return true;
                    }
                });
                view.loadDataWithBaseURL(
                        PRINT_DOC_URL,
                        prepareHtmlForPrintWebView(htmlDocument),
                        "text/html",
                        "UTF-8",
                        null);
                mainHandler.postDelayed(() -> schedulePdfRender(view), 900);
            } catch (Exception e) {
                fail("تعذر تشغيل مولّد PDF: " + errorMessage(e));
            }
        }

        private void schedulePdfRender(WebView pageView) {
            if (completed.get() || !rendering.compareAndSet(false, true)) return;
            mainHandler.postDelayed(() -> startPdfRender(pageView), 400);
        }

        private void startPdfRender(WebView pageView) {
            if (completed.get()) return;
            try {
                File targetDir = getPdfTargetDirectory();
                temporaryPdf = new File(targetDir, ".pdf-" + UUID.randomUUID() + ".part");
                printAdapter = pageView.createPrintDocumentAdapter(finalFileName);
                final PrintDocumentAdapter adapter = printAdapter;
                adapter.onStart();
                layoutCancellation = new CancellationSignal();
                PrintAttributes attrs = getDocumentPrintAttributes(paper);
                adapter.onLayout(attrs, attrs, layoutCancellation,
                        PdfPrintCallbacks.createLayout(new PdfPrintCallbacks.LayoutListener() {
                            @Override
                            public void onLayoutFinished(int pageCount, boolean changed) {
                                if (completed.get()) return;
                                if (pageCount == 0) {
                                    fail("لم يتم العثور على صفحات قابلة للطباعة");
                                    return;
                                }
                                final int expectedPages = pageCount > 0 ? pageCount : -1;
                                final File temp = temporaryPdf;
                                if (temp == null) {
                                    fail("تعذر إنشاء ملف PDF المؤقت");
                                    return;
                                }
                                try {
                                    ParcelFileDescriptor opened = ParcelFileDescriptor.open(temp,
                                            ParcelFileDescriptor.MODE_CREATE
                                                    | ParcelFileDescriptor.MODE_TRUNCATE
                                                    | ParcelFileDescriptor.MODE_WRITE_ONLY);
                                    descriptor = opened;
                                    if (completed.get()) {
                                        closeQuietly(opened);
                                        deleteQuietly(temp);
                                        return;
                                    }
                                    writeCancellation = new CancellationSignal();
                                    adapter.onWrite(new PageRange[]{PageRange.ALL_PAGES}, opened,
                                            writeCancellation,
                                            PdfPrintCallbacks.createWrite(expectedPages,
                                                    new PdfPrintCallbacks.WriteListener() {
                                                        @Override
                                                        public void onWriteFinished(PageRange[] writtenPages) {
                                                            if (completed.get()) return;
                                                            finishOnce(() -> finalizeWrittenPdf(temp));
                                                        }

                                                        @Override
                                                        public void onWriteFailed(CharSequence error) {
                                                            fail(errorMessage(error));
                                                        }
                                                    }));
                                } catch (Exception e) {
                                    fail("تعذر كتابة ملف PDF: " + errorMessage(e));
                                }
                            }

                            @Override
                            public void onLayoutFailed(CharSequence error) {
                                fail(errorMessage(error));
                            }
                        }), null);
            } catch (Exception e) {
                fail("تعذر تجهيز ملف PDF: " + errorMessage(e));
            }
        }

        private void finalizeWrittenPdf(File temp) {
            try {
                new Thread(() -> {
                    File output = null;
                    try {
                        if (isFinishing() || isDestroyed()) {
                            deleteQuietly(temp);
                            completePdfJob();
                            return;
                        }
                        validatePdfFile(temp);
                        output = new File(getPdfTargetDirectory(), finalFileName);
                        movePdfFile(temp, output);
                        deleteQuietly(temp);
                        final File outputToShare = output;
                        runOnUiThread(() -> {
                            try {
                                if (!isFinishing() && !isDestroyed()) shareGeneratedPdfUri(outputToShare);
                            } finally {
                                completePdfJob();
                            }
                        });
                    } catch (Exception e) {
                        deleteQuietly(temp);
                        deleteQuietly(output);
                        fallbackAfterCompletion("تعذر حفظ ملف PDF: " + errorMessage(e));
                    }
                }, "pdf-finalize").start();
            } catch (Exception e) {
                fallbackAfterCompletion("تعذر حفظ ملف PDF: " + errorMessage(e));
            }
        }

        private void fail(String message) {
            finishOnce(() -> {
                File temp = temporaryPdf;
                temporaryPdf = null;
                deleteQuietly(temp);
                if (isFinishing() || isDestroyed()) {
                    completePdfJob();
                    return;
                }
                fallbackAfterCompletion(message);
            });
        }

        private void fallbackAfterCompletion(String message) {
            notifyNativeError(message);
            /* لا تُنشئ PDF نصي بديل: يظهر ككشف مختلف عن المعاينة */
            completePdfJob();
        }

        private boolean finishOnce(Runnable terminalAction) {
            if (!completed.compareAndSet(false, true)) return false;
            activeHtmlPdfJobs.remove(this);
            mainHandler.removeCallbacks(timeoutRunnable);
            cancelQuietly(layoutCancellation);
            cancelQuietly(writeCancellation);
            closeQuietly(descriptor);
            descriptor = null;
            if (printAdapter != null) {
                try {
                    printAdapter.onFinish();
                } catch (Exception ignored) {
                }
                printAdapter = null;
            }
            try {
                terminalAction.run();
            } finally {
                destroyActiveWebView(view);
            }
            return true;
        }

        private void cancelForDestroy() {
            finishOnce(() -> {
                File temp = temporaryPdf;
                temporaryPdf = null;
                deleteQuietly(temp);
            });
        }
    }

    private void validatePdfFile(File file) throws IOException {
        if (file == null || !file.isFile() || file.length() == 0) {
            throw new IOException("ملف PDF فارغ أو غير موجود");
        }
        try (FileInputStream input = new FileInputStream(file)) {
            byte[] header = new byte[5];
            int read = input.read(header);
            String signature = read == header.length
                    ? new String(header, 0, header.length, StandardCharsets.ISO_8859_1) : "";
            if (!"%PDF-".equals(signature)) throw new IOException("توقيع ملف PDF غير صالح");
        }
    }

    private void movePdfFile(File source, File target) throws IOException {
        if (target.exists() && !target.delete()) throw new IOException("تعذر استبدال ملف PDF النهائي");
        if (!source.renameTo(target)) {
            if (!copyFile(source, target)) {
                deleteQuietly(target);
                throw new IOException("تعذر نقل ملف PDF النهائي");
            }
            if (!source.delete()) source.deleteOnExit();
        }
    }

    private boolean copyFile(File source, File target) {
        try (FileInputStream in = new FileInputStream(source); FileOutputStream out = new FileOutputStream(target)) {
            byte[] buffer = new byte[16384];
            int read;
            while ((read = in.read(buffer)) > 0) out.write(buffer, 0, read);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private void closeQuietly(ParcelFileDescriptor descriptor) {
        if (descriptor == null) return;
        try {
            descriptor.close();
        } catch (Exception ignored) {
        }
    }

    private void cancelQuietly(CancellationSignal signal) {
        if (signal == null) return;
        try {
            signal.cancel();
        } catch (Exception ignored) {
        }
    }

    private void deleteQuietly(File file) {
        if (file == null || !file.exists()) return;
        if (!file.delete()) file.deleteOnExit();
    }

    private static String errorMessage(CharSequence error) {
        return error == null || error.toString().trim().isEmpty() ? "خطأ أصلي غير معروف" : error.toString();
    }

    private static String errorMessage(Exception error) {
        String message = error == null ? null : error.getMessage();
        return message == null || message.trim().isEmpty() ? "خطأ أصلي غير معروف" : message;
    }

    /* مولّد PDF احتياطي بسيط (نص عادي فقط) يُستخدم فقط إذا تعذّر تحويل HTML إلى PDF.
       مبسّط عن نسخة المرجع: دفتر محترف سوريا يطبع كشوف حساب فقط (لا فواتير/سندات)،
       فلا حاجة لمحلّل الأعمدة الخاص بالفواتير — فقرة عنوان ثم نص ملفوف عادي. */
    private void createTextPdfAndShare(String fileName, String receiptText, String paper, Runnable onFinished) {
        final String safeFileName = safePdfFileName(fileName);
        final boolean thermal = "thermal".equals(paper) || "58mm".equals(paper);
        final AtomicBoolean completionHandled = new AtomicBoolean(false);
        final Runnable finishJob = () -> {
            if (completionHandled.compareAndSet(false, true) && onFinished != null) onFinished.run();
        };
        if (isFinishing() || isDestroyed()) {
            finishJob.run();
            return;
        }
        Thread thread = new Thread(() -> {
            PdfDocument document = null;
            File temporaryPdf = null;
            File pdfFile = null;
            try {
                if (isFinishing() || isDestroyed()) return;
                document = new PdfDocument();
                File targetDir = getPdfTargetDirectory();
                temporaryPdf = new File(targetDir, ".text-pdf-" + UUID.randomUUID() + ".part");
                pdfFile = new File(targetDir, safeFileName);
                int pageWidth = thermal ? ("58mm".equals(paper) ? 164 : 227) : 595;
                int pageHeight = thermal ? 1100 : 842;
                PdfDocument.PageInfo pageInfo = new PdfDocument.PageInfo.Builder(pageWidth, pageHeight, 1).create();
                PdfDocument.Page page = document.startPage(pageInfo);

                Canvas canvas = page.getCanvas();
                canvas.drawColor(Color.WHITE);

                Typeface baseFont = getAppFontTypeface();
                Typeface boldFont = Typeface.create(baseFont, Typeface.BOLD);

                float margin = thermal ? 10f : 28f;
                float leftX = margin;
                float rightX = pageWidth - margin;
                float contentWidth = pageWidth - (margin * 2f);
                float y = thermal ? 24f : 42f;

                TextPaint centerTitlePaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
                centerTitlePaint.setTypeface(boldFont);
                centerTitlePaint.setColor(Color.parseColor("#0F172A"));
                centerTitlePaint.setTextSize(thermal ? 13f : 19f);
                centerTitlePaint.setFakeBoldText(true);
                centerTitlePaint.setTextAlign(Paint.Align.CENTER);

                TextPaint bodyPaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
                bodyPaint.setTypeface(baseFont);
                bodyPaint.setColor(Color.parseColor("#0F172A"));
                bodyPaint.setTextSize(thermal ? 9.5f : 13f);

                TextPaint footerPaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
                footerPaint.setTypeface(baseFont);
                footerPaint.setColor(Color.parseColor("#475569"));
                footerPaint.setTextSize(9.5f);
                footerPaint.setTextAlign(Paint.Align.CENTER);

                String safeText = (receiptText != null && !receiptText.trim().isEmpty())
                        ? receiptText
                        : "دفتر محترف سوريا";

                canvas.drawText("دفتر محترف سوريا", pageWidth / 2f, y, centerTitlePaint);
                y += 20f;
                Paint darkLinePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
                darkLinePaint.setColor(Color.parseColor("#0F172A"));
                darkLinePaint.setStrokeWidth(1.5f);
                canvas.drawLine(leftX, y, rightX, y, darkLinePaint);
                y += 18f;

                int pageNumber = 1;
                for (String rawLine : safeText.split("\n")) {
                    String line = rawLine.trim();
                    if (line.isEmpty()) {
                        y += 8f;
                        continue;
                    }
                    y = drawWrappedText(canvas, line, rightX, y, contentWidth, bodyPaint);
                    if (y > pageHeight - 60f) {
                        drawPageFooter(canvas, pageNumber++, pageWidth, pageHeight, baseFont);
                        document.finishPage(page);
                        page = document.startPage(new PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create());
                        canvas = page.getCanvas();
                        canvas.drawColor(Color.WHITE);
                        y = thermal ? 24f : 42f;
                    }
                }

                y += 10f;
                Paint dashPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
                dashPaint.setColor(Color.parseColor("#94A3B8"));
                dashPaint.setStrokeWidth(0.8f);
                dashPaint.setPathEffect(new DashPathEffect(new float[]{5f, 3f}, 0));
                canvas.drawLine(leftX, y, rightX, y, dashPaint);
                y += 13f;
                canvas.drawText("دفتر محترف سوريا", pageWidth / 2f, y, footerPaint);
                drawPageFooter(canvas, pageNumber, pageWidth, pageHeight, baseFont);

                document.finishPage(page);
                document.writeTo(new FileOutputStream(temporaryPdf));
                document.close();
                document = null;
                validatePdfFile(temporaryPdf);
                movePdfFile(temporaryPdf, pdfFile);
                temporaryPdf = null;
                final File outputToShare = pdfFile;
                runOnUiThread(() -> {
                    try {
                        if (!isFinishing() && !isDestroyed()) shareGeneratedPdfUri(outputToShare);
                    } finally {
                        finishJob.run();
                    }
                });
            } catch (Exception e) {
                deleteQuietly(temporaryPdf);
                deleteQuietly(pdfFile);
                notifyNativeError("تعذر إنشاء ملف PDF: " + errorMessage(e));
                finishJob.run();
            } finally {
                if (document != null) {
                    try {
                        document.close();
                    } catch (Exception ignored) {
                    }
                }
            }
        }, "text-pdf");
        thread.start();
    }

    private void drawPageFooter(Canvas c, int no, int w, int h, Typeface font) {
        Paint fp = new Paint(Paint.ANTI_ALIAS_FLAG);
        fp.setTypeface(font);
        fp.setColor(Color.parseColor("#64748B"));
        fp.setTextSize(10f);
        fp.setTextAlign(Paint.Align.CENTER);
        c.drawText("- " + no + " -", w / 2f, h - 18f, fp);
    }

    private void shareGeneratedPdfUri(File pdfFile) {
        if (isFinishing() || isDestroyed()) return;
        runOnUiThread(() -> {
            try {
                validatePdfFile(pdfFile);
                Uri contentUri = FileProvider.getUriForFile(
                        this,
                        getPackageName() + ".fileprovider",
                        pdfFile
                );

                Intent sendIntent = new Intent(Intent.ACTION_SEND);
                sendIntent.setType("application/pdf");
                sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                sendIntent.putExtra(Intent.EXTRA_SUBJECT, "كشف حساب - دفتر المُحترف");
                sendIntent.putExtra(Intent.EXTRA_TEXT, "مرفق كشف الحساب بصيغة PDF");
                sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                sendIntent.setClipData(ClipData.newUri(getContentResolver(), pdfFile.getName(), contentUri));

                int queryFlags = PackageManager.MATCH_DEFAULT_ONLY;
                if (android.os.Build.VERSION.SDK_INT >= 23) {
                    queryFlags |= PackageManager.MATCH_ALL;
                }
                List<ResolveInfo> targets = getPackageManager().queryIntentActivities(sendIntent, queryFlags);
                for (ResolveInfo info : targets) {
                    if (info.activityInfo == null) continue;
                    grantUriPermission(
                            info.activityInfo.packageName,
                            contentUri,
                            Intent.FLAG_GRANT_READ_URI_PERMISSION
                    );
                }

                Intent chooser = Intent.createChooser(sendIntent, "مشاركة كشف الحساب");
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(chooser);
            } catch (Exception e) {
                String message = "تعذر مشاركة ملف PDF: " + errorMessage(e);
                notifyNativeError(message);
                Toast.makeText(this, message, Toast.LENGTH_LONG).show();
            }
        });
    }

    private String jsQuote(String input) {
        return JSONObject.quote(input == null ? "" : input);
    }

    private void startBiometricPrompt(String title, String subtitle) {
        try {
            BiometricPrompt prompt = new BiometricPrompt(this, ContextCompat.getMainExecutor(this),
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                            sendBiometricResult(true, "");
                        }

                        @Override
                        public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                            sendBiometricResult(false, errString == null ? "" : errString.toString());
                        }
                    });
            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title == null || title.isEmpty() ? "فتح دفتر محترف سوريا" : title)
                    .setSubtitle(subtitle == null ? "" : subtitle)
                    .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK
                            | BiometricManager.Authenticators.DEVICE_CREDENTIAL)
                    .build();
            prompt.authenticate(info);
        } catch (Throwable t) {
            sendBiometricResult(false, t.getMessage() == null ? "تعذر تشغيل البصمة" : t.getMessage());
        }
    }

    private void sendBiometricResult(boolean ok, String message) {
        runOnUiThread(() -> {
            WebView target = webView;
            if (target == null || isFinishing() || isDestroyed()) return;
            String script = "(function(){try{if(typeof window.onBiometricResult==='function')window.onBiometricResult("
                    + (ok ? "true" : "false") + "," + jsQuote(message) + ");}catch(e){}})();";
            try {
                target.evaluateJavascript(script, null);
            } catch (Exception ignored) {
            }
        });
    }

    private void notifyNativeError(String message) {
        final String safeMessage = message == null ? "خطأ أصلي غير معروف" : message;
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed()) return;
            WebView target = webView;
            if (target == null) {
                showNativeErrorToast(safeMessage);
                return;
            }
            String script = "(function(){try{" +
                    "var m=" + jsQuote(safeMessage) + ";" +
                    "if(typeof window.onAndroidNativeError==='function'){window.onAndroidNativeError(m);return true;}" +
                    "if(typeof window.onAndroidPdfError==='function'){window.onAndroidPdfError(m);return true;}" +
                    "}catch(e){}return false;})();";
            try {
                target.evaluateJavascript(script, handled -> {
                    if (!"true".equals(handled)) showNativeErrorToast(safeMessage);
                });
            } catch (Exception e) {
                showNativeErrorToast(safeMessage);
            }
        });
    }

    private void showNativeErrorToast(String message) {
        if (isFinishing() || isDestroyed()) return;
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private void triggerWebViewPrint(WebView targetWebView) {
        WebView target = (targetWebView != null) ? targetWebView : webView;
        if (target == null && this.bridge != null) {
            target = this.bridge.getWebView();
            webView = target;
        }
        if (target == null) return;

        final WebView finalWebView = target;
        runOnUiThread(() -> {
            try {
                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    notifyNativeError("خدمة الطباعة غير متاحة");
                    return;
                }
                String jobName = "دفتر محترف سوريا_"
                        + System.currentTimeMillis() + "_" + UUID.randomUUID().toString().substring(0, 8);
                PrintDocumentAdapter adapter = finalWebView.createPrintDocumentAdapter(jobName);
                PrintAttributes attributes = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 300, 300))
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build();
                printManager.print(jobName, adapter, attributes);
            } catch (Exception e) {
                notifyNativeError("تعذرت الطباعة: " + errorMessage(e));
            }
        });
    }

    // طباعة مستند HTML كامل (كشف حساب) عبر نظام الطباعة مع إمكانية الحفظ كـ PDF
    private void printHtmlDocument(final String html, final String jobName, final String paper) {
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed()) return;
            try {
                new HtmlPrintJob(html, jobName, paper).start();
            } catch (Exception e) {
                notifyNativeError("تعذرت الطباعة: " + errorMessage(e));
                Toast.makeText(MainActivity.this, "تعذرت الطباعة: " + errorMessage(e), Toast.LENGTH_LONG).show();
            }
        });
    }

    private final class HtmlPrintJob {
        private final WebView view;
        private final String html;
        private final String paper;
        private final String jobName;
        private final AtomicBoolean completed = new AtomicBoolean(false);
        private final AtomicBoolean pageHandled = new AtomicBoolean(false);
        private final Runnable timeoutRunnable;

        HtmlPrintJob(String html, String jobName, String paper) {
            this.html = html;
            this.paper = paper;
            String baseName = jobName == null || jobName.trim().isEmpty() ? "DaftarMuhtarif" : jobName.trim();
            this.jobName = baseName + "_" + System.currentTimeMillis() + "_"
                    + UUID.randomUUID().toString().substring(0, 8);
            this.view = new WebView(MainActivity.this);
            this.timeoutRunnable = () -> fail("انتهت مهلة تجهيز الطباعة");
            activeWebViews.add(view);
        }

        void start() {
            mainHandler.postDelayed(timeoutRunnable, DOCUMENT_TIMEOUT_MS);
            try {
                view.getSettings().setJavaScriptEnabled(false);
                view.getSettings().setAllowFileAccess(false);
                view.getSettings().setAllowContentAccess(false);
                attachPrintWebView(view);
                view.setWebChromeClient(new WebChromeClient() {
                    @Override
                    public void onProgressChanged(WebView pageView, int newProgress) {
                        if (newProgress >= 100) schedulePrint(pageView);
                    }
                });
                view.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView pageView, String url) {
                        if (isAppContentUrl(url)) return;
                        schedulePrint(pageView);
                    }

                    @Override
                    public void onReceivedError(WebView pageView, int errorCode, String description, String failingUrl) {
                        if (!pageHandled.get()) fail(description == null ? "تعذر تحميل مستند الطباعة" : description);
                    }

                    @Override
                    public void onReceivedError(WebView pageView, WebResourceRequest request, WebResourceError error) {
                        if ((request == null || request.isForMainFrame()) && !pageHandled.get()) {
                            fail(error == null ? "تعذر تحميل مستند الطباعة" : error.getDescription().toString());
                        }
                    }

                    @Override
                    public boolean onRenderProcessGone(WebView pageView, RenderProcessGoneDetail detail) {
                        fail("تعذر عرض مستند الطباعة");
                        return true;
                    }
                });
                view.loadDataWithBaseURL(
                        PRINT_DOC_URL,
                        prepareHtmlForPrintWebView(html),
                        "text/html",
                        "UTF-8",
                        null);
                mainHandler.postDelayed(() -> schedulePrint(view), 900);
            } catch (Exception e) {
                fail("تعذر تشغيل الطباعة: " + errorMessage(e));
            }
        }

        private void schedulePrint(WebView pageView) {
            if (completed.get() || !pageHandled.compareAndSet(false, true)) return;
            mainHandler.postDelayed(() -> openPrintDialog(pageView), 400);
        }

        private void openPrintDialog(WebView pageView) {
            if (completed.get()) return;
            mainHandler.removeCallbacks(timeoutRunnable);
            if (isFinishing() || isDestroyed()) {
                completeOnce();
                return;
            }
            try {
                PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (pm == null) {
                    fail("خدمة الطباعة غير متاحة");
                    return;
                }
                PrintDocumentAdapter delegate = pageView.createPrintDocumentAdapter(jobName);
                pm.print(jobName, new CleanupPrintDocumentAdapter(delegate, HtmlPrintJob.this),
                        getDocumentPrintAttributes(paper));
            } catch (Exception e) {
                fail("تعذرت الطباعة: " + errorMessage(e));
            }
        }

        private void fail(String message) {
            if (!completed.compareAndSet(false, true)) return;
            mainHandler.removeCallbacks(timeoutRunnable);
            destroyActiveWebView(view);
            if (!isFinishing() && !isDestroyed()) {
                notifyNativeError(message);
                runOnUiThread(() -> Toast.makeText(MainActivity.this, message, Toast.LENGTH_LONG).show());
            }
        }

        private void completeOnce() {
            if (!completed.compareAndSet(false, true)) return;
            mainHandler.removeCallbacks(timeoutRunnable);
            destroyActiveWebView(view);
        }

        private void onPrintFinished() {
            completeOnce();
        }
    }

    /* محوّل طباعة يكتب ملف PDF جاهزاً كما هو (واجهات أندرويد العامة فقط) */
    private static class PdfFilePrintAdapter extends PrintDocumentAdapter {
        private final File file;
        private final String name;

        PdfFilePrintAdapter(File file, String name) {
            this.file = file;
            this.name = name;
        }

        @Override
        public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes,
                             CancellationSignal cancellationSignal, LayoutResultCallback callback, Bundle extras) {
            if (cancellationSignal != null && cancellationSignal.isCanceled()) {
                callback.onLayoutCancelled();
                return;
            }
            PrintDocumentInfo info = new PrintDocumentInfo.Builder(name.replaceAll("[^A-Za-z0-9._-]+", "_") + ".pdf")
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                    .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                    .build();
            callback.onLayoutFinished(info, true);
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor destination,
                            CancellationSignal cancellationSignal, WriteResultCallback callback) {
            try (FileInputStream in = new FileInputStream(file);
                 FileOutputStream out = new FileOutputStream(destination.getFileDescriptor())) {
                byte[] buffer = new byte[16384];
                int read;
                while ((read = in.read(buffer)) > 0) {
                    if (cancellationSignal != null && cancellationSignal.isCanceled()) {
                        callback.onWriteCancelled();
                        return;
                    }
                    out.write(buffer, 0, read);
                }
                callback.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
            } catch (Exception e) {
                callback.onWriteFailed(e.getMessage());
            }
        }

        @Override
        public void onFinish() {
            if (file != null && file.exists() && !file.delete()) file.deleteOnExit();
        }
    }

    private static class CleanupPrintDocumentAdapter extends PrintDocumentAdapter {
        private final PrintDocumentAdapter delegate;
        private final HtmlPrintJob job;

        CleanupPrintDocumentAdapter(PrintDocumentAdapter delegate, HtmlPrintJob job) {
            this.delegate = delegate;
            this.job = job;
        }

        @Override
        public void onStart() {
            try {
                delegate.onStart();
            } catch (Exception e) {
                job.fail("تعذر بدء الطباعة: " + errorMessage(e));
            }
        }

        @Override
        public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes,
                             CancellationSignal cancellationSignal, LayoutResultCallback callback, Bundle extras) {
            try {
                delegate.onLayout(oldAttributes, newAttributes, cancellationSignal, callback, extras);
            } catch (Exception e) {
                callback.onLayoutFailed(e.getMessage());
            }
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor destination,
                            CancellationSignal cancellationSignal, WriteResultCallback callback) {
            try {
                delegate.onWrite(pages, destination, cancellationSignal, callback);
            } catch (Exception e) {
                callback.onWriteFailed(e.getMessage());
            }
        }

        @Override
        public void onFinish() {
            try {
                delegate.onFinish();
            } catch (Exception e) {
                job.fail("تعذر إنهاء الطباعة: " + errorMessage(e));
            } finally {
                job.onPrintFinished();
            }
        }
    }

    private void destroyActiveWebView(WebView view) {
        if (view == null) return;
        runOnUiThread(() -> {
            activeWebViews.remove(view);
            destroyWebViewNow(view);
        });
    }

    private void destroyAllActiveWebViews() {
        runOnUiThread(() -> {
            List<WebView> views;
            synchronized (activeWebViews) {
                views = new ArrayList<>(activeWebViews);
                activeWebViews.clear();
            }
            for (WebView view : views) destroyWebViewNow(view);
        });
    }

    private void destroyWebViewNow(WebView view) {
        if (view == null) return;
        try {
            if (view.getParent() instanceof ViewGroup) {
                ((ViewGroup) view.getParent()).removeView(view);
            }
            view.stopLoading();
            view.removeAllViews();
            view.destroy();
        } catch (Exception ignored) {
        }
    }

    private static final class HtmlTransferSession {
        final String action;
        final String fileName;
        final String jobName;
        final String paper;
        final String fallbackText;
        final File file;
        final Writer writer;
        final long createdAt;
        long bytesWritten;

        HtmlTransferSession(String action, String fileName, String jobName, String paper, String fallbackText, File file) throws IOException {
            this.action = action;
            this.fileName = fileName;
            this.jobName = jobName;
            this.paper = paper;
            this.fallbackText = fallbackText == null ? "" : fallbackText;
            this.file = file;
            this.createdAt = System.currentTimeMillis();
            this.writer = new OutputStreamWriter(new FileOutputStream(file), StandardCharsets.UTF_8);
        }
    }

    private String beginHtmlTransferNative(String action, String fileName, String jobName, String paper) {
        return beginHtmlTransferNative(action, fileName, jobName, paper, "");
    }

    private String beginHtmlTransferNative(String action, String fileName, String jobName, String paper, String fallbackText) {
        File tempFile = null;
        try {
            final String normalizedAction = action == null ? "" : action.trim().toLowerCase(Locale.ROOT);
            if (!"print".equals(normalizedAction) && !"pdf".equals(normalizedAction) && !"whatsapp".equals(normalizedAction)) {
                notifyHtmlTransferError("إجراء نقل مستند HTML غير مدعوم");
                return null;
            }
            synchronized (htmlTransferSessions) {
                expireHtmlTransfersLocked();
                String sessionId = UUID.randomUUID().toString();
                tempFile = File.createTempFile(HTML_TRANSFER_FILE_PREFIX, ".tmp", getCacheDir());
                HtmlTransferSession session = new HtmlTransferSession(
                        normalizedAction,
                        fileName == null ? "" : fileName,
                        jobName == null ? "" : jobName,
                        paper == null ? "" : paper,
                        fallbackText == null ? "" : fallbackText,
                        tempFile
                );
                htmlTransferSessions.put(sessionId, session);
                return sessionId;
            }
        } catch (Exception e) {
            if (tempFile != null) deleteHtmlTransferQuietly(tempFile);
            notifyHtmlTransferError("تعذر بدء نقل مستند HTML: " + errorMessage(e));
            return null;
        }
    }

    private boolean appendHtmlTransferNative(String sessionId, String chunk) {
        try {
            if (sessionId == null || sessionId.trim().isEmpty() || chunk == null) {
                notifyHtmlTransferError("بيانات جزء مستند HTML غير صالحة");
                return false;
            }
            synchronized (htmlTransferSessions) {
                expireHtmlTransfersLocked();
                HtmlTransferSession session = htmlTransferSessions.get(sessionId);
                if (session == null) {
                    notifyHtmlTransferError("جلسة نقل مستند HTML غير صالحة أو منتهية");
                    return false;
                }
                byte[] bytes = chunk.getBytes(StandardCharsets.UTF_8);
                if (bytes.length > HTML_TRANSFER_CHUNK_BYTES) {
                    notifyHtmlTransferError("جزء مستند HTML أكبر من الحد المسموح");
                    return false;
                }
                if (session.bytesWritten + bytes.length > HTML_TRANSFER_MAX_BYTES) {
                    notifyHtmlTransferError("مستند HTML أكبر من الحد المسموح");
                    return false;
                }
                try {
                    session.writer.write(chunk);
                    session.writer.flush();
                    session.bytesWritten += bytes.length;
                } catch (Exception e) {
                    htmlTransferSessions.remove(sessionId);
                    closeHtmlTransferQuietly(session);
                    deleteHtmlTransferQuietly(session.file);
                    throw e;
                }
                return true;
            }
        } catch (Exception e) {
            notifyHtmlTransferError("تعذر إضافة جزء مستند HTML: " + errorMessage(e));
            return false;
        }
    }

    private boolean finishHtmlTransferNative(String sessionId) {
        try {
            if (sessionId == null || sessionId.trim().isEmpty()) {
                notifyHtmlTransferError("جلسة نقل مستند HTML غير صالحة");
                return false;
            }
            synchronized (htmlTransferSessions) {
                expireHtmlTransfersLocked();
                HtmlTransferSession session = htmlTransferSessions.remove(sessionId);
                if (session == null) {
                    notifyHtmlTransferError("جلسة نقل مستند HTML غير صالحة أو منتهية");
                    return false;
                }
                String html;
                try {
                    session.writer.close();
                    html = readHtmlTransferFile(session.file);
                } finally {
                    deleteQuietly(session.file);
                }
                if (html == null || html.trim().isEmpty()) {
                    throw new IOException("مستند HTML فارغ");
                }
                final String transferAction = session.action;
                final String transferFileName = session.fileName;
                final String transferJobName = session.jobName;
                final String transferPaper = session.paper;
                final String transferFallback = session.fallbackText;
                runOnUiThread(() -> {
                    try {
                        if ("print".equals(transferAction)) {
                            printHtmlDocument(html, transferJobName, transferPaper);
                        } else if ("pdf".equals(transferAction)) {
                            createPdfAndShare(transferFileName, html, transferFallback, transferPaper);
                        } else if ("whatsapp".equals(transferAction)) {
                            createPdfAndShare(transferFileName, html, transferFallback, "a4");
                        }
                    } catch (Exception e) {
                        notifyHtmlTransferError("تعذر تنفيذ مستند HTML: " + errorMessage(e));
                    }
                });
                return true;
            }
        } catch (Exception e) {
            notifyHtmlTransferError("تعذر إنهاء نقل مستند HTML: " + errorMessage(e));
            return false;
        }
    }

    private String readHtmlTransferFile(File file) throws IOException {
        try (FileInputStream input = new FileInputStream(file);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = input.read(buffer)) != -1) {
                output.write(buffer, 0, read);
            }
            return new String(output.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private void expireHtmlTransfersLocked() {
        long now = System.currentTimeMillis();
        Iterator<Map.Entry<String, HtmlTransferSession>> iterator = htmlTransferSessions.entrySet().iterator();
        while (iterator.hasNext()) {
            HtmlTransferSession session = iterator.next().getValue();
            if (now - session.createdAt >= HTML_TRANSFER_TIMEOUT_MS) {
                iterator.remove();
                closeHtmlTransferQuietly(session);
                deleteHtmlTransferQuietly(session.file);
            }
        }
    }

    private void closeHtmlTransferQuietly(HtmlTransferSession session) {
        if (session == null) return;
        try {
            session.writer.close();
        } catch (Exception ignored) {
        }
    }

    private void deleteHtmlTransferQuietly(File file) {
        try {
            deleteQuietly(file);
        } catch (Exception ignored) {
        }
    }

    private boolean abortHtmlTransferNative(String sessionId) {
        if (sessionId == null || sessionId.trim().isEmpty()) return false;
        synchronized (htmlTransferSessions) {
            HtmlTransferSession session = htmlTransferSessions.remove(sessionId);
            if (session == null) return false;
            closeHtmlTransferQuietly(session);
            deleteHtmlTransferQuietly(session.file);
            return true;
        }
    }

    private void notifyHtmlTransferError(String message) {
        try {
            notifyNativeError(message);
        } catch (Exception ignored) {
        }
    }

    private void cleanupHtmlTransfers() {
        synchronized (htmlTransferSessions) {
            Iterator<Map.Entry<String, HtmlTransferSession>> iterator = htmlTransferSessions.entrySet().iterator();
            while (iterator.hasNext()) {
                HtmlTransferSession session = iterator.next().getValue();
                iterator.remove();
                closeHtmlTransferQuietly(session);
                deleteHtmlTransferQuietly(session.file);
            }
            htmlTransferSessions.clear();
            try {
                File cacheDir = getCacheDir();
                File[] files = cacheDir == null ? null : cacheDir.listFiles();
                if (files != null) {
                    for (File file : files) {
                        if (file.isFile() && file.getName().startsWith(HTML_TRANSFER_FILE_PREFIX)) {
                            deleteHtmlTransferQuietly(file);
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void onDestroy() {
        synchronized (PDF_JOB_LOCK) {
            pdfQueueStopped = true;
            pdfJobRunning = false;
            pdfJobQueue.clear();
        }
        mainHandler.removeCallbacksAndMessages(null);
        List<HtmlPdfJob> pdfJobs;
        synchronized (activeHtmlPdfJobs) {
            pdfJobs = new ArrayList<>(activeHtmlPdfJobs);
        }
        for (HtmlPdfJob job : pdfJobs) job.cancelForDestroy();
        destroyAllActiveWebViews();
        cleanupHtmlTransfers();
        super.onDestroy();
    }

    private boolean hasNetwork() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return false;
        Network network = cm.getActiveNetwork();
        if (network == null) return false;
        NetworkCapabilities caps = cm.getNetworkCapabilities(network);
        return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    private void performDriveUpload(String email, String fileName, String jsonContent, boolean allowConsentPrompt) {
        if (!hasNetwork()) {
            notifyDriveError("لا يوجد اتصال. الرفع إلى جوجل درايف يحتاج إنترنت، وباقي البرنامج يعمل على الجهاز.");
            return;
        }
        new Thread(() -> {
            try {
                String scope = "oauth2:https://www.googleapis.com/auth/drive.file";
                String token = GoogleAuthUtil.getToken(MainActivity.this, email, scope);
                String safeFileName = fileName == null || fileName.trim().isEmpty()
                        ? "Daftar_Backup_" + System.currentTimeMillis() + ".json"
                        : fileName.trim().replace('\\', '_').replace('/', '_');
                String safeJson = jsonContent == null ? "{}" : jsonContent;
                String fileId = findDriveFileId(token, safeFileName);
                boolean update = fileId != null && !fileId.isEmpty();
                String endpoint = update
                        ? "https://www.googleapis.com/upload/drive/v3/files/" + URLEncoder.encode(fileId, "UTF-8") + "?uploadType=multipart"
                        : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart";
                int responseCode = uploadDriveMultipart(new URL(endpoint), token, safeFileName, safeJson, update ? "PATCH" : "POST");
                if (responseCode == 200 || responseCode == 201) {
                    notifyDriveSuccess();
                } else {
                    notifyDriveError("HTTP " + responseCode);
                }
            } catch (UserRecoverableAuthException e) {
                if (allowConsentPrompt && e.getIntent() != null && consentLauncher != null) {
                    pendingEmail = email;
                    pendingFileName = fileName;
                    pendingJsonContent = jsonContent;
                    runOnUiThread(() -> consentLauncher.launch(e.getIntent()));
                } else {
                    notifyDriveError("يتطلب موافقة الحساب");
                }
            } catch (Exception e) {
                notifyDriveError(e.getMessage() == null ? "تعذر الاتصال بـ Google Drive" : e.getMessage());
            }
        }).start();
    }

    private String findDriveFileId(String token, String fileName) throws Exception {
        String query = "name = '" + fileName.replace("\\", "\\\\").replace("'", "\\'") + "' and trashed = false";
        URL url = new URL("https://www.googleapis.com/drive/v3/files?q=" + URLEncoder.encode(query, "UTF-8")
                + "&fields=" + URLEncoder.encode("files(id)", "UTF-8") + "&spaces=drive");
        HttpURLConnection conn = openDriveConnection(url, token, "GET");
        try {
            int code = conn.getResponseCode();
            String response = readDriveResponse(conn);
            if (code != 200) throw new IOException("Drive search HTTP " + code + ": " + response);
            JSONObject root = new JSONObject(response);
            JSONArray files = root.optJSONArray("files");
            if (files == null || files.length() == 0) return null;
            return files.getJSONObject(0).optString("id", null);
        } finally {
            conn.disconnect();
        }
    }

    private int uploadDriveMultipart(URL url, String token, String fileName, String jsonContent, String method) throws Exception {
        String boundary = "----DaftarMuhtarif_" + UUID.randomUUID().toString();
        JSONObject metadata = new JSONObject();
        metadata.put("name", fileName);
        metadata.put("mimeType", "application/json");
        HttpURLConnection conn = openDriveConnection(url, token, method);
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "multipart/related; boundary=" + boundary);
        try (OutputStream output = conn.getOutputStream()) {
            writeUtf8(output, "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"
                    + metadata.toString() + "\r\n");
            writeUtf8(output, "--" + boundary + "\r\nContent-Type: application/json\r\n\r\n"
                    + jsonContent + "\r\n");
            writeUtf8(output, "--" + boundary + "--\r\n");
            output.flush();
            return conn.getResponseCode();
        } finally {
            conn.disconnect();
        }
    }

    private HttpURLConnection openDriveConnection(URL url, String token, String method) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        if ("PATCH".equalsIgnoreCase(method)) {
            conn.setRequestMethod("POST");
            conn.setRequestProperty("X-HTTP-Method-Override", "PATCH");
        } else {
            conn.setRequestMethod(method);
        }
        conn.setRequestProperty("Authorization", "Bearer " + token);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setUseCaches(false);
        conn.setInstanceFollowRedirects(false);
        return conn;
    }

    private String readDriveResponse(HttpURLConnection conn) throws Exception {
        java.io.InputStream stream = conn.getResponseCode() >= 400 ? conn.getErrorStream() : conn.getInputStream();
        if (stream == null) return "";
        try (java.io.InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int read;
            int total = 0;
            while ((read = input.read(buffer)) != -1 && total < 8192) {
                output.write(buffer, 0, Math.min(read, 8192 - total));
                total += Math.min(read, 8192 - total);
            }
            return new String(output.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private void writeUtf8(OutputStream output, String value) throws IOException {
        output.write(value.getBytes(StandardCharsets.UTF_8));
    }

    /* ===== قائمة نسخ Google Drive واستعادتها مباشرة ===== */
    private void listDriveBackups(String email, boolean allowConsent) {
        new Thread(() -> {
            try {
                String token = GoogleAuthUtil.getToken(MainActivity.this, email, "oauth2:https://www.googleapis.com/auth/drive.file");
                String q = "name contains 'Daftar_Backup' and trashed = false";
                URL url = new URL("https://www.googleapis.com/drive/v3/files?q=" + URLEncoder.encode(q, "UTF-8")
                        + "&orderBy=" + URLEncoder.encode("modifiedTime desc", "UTF-8")
                        + "&pageSize=100&spaces=drive&fields=" + URLEncoder.encode("files(id,name,modifiedTime,createdTime,size)", "UTF-8"));
                HttpURLConnection conn = openDriveConnection(url, token, "GET");
                String body;
                int code;
                try {
                    code = conn.getResponseCode();
                    body = readFullResponse(conn);
                } finally {
                    conn.disconnect();
                }
                if (code != 200) throw new IOException("Drive HTTP " + code);
                JSONArray files = new JSONObject(body).optJSONArray("files");
                final String json = files == null ? "[]" : files.toString();
                if (webView != null) webView.post(() -> webView.evaluateJavascript("window.onDriveBackupsList && window.onDriveBackupsList(" + jsQuote(json) + ")", null));
            } catch (UserRecoverableAuthException e) {
                if (allowConsent && e.getIntent() != null && consentLauncher != null) {
                    pendingDriveAction = () -> listDriveBackups(email, false);
                    runOnUiThread(() -> consentLauncher.launch(e.getIntent()));
                } else {
                    notifyDriveListError("يتطلب موافقة حساب Google");
                }
            } catch (Exception e) {
                notifyDriveListError(e.getMessage() == null ? "تعذر الاتصال بـ Google Drive" : e.getMessage());
            }
        }).start();
    }

    private void downloadDriveBackup(String email, String fileId, boolean allowConsent) {
        new Thread(() -> {
            try {
                String token = GoogleAuthUtil.getToken(MainActivity.this, email, "oauth2:https://www.googleapis.com/auth/drive.file");
                URL url = new URL("https://www.googleapis.com/drive/v3/files/" + URLEncoder.encode(fileId, "UTF-8") + "?alt=media");
                HttpURLConnection conn = openDriveConnection(url, token, "GET");
                conn.setReadTimeout(60000);
                String body;
                int code;
                try {
                    code = conn.getResponseCode();
                    body = readFullResponse(conn);
                } finally {
                    conn.disconnect();
                }
                if (code != 200) throw new IOException("Drive HTTP " + code);
                final String content = body;
                if (webView != null) webView.post(() -> webView.evaluateJavascript("window.onAndroidDriveRestoreSuccess && window.onAndroidDriveRestoreSuccess(" + jsQuote(content) + ")", null));
            } catch (UserRecoverableAuthException e) {
                if (allowConsent && e.getIntent() != null && consentLauncher != null) {
                    pendingDriveAction = () -> downloadDriveBackup(email, fileId, false);
                    runOnUiThread(() -> consentLauncher.launch(e.getIntent()));
                } else {
                    notifyDriveListError("يتطلب موافقة حساب Google");
                }
            } catch (Exception e) {
                notifyDriveListError(e.getMessage() == null ? "تعذر تنزيل النسخة" : e.getMessage());
            }
        }).start();
    }

    private String readFullResponse(HttpURLConnection conn) throws Exception {
        java.io.InputStream stream = conn.getResponseCode() >= 400 ? conn.getErrorStream() : conn.getInputStream();
        if (stream == null) return "";
        try (java.io.InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16384];
            int read;
            long total = 0;
            while ((read = input.read(buffer)) != -1) {
                total += read;
                if (total > 60L * 1024 * 1024) throw new IOException("الملف كبير جداً");
                output.write(buffer, 0, read);
            }
            return new String(output.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private void notifyDriveListError(String message) {
        if (webView != null) webView.post(() -> webView.evaluateJavascript("window.onDriveBackupsError && window.onDriveBackupsError(" + jsQuote(message) + ")", null));
    }

    private void notifyDriveSuccess() {
        if (webView != null) webView.post(() -> webView.evaluateJavascript("window.onAndroidDriveSyncSuccess && window.onAndroidDriveSyncSuccess()", null));
    }

    private void notifyDriveError(String message) {
        if (webView != null) webView.post(() -> webView.evaluateJavascript("window.onAndroidDriveSyncError && window.onAndroidDriveSyncError(" + jsQuote(message) + ")", null));
    }

    public class AndroidNativeBridge {
        Context context;
        WebView wv;

        AndroidNativeBridge(Context c, WebView w) {
            context = c;
            wv = w;
        }

        @JavascriptInterface
        public void requestStorageAndSharePdf(String fileName, String htmlDoc, String fallbackText) {
            createPdfAndShare(fileName, htmlDoc, fallbackText, "a4");
        }

        @JavascriptInterface
        public void requestStorageAndSharePdfWithPaper(String fileName, String htmlDoc, String fallbackText, String paper) {
            createPdfAndShare(fileName, htmlDoc, fallbackText, paper);
        }

        @JavascriptInterface
        public void sharePdfToWhatsApp(String fileName, String htmlDoc, String fallbackText) {
            createPdfAndShare(fileName, htmlDoc, fallbackText, "a4");
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> {
                Intent intent = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", getPackageName(), null));
                startActivity(intent);
            });
        }

        @JavascriptInterface
        public void printPage() {
            triggerWebViewPrint(wv);
        }

        @JavascriptInterface
        public void printHtml(String html, String jobName, String paper) {
            printHtmlDocument(html, jobName, paper);
        }

        @JavascriptInterface
        public String beginHtmlTransfer(String action, String fileName, String jobName, String paper) {
            return beginHtmlTransferNative(action, fileName, jobName, paper);
        }

        @JavascriptInterface
        public String beginHtmlTransferWithFallback(String action, String fileName, String jobName, String paper, String fallbackText) {
            return beginHtmlTransferNative(action, fileName, jobName, paper, fallbackText);
        }

        @JavascriptInterface
        public boolean appendHtmlTransfer(String sessionId, String chunk) {
            return appendHtmlTransferNative(sessionId, chunk);
        }

        @JavascriptInterface
        public boolean finishHtmlTransfer(String sessionId) {
            return finishHtmlTransferNative(sessionId);
        }

        @JavascriptInterface
        public boolean abortHtmlTransfer(String sessionId) {
            return abortHtmlTransferNative(sessionId);
        }

        /* PDF جاهز من الواجهة (مطابق للمعاينة 100%) — مشاركة */
        @JavascriptInterface
        public boolean sharePdfBase64(String fileName, String base64Pdf) {
            try {
                final byte[] bytes = Base64.decode(base64Pdf == null ? "" : base64Pdf, Base64.DEFAULT);
                if (bytes.length < 5) return false;
                final File output = new File(getPdfTargetDirectory(), uniquePdfFileName(fileName));
                try (FileOutputStream out = new FileOutputStream(output)) {
                    out.write(bytes);
                }
                validatePdfFile(output);
                runOnUiThread(() -> shareGeneratedPdfUri(output));
                return true;
            } catch (Exception e) {
                notifyNativeError("تعذر حفظ ملف PDF: " + errorMessage(e));
                return false;
            }
        }

        /* PDF جاهز من الواجهة (مطابق للمعاينة 100%) — طباعة عبر خدمة الطباعة في أندرويد */
        @JavascriptInterface
        public boolean printPdfBase64(String jobName, String base64Pdf, String paper) {
            try {
                final byte[] bytes = Base64.decode(base64Pdf == null ? "" : base64Pdf, Base64.DEFAULT);
                if (bytes.length < 5) return false;
                final File temp = new File(getCacheDir(), "print_" + System.currentTimeMillis() + ".pdf");
                try (FileOutputStream out = new FileOutputStream(temp)) {
                    out.write(bytes);
                }
                validatePdfFile(temp);
                final String name = (jobName == null || jobName.trim().isEmpty()) ? "DaftarMuhtarif" : jobName.trim();
                runOnUiThread(() -> {
                    try {
                        PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                        pm.print(name, new PdfFilePrintAdapter(temp, name), getDocumentPrintAttributes(paper));
                    } catch (Exception e) {
                        notifyNativeError("تعذر بدء الطباعة: " + errorMessage(e));
                    }
                });
                return true;
            } catch (Exception e) {
                notifyNativeError("تعذر تجهيز الطباعة: " + errorMessage(e));
                return false;
            }
        }

        /* ===== فتح التطبيق بالبصمة (اختياري) ===== */
        @JavascriptInterface
        public String biometricStatus() {
            try {
                int r = BiometricManager.from(MainActivity.this).canAuthenticate(
                        BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                if (r == BiometricManager.BIOMETRIC_SUCCESS) return "available";
                if (r == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) return "not_enrolled";
                return "unavailable";
            } catch (Throwable t) {
                return "unavailable";
            }
        }

        @JavascriptInterface
        public void authenticateBiometric(String title, String subtitle) {
            runOnUiThread(() -> startBiometricPrompt(title, subtitle));
        }

        /* حفظ نسخة احتياطية (مشفّرة) في مجلد التطبيق ومشاركتها (Drive / الملفات / واتساب) */
        @JavascriptInterface
        public boolean shareBackupFile(String fileName, String content) {
            try {
                String name = (fileName == null ? "backup.json" : fileName).replaceAll("[^A-Za-z0-9._-]+", "_");
                if (!name.toLowerCase(Locale.ROOT).endsWith(".json")) name += ".json";
                File base = getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
                File dir = base != null ? new File(base, "Backups") : new File(getFilesDir(), "Documents/Backups");
                if (!dir.exists() && !dir.mkdirs()) return false;
                final File out = new File(dir, name);
                try (FileOutputStream fos = new FileOutputStream(out)) {
                    fos.write((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
                }
                runOnUiThread(() -> {
                    try {
                        Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", out);
                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType("application/json");
                        send.putExtra(Intent.EXTRA_STREAM, uri);
                        send.putExtra(Intent.EXTRA_SUBJECT, "نسخة احتياطية - دفتر محترف سوريا");
                        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        Intent chooser = Intent.createChooser(send, "حفظ أو مشاركة النسخة الاحتياطية");
                        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(chooser);
                    } catch (Exception e) {
                        notifyNativeError("تم حفظ النسخة في مجلد التطبيق لكن تعذرت المشاركة: " + errorMessage(e));
                    }
                });
                return true;
            } catch (Exception e) {
                notifyNativeError("تعذر حفظ النسخة الاحتياطية: " + errorMessage(e));
                return false;
            }
        }

        @JavascriptInterface
        public void listDriveBackupFiles(String email) {
            if (email == null || email.trim().isEmpty()) { notifyDriveListError("لم يتم اختيار حساب Google"); return; }
            listDriveBackups(email.trim(), true);
        }

        @JavascriptInterface
        public void downloadDriveBackupFile(String email, String fileId) {
            if (email == null || fileId == null || fileId.trim().isEmpty()) { notifyDriveListError("نسخة غير صالحة"); return; }
            downloadDriveBackup(email.trim(), fileId.trim(), true);
        }

        /* ---- الترخيص (انظر www/license-ui.js) ---- */
        @JavascriptInterface
        public String getDeviceSeed() {
            try {
                String id = android.provider.Settings.Secure.getString(getContentResolver(), android.provider.Settings.Secure.ANDROID_ID);
                return (id == null || id.isEmpty()) ? "" : "android:" + id;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean isPlayStore() {
            return BuildConfig.IS_PLAY_STORE;
        }

        @JavascriptInterface
        public String licenseRead() {
            try {
                return getSharedPreferences("dm_lic", MODE_PRIVATE).getString("s", "");
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean licenseWrite(String value) {
            try {
                return getSharedPreferences("dm_lic", MODE_PRIVATE).edit().putString("s", value == null ? "" : value).commit();
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(() -> {
                finishAffinity();
                try { finishAndRemoveTask(); } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void openGoogleDriveForRestore() {
            runOnUiThread(() -> {
                try {
                    Intent launchIntent = getPackageManager().getLaunchIntentForPackage("com.google.android.apps.docs");
                    if (launchIntent != null) {
                        startActivity(launchIntent);
                    } else {
                        Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://drive.google.com"));
                        startActivity(browserIntent);
                    }
                } catch (Exception e) {
                    Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://drive.google.com"));
                    startActivity(browserIntent);
                }
            });
        }

        @JavascriptInterface
        public void pickGoogleAccount() {
            runOnUiThread(() -> {
                Intent intent = AccountPicker.newChooseAccountIntent(
                        new AccountPicker.AccountChooserOptions.Builder()
                                .setAllowableAccountsTypes(Collections.singletonList("com.google"))
                                .build()
                );
                accountPickerLauncher.launch(intent);
            });
        }

        @JavascriptInterface
        public void uploadToDrive(String email, String fileName, String jsonContent) {
            performDriveUpload(email, fileName, jsonContent, true);
        }

        @JavascriptInterface
        public void syncNativeReminders(String remindersJson) {
            runOnUiThread(() -> {
                if (remindersJson != null && !remindersJson.trim().equals("[]")) {
                    ensureNotificationPermission();
                }
                ReminderScheduler.sync(MainActivity.this, remindersJson);
            });
        }

        @JavascriptInterface
        public boolean shareExcelFile(String fileName, String content) {
            try {
                String name = (fileName == null ? "report.xls" : fileName).replaceAll("[^A-Za-z0-9._-]+", "_");
                if (!name.toLowerCase(Locale.ROOT).endsWith(".xls")) name += ".xls";
                File dir = getPdfTargetDirectory();
                final File out = new File(dir, name);
                try (FileOutputStream fos = new FileOutputStream(out)) {
                    fos.write((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
                }
                runOnUiThread(() -> {
                    try {
                        Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", out);
                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType("application/vnd.ms-excel");
                        send.putExtra(Intent.EXTRA_STREAM, uri);
                        send.putExtra(Intent.EXTRA_SUBJECT, "تقرير حسابات - دفتر محترف سوريا");
                        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        Intent chooser = Intent.createChooser(send, "حفظ أو مشاركة ملف Excel");
                        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(chooser);
                    } catch (Exception e) {
                        notifyNativeError("تم حفظ التقرير لكن تعذرت المشاركة: " + errorMessage(e));
                    }
                });
                return true;
            } catch (Exception e) {
                notifyNativeError("تعذر تصدير ملف Excel: " + errorMessage(e));
                return false;
            }
        }

        /* تصدير ومشاركة ملف Excel/CSV من تقارير التطبيق */
        @JavascriptInterface
        public boolean shareCsvFile(String fileName, String csvContent) {
            try {
                String name = (fileName == null ? "report.csv" : fileName).replaceAll("[^A-Za-z0-9._-]+", "_");
                if (!name.toLowerCase(Locale.ROOT).endsWith(".csv")) name += ".csv";
                File dir = getPdfTargetDirectory();
                final File out = new File(dir, name);
                try (FileOutputStream fos = new FileOutputStream(out)) {
                    fos.write((csvContent == null ? "" : csvContent).getBytes(StandardCharsets.UTF_8));
                }
                runOnUiThread(() -> {
                    try {
                        Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", out);
                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType("text/csv");
                        send.putExtra(Intent.EXTRA_STREAM, uri);
                        send.putExtra(Intent.EXTRA_SUBJECT, "تقرير حسابات - دفتر محترف سوريا");
                        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        Intent chooser = Intent.createChooser(send, "حفظ أو مشاركة ملف Excel (CSV)");
                        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(chooser);
                    } catch (Exception e) {
                        notifyNativeError("تم حفظ التقرير لكن تعذرت المشاركة: " + errorMessage(e));
                    }
                });
                return true;
            } catch (Exception e) {
                notifyNativeError("تعذر تصدير ملف التقرير: " + errorMessage(e));
                return false;
            }
        }

        /* فتح الروابط الخارجية (واتساب / اتصال / رسائل / متصفح) بأمان خارج WebView */
        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            if (url == null || url.trim().isEmpty()) return false;
            final String cleanUrl = url.trim();
            final String lower = cleanUrl.toLowerCase(Locale.ROOT);
            if (!lower.startsWith("https://") && !lower.startsWith("http://")
                    && !lower.startsWith("tel:") && !lower.startsWith("sms:")
                    && !lower.startsWith("whatsapp:")) {
                return false;
            }
            runOnUiThread(() -> {
                try {
                    Intent intent;
                    if (lower.startsWith("tel:")) {
                        intent = new Intent(Intent.ACTION_DIAL, Uri.parse(cleanUrl));
                    } else if (lower.startsWith("sms:")) {
                        intent = new Intent(Intent.ACTION_SENDTO, Uri.parse(cleanUrl));
                    } else {
                        intent = new Intent(Intent.ACTION_VIEW, Uri.parse(cleanUrl));
                    }
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception e) {
                    notifyNativeError("لا يوجد تطبيق متاح لفتح هذا الرابط");
                }
            });
            return true;
        }
    }
}
