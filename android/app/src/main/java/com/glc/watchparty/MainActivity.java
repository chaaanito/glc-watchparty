package com.glc.watchparty;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.graphics.Color;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.view.inputmethod.EditorInfo;
import android.webkit.*;
import android.widget.*;
import android.content.res.Configuration;
import android.net.Uri;
import android.net.http.SslError;
import java.net.*;
import java.io.*;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private View full;
    private WebChromeClient.CustomViewCallback fullCallback;
    private String origin;
    private boolean checking;
    private int attempt;

    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setup(true, "");
    }
    private int dp(int x) { return (int)(getResources().getDisplayMetrics().density*x); }
    private boolean tv() { return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_TYPE_MASK)==Configuration.UI_MODE_TYPE_TELEVISION; }
    private TextView label(String s,int size) {
        TextView t=new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(Color.WHITE); return t;
    }
    private void disposeWeb() {
        if (web != null) {
            WebView old=web; web=null; old.stopLoading();
            if(old.getParent() instanceof ViewGroup) ((ViewGroup)old.getParent()).removeView(old);
            old.destroy();
        }
    }
    private void setup(boolean reconnect, String message) {
        ++attempt;
        checking=false;
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(24),dp(24),dp(24),dp(24));
        root.setBackgroundColor(Color.rgb(7,13,24));
        ScrollView scroll=new ScrollView(this); scroll.setFillViewport(true); scroll.addView(root);
        setContentView(scroll);
        disposeWeb();
        root.addView(label("Watch Party",30));
        root.addView(label("Add your server",18));
        EditText address=new EditText(this);
        address.setSingleLine(true); address.setHint("https://watch.example.com");
        address.setInputType(17); address.setImeOptions(EditorInfo.IME_ACTION_GO);
        String saved=getPreferences(0).getString("origin", "");
        address.setText(saved); root.addView(address);
        Button connect=new Button(this); connect.setText("Continue to sign in"); root.addView(connect);
        TextView status=label(message.isEmpty()?"Enter your server address. HTTPS recommended; HTTP is only for trusted private IPv4 addresses.":message,14);
        root.addView(status);
        connect.setOnClickListener(v -> {
            if(checking) return;
            try {
                String base=ServerAddress.normalize(address.getText().toString());
                if(base.startsWith("http://") && !base.equals(saved)) {
                    new AlertDialog.Builder(this).setTitle("Unencrypted LAN connection")
                        .setMessage("Only continue on a trusted network. Credentials can be intercepted.")
                        .setPositiveButton("Continue",(d,w)->connect(base,address,connect,status))
                        .setNegativeButton("Cancel",null).show();
                } else connect(base,address,connect,status);
            } catch(Exception ex) { status.setText(ex.getMessage()); }
        });
        address.setOnEditorActionListener((v,action,event)->{
            if(action==EditorInfo.IME_ACTION_GO){connect.performClick();return true;}return false;
        });
        if(reconnect && !saved.isEmpty()) {
            try { connect(ServerAddress.normalize(saved),address,connect,status); }
            catch(Exception e) { status.setText("Saved server is invalid. Enter a new address."); }
        } else if(tv()) connect.requestFocus();
    }
    private void connect(String base, EditText address, Button button, TextView status) {
        if(checking) return;
        checking=true;
        final int current=++attempt;
        address.setEnabled(false); button.setEnabled(false);
        status.setText("Opening server…");
        InputMethodManager keyboard=(InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);
        if(keyboard!=null) keyboard.hideSoftInputFromWindow(address.getWindowToken(),0);
        new Thread(()->{
            HttpURLConnection c=null;
            try {
                c=(HttpURLConnection)new URL(base+"/api/v1/server/info").openConnection();
                c.setConnectTimeout(10000); c.setReadTimeout(10000);
                c.setInstanceFollowRedirects(false);
                int code=c.getResponseCode();
                if(code!=200) throw new Exception("Server returned HTTP "+code);
                ByteArrayOutputStream b=new ByteArrayOutputStream();
                try(InputStream in=c.getInputStream()) {
                    byte[] buf=new byte[4096]; int n;
                    while((n=in.read(buf))!=-1) {
                        if(b.size()+n>65536) throw new Exception("Response too large");
                        b.write(buf,0,n);
                    }
                }
                JSONObject j=new JSONObject(b.toString("UTF-8"));
                if(!j.optString("application").equals("GLC WatchParty")||j.optInt("apiVersion")!=1)
                    throw new Exception("Incompatible server");
                runOnUiThread(()->{
                    if(current!=attempt||isFinishing()||isDestroyed())return;
                    checking=false;
                    getPreferences(0).edit().putString("origin",base).apply();
                    open(base);
                });
            } catch(Exception e) {
                runOnUiThread(()->{
                    if(current!=attempt||isFinishing()||isDestroyed())return;
                    checking=false; address.setEnabled(true); button.setEnabled(true);
                    status.setText("Could not connect. "+(e.getMessage()==null?"Try again or change the address.":e.getMessage()));
                    if(tv())button.requestFocus();
                });
            } finally { if(c!=null){c.disconnect();} }
        },"watch-party-connect").start();
    }
    private void open(String base) {
        origin=base;
        web=new WebView(this); web.setBackgroundColor(Color.rgb(7,13,24));
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString()+" WatchPartyAndroid/1"+(tv()?" Android TV":""));
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                Uri u=r.getUrl();
                if(r.isForMainFrame()&&sameOrigin(u)&&"/index.html".equals(u.getPath())&&"wp-native-action=change-server".equals(u.getEncodedQuery())) {
                    v.post(()->{if(web==v&&!isFinishing()&&!isDestroyed())setup(false,"");}); return true;
                }
                return !sameOrigin(u);
            }
            @Override public void onReceivedSslError(WebView v,SslErrorHandler h,SslError e){h.cancel();}
            @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){
                if(r.isForMainFrame())showLoadFailure(v,"Could not open the server. Check the connection or address.");
            }
            @Override public void onReceivedHttpError(WebView v,WebResourceRequest r,WebResourceResponse e){
                if(r.isForMainFrame())showLoadFailure(v,"Server returned HTTP "+e.getStatusCode()+". Try again or change the address.");
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onShowCustomView(View v,CustomViewCallback cb){if(full!=null){cb.onCustomViewHidden();return;}full=v;fullCallback=cb;setContentView(v);}
            @Override public void onHideCustomView(){exitFullscreen();}
        });
        setContentView(web);
        // /index.html is already served by older Watch Party releases and their
        // boot routine connects to the page origin for non-root routes.
        web.loadUrl(base+"/index.html");
    }
    private void showLoadFailure(WebView v,String message){
        v.post(()->{if(web==v&&!isFinishing()&&!isDestroyed()){exitFullscreen();setup(false,message);}});
    }
    private boolean sameOrigin(Uri u){Uri a=Uri.parse(origin);return a.getScheme().equals(u.getScheme())&&a.getHost().equalsIgnoreCase(u.getHost()==null?"":u.getHost())&&port(a)==port(u);}
    private int port(Uri a){return a.getPort()!=-1?a.getPort():"https".equals(a.getScheme())?443:80;}
    private void exitFullscreen(){if(full==null)return;full=null;if(web!=null)setContentView(web);if(fullCallback!=null)fullCallback.onCustomViewHidden();fullCallback=null;}
    @Override public void onBackPressed(){
        if(full!=null){exitFullscreen();}
        else if(web!=null)new AlertDialog.Builder(this).setTitle("Watch Party")
            .setItems(new String[]{"Continue watching","Change server","Exit"},(d,i)->{if(i==1)setup(false,"");if(i==2)finish();}).show();
        else super.onBackPressed();
    }
    @Override protected void onDestroy(){
        ++attempt;
        // Network calls have finite timeouts. Invalidate callbacks after destruction.
        disposeWeb(); super.onDestroy();
    }
}
