package in.coski.learn;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.provider.MediaStore;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;

public class MainActivity extends Activity {
    static final String SITE="https://coski-azure.vercel.app";
    final int navy=0xff14263e, orange=0xffff895f, muted=0xff50647a, white=Color.WHITE;
    FrameLayout content;
    LinearLayout header;
    WebView web;
    View fullscreenVideo;
    WebChromeClient.CustomViewCallback fullscreenCallback;
    ProgressBar bar;
    ValueCallback<Uri[]> files;
    Uri captureUri;
    boolean failed;
    String mode="online";
    int dp(int n){ return Math.round(n*getResources().getDisplayMetrics().density); }
    LinearLayout box(boolean row){
        LinearLayout l=new LinearLayout(this);
        l.setOrientation(row?LinearLayout.HORIZONTAL:LinearLayout.VERTICAL);
        if(row) l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }
    void rounded(View v,int color,int radius){
        GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));v.setBackground(d);
    }
    TextView label(String text,int size,int color,boolean bold){
        TextView v=new TextView(this);v.setText(text);v.setTextSize(size);v.setTextColor(color);
        if(bold)v.setTypeface(Typeface.DEFAULT_BOLD);
        v.setLineSpacing(0,1.08f);return v;
    }
    Button button(String text,int color,View.OnClickListener action){
        Button b=new Button(this);b.setAllCaps(false);b.setTextSize(14);b.setText(text);b.setTextColor(color==navy?white:navy);
        b.setPadding(dp(12),dp(10),dp(12),dp(10));b.setMinimumHeight(dp(46));b.setMinWidth(0);
        rounded(b,color,13);b.setOnClickListener(action);return b;
    }
    void add(LinearLayout parent,View view,int gap){
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);
        lp.topMargin=dp(gap);parent.addView(view,lp);
    }
    public void onCreate(Bundle bundle){
        super.onCreate(bundle);
        LinearLayout root=box(false);
        root.setBackgroundColor(white);
        root.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;
        });
        header=box(true);header.setPadding(dp(16),dp(6),dp(12),dp(6));root.addView(header,-1,-2);
        bar=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);root.addView(bar,-1,dp(3));
        content=new FrameLayout(this);root.addView(content,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(root);
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::back);
        web=new WebView(this);
        WebSettings settings=web.getSettings();
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString()+" CoskiAndroid/2");
        web.addJavascriptInterface(new Object(){
            @JavascriptInterface public void setReelMode(boolean reels){
                runOnUiThread(()->{
                    if(!mode.equals("online")||web.getUrl()==null||!trusted(Uri.parse(web.getUrl())))return;
                    header.setVisibility(View.GONE);
                    getWindow().getDecorView().setSystemUiVisibility(reels?(5894|1024|512):0);
                });
            }
        },"CoskiApp");
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest request){
                Uri u=request.getUrl();
                if(trusted(u))return false;
                if(request.isForMainFrame()&&request.hasGesture()&&("https".equals(u.getScheme())||"mailto".equals(u.getScheme()))){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(ActivityNotFoundException e){toast("No app available to open this link.");}
                }
                return true;
            }
            public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){
                if(r.isForMainFrame()){failed=true;if(mode.equals("online"))offline();}
            }
            public void onPageFinished(WebView w,String url){CookieManager.getInstance().flush();if(mode.equals("online")&&trusted(Uri.parse(url)))w.evaluateJavascript("window.CoskiApp?.setReelMode(document.body.classList.contains('reels-active'))",null);}
        });
        web.setWebChromeClient(new WebChromeClient(){
            public void onShowCustomView(View view,CustomViewCallback callback){
                if(fullscreenVideo!=null){callback.onCustomViewHidden();return;}
                fullscreenVideo=view;fullscreenCallback=callback;
                content.removeAllViews();content.addView(view,-1,-1);
                header.setVisibility(View.GONE);
                getWindow().getDecorView().setSystemUiVisibility(5894|1024|512);
            }
            public void onHideCustomView(){exitFullscreen();}
            public void onProgressChanged(WebView w,int p){
                bar.setProgress(p);bar.setVisibility(p<100&&mode.equals("online")?View.VISIBLE:View.INVISIBLE);
            }
            public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams options){
                if(w.getUrl()==null||!trusted(Uri.parse(w.getUrl())))return false;
                if(files!=null)files.onReceiveValue(null);
                files=cb;
                try{
                    Intent pick;
                    if(options.isCaptureEnabled()){
                        ContentValues values=new ContentValues();
                        values.put(MediaStore.Video.Media.DISPLAY_NAME,"COSKI-"+System.currentTimeMillis()+".mp4");
                        values.put(MediaStore.Video.Media.MIME_TYPE,"video/mp4");
                        captureUri=getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI,values);
                        if(captureUri==null)throw new IllegalStateException("Camera storage is unavailable");
                        pick=new Intent(MediaStore.ACTION_VIDEO_CAPTURE);
                        pick.putExtra(MediaStore.EXTRA_OUTPUT,captureUri);
                        pick.putExtra(MediaStore.EXTRA_VIDEO_QUALITY,1);
                        pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    }else{
                        pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("video/mp4");
                    }
                    startActivityForResult(pick,10);
                }catch(Exception e){
                    if(captureUri!=null)getContentResolver().delete(captureUri,null,null);
                    captureUri=null;files=null;cb.onReceiveValue(null);
                    toast("Camera or gallery is unavailable.");
                }
                return true;
            }
        });
        online();
    }
    boolean trusted(Uri u){return "https".equals(u.getScheme())&&"coski-azure.vercel.app".equals(u.getHost())&&(u.getPort()==443||u.getPort()==-1);}
    protected void onActivityResult(int code,int result,Intent intent){
        super.onActivityResult(code,result,intent);
        if(code!=10||files==null)return;
        Uri uri=result==RESULT_OK?(captureUri!=null?captureUri:intent!=null?intent.getData():null):null;
        if(result!=RESULT_OK&&captureUri!=null)getContentResolver().delete(captureUri,null,null);
        captureUri=null;
        files.onReceiveValue(uri!=null&&"content".equals(uri.getScheme())?new Uri[]{uri}:null);files=null;
    }
    void toast(String msg){Toast.makeText(this,msg,Toast.LENGTH_SHORT).show();}
    void screen(String name){
        exitFullscreen();
        mode=name;header.setVisibility(name.equals("online")?View.GONE:View.VISIBLE);
        getWindow().getDecorView().setSystemUiVisibility(0);
        header.removeAllViews();content.removeAllViews();bar.setVisibility(View.INVISIBLE);
        ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.wordmark);logo.setContentDescription("COSKI");
        header.addView(logo,dp(92),dp(26));
        if(!name.equals("online"))web.onPause();
    }
    void online(){
        screen("online");content.addView(web,-1,-1);web.onResume();
        if(failed||web.getUrl()==null){failed=false;web.loadUrl(SITE+"/");}
    }
    void offline(){
        screen("offline");
        LinearLayout panel=box(false);panel.setPadding(dp(24),dp(42),dp(24),dp(24));
        add(panel,label("No internet connection",25,navy,true),0);
        add(panel,label("Connect to the internet to see videos shared by COSKI members.",16,muted,false),12);
        add(panel,button("Try again",orange,v->online()),24);
        content.addView(panel,-1,-2);
    }
    void back(){
        if(fullscreenVideo!=null){exitFullscreen();return;}
        if(mode.equals("offline")){online();return;}
        if(web.canGoBack())web.goBack();
        else new AlertDialog.Builder(this).setMessage("Close COSKI?")
            .setNegativeButton("Stay",null).setPositiveButton("Close",(d,i)->finish()).show();
    }
    void exitFullscreen(){
        if(fullscreenVideo==null)return;
        content.removeView(fullscreenVideo);
        fullscreenVideo=null;
        header.setVisibility(View.GONE);
        getWindow().getDecorView().setSystemUiVisibility(0);
        if(fullscreenCallback!=null){fullscreenCallback.onCustomViewHidden();fullscreenCallback=null;}
        if(mode.equals("online")&&web.getParent()==null)content.addView(web,-1,-1);
    }
    public void onBackPressed(){back();}
    protected void onPause(){web.onPause();super.onPause();}
    protected void onResume(){super.onResume();if(mode.equals("online"))web.onResume();}
    protected void onDestroy(){content.removeAllViews();web.destroy();super.onDestroy();}
}
