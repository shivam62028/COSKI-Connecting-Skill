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
import org.json.*;
import java.io.*;
import java.util.Scanner;

public class MainActivity extends Activity {
    static final String SITE="https://coski-azure.vercel.app";
    final int navy=0xff14263e, orange=0xffff895f, muted=0xff50647a, white=Color.WHITE;
    FrameLayout content;
    LinearLayout header;
    WebView web;
    VideoView video;
    View fullscreenVideo;
    WebChromeClient.CustomViewCallback fullscreenCallback;
    ProgressBar bar;
    JSONArray lessons;
    SharedPreferences prefs;
    ValueCallback<Uri[]> files;
    Uri captureUri;
    boolean failed;
    String mode="online";
    int current;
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
        prefs=getSharedPreferences("practice",MODE_PRIVATE);
        try(Scanner input=new Scanner(getAssets().open("lessons.json"),"UTF-8")){
            lessons=new JSONArray(input.useDelimiter("\\A").next());
        }catch(Exception e){throw new IllegalStateException(e);}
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
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString()+" CoskiAndroid/1");
        web.addJavascriptInterface(new Object(){
            @JavascriptInterface public void setReelMode(boolean reels){
                runOnUiThread(()->{
                    if(!mode.equals("online")||web.getUrl()==null||!trusted(Uri.parse(web.getUrl())))return;
                    header.setVisibility(reels?View.GONE:View.VISIBLE);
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
                if(r.isForMainFrame()){failed=true;if(mode.equals("online"))library();}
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
        if(video!=null){video.stopPlayback();video=null;}
        mode=name;header.setVisibility(View.VISIBLE);getWindow().getDecorView().setSystemUiVisibility(0);header.removeAllViews();content.removeAllViews();bar.setVisibility(View.INVISIBLE);
        ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.wordmark);logo.setContentDescription("COSKI");
        header.addView(logo,dp(92),dp(26));
        header.addView(new Space(this),new LinearLayout.LayoutParams(0,1,1));
        if(name.equals("online"))header.addView(button("Offline lessons",0xffffe6db,v->library()));
        else {
            web.onPause();
            header.addView(button("Open portal",navy,v->online()));
        }
    }
    void online(){
        screen("online");content.addView(web,-1,-1);web.onResume();
        if(failed||web.getUrl()==null){failed=false;web.loadUrl(SITE+"/portal.html");}
    }
    LinearLayout page(String name){
        screen(name);ScrollView scroll=new ScrollView(this);scroll.setBackgroundColor(0xfff5f7fb);
        LinearLayout l=box(false);l.setPadding(dp(20),dp(16),dp(20),dp(40));
        scroll.addView(l);content.addView(scroll,-1,-1);return l;
    }
    int resource(String id,String kind){return getResources().getIdentifier(id,kind,getPackageName());}
    void library(){
        web.evaluateJavascript("document.querySelectorAll('video').forEach(v=>v.pause())",null);
        LinearLayout l=page("library");int mastered=0;
        for(int i=0;i<lessons.length();i++)if(prefs.getInt("score"+i,0)==3)mastered++;
        LinearLayout hero=box(false);rounded(hero,navy,20);hero.setPadding(dp(20),dp(20),dp(20),dp(20));
        add(hero,label("OFFLINE   /   "+mastered+" OF 6 QUIZZES ACED",12,orange,true),0);
        add(hero,label("Your pocket lessons",26,white,true),6);
        add(hero,label(failed?"You're offline. Try the portal again when connected.":"Watch, practise and test yourself. Progress stays on this device.",15,0xffdeebff,false),8);
        add(l,hero,0);
        for(int i=0;i<lessons.length();i++){
            final int index=i;JSONObject lesson=lessons.optJSONObject(i);
            LinearLayout row=box(true);row.setPadding(dp(12),dp(14),dp(12),dp(14));rounded(row,white,18);
            ImageView art=new ImageView(this);art.setImageResource(resource(lesson.optString("id"),"drawable"));
            rounded(art,Color.parseColor(lesson.optString("color")),14);row.addView(art,dp(80),dp(80));
            LinearLayout words=box(false);words.setPadding(dp(14),0,0,0);
            add(words,label(lesson.optString("name")+"   ·   "+prefs.getInt("score"+i,0)+"/3",13,muted,true),0);
            add(words,label(lesson.optString("title"),17,navy,true),4);
            row.addView(words,new LinearLayout.LayoutParams(0,-2,1));row.setOnClickListener(v->lesson(index));add(l,row,12);
        }
        add(l,button("Clear offline progress",0xffe5ecf4,v->new AlertDialog.Builder(this).setMessage("Remove all offline scores and notes on this device?")
            .setNegativeButton("Cancel",null).setPositiveButton("Remove",(d,i)->{prefs.edit().clear().apply();library();}).show()),24);
    }
    void lesson(int index){
        current=index;JSONObject item=lessons.optJSONObject(index);LinearLayout l=page("lesson");
        add(l,button("‹  All offline lessons",0xffe3ebf7,v->library()),0);
        add(l,label(item.optString("title"),26,navy,true),16);
        video=new VideoView(this);FrameLayout stage=new FrameLayout(this);stage.setBackgroundColor(navy);
        stage.addView(video,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,dp(280));lp.topMargin=dp(12);l.addView(stage,lp);
        video.setVideoURI(Uri.parse("android.resource://"+getPackageName()+"/"+resource(item.optString("id"),"raw")));
        MediaController controller=new MediaController(this);controller.setAnchorView(video);video.setMediaController(controller);
        video.setOnPreparedListener(mp->mp.seekTo(1));
        add(l,button("Play lesson",navy,v->{video.seekTo(0);video.start();}),8);
        add(l,label(item.optString("detail")+" "+item.optString("takeaway"),17,navy,false),14);
        add(l,button("Take the quiz  ·  3 questions",orange,v->quiz(0,0)),16);
        add(l,label("Try it yourself",21,navy,true),20);
        add(l,label(item.optString("challenge"),16,muted,false),8);
        EditText note=new EditText(this);note.setHint("Your private practice notes");note.setMinLines(2);
        note.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(1000)});
        note.setText(prefs.getString("note"+index,""));add(l,note,10);
        add(l,button("Save notes on this device",navy,v->{prefs.edit().putString("note"+index,note.getText().toString()).apply();toast("Saved on this device");}),8);
    }
    void quiz(int step,int score){
        LinearLayout l=page("quiz");JSONObject item=lessons.optJSONObject(current);
        add(l,label(item.optString("name"),16,muted,true),10);
        if(step==3){
            prefs.edit().putInt("score"+current,Math.max(score,prefs.getInt("score"+current,0))).apply();
            add(l,label(score==3?"Perfect score!":"Keep practising",30,navy,true),24);
            add(l,label(score+" out of 3 correct",20,muted,false),12);
            add(l,button("Try again",orange,v->quiz(0,0)),24);
            add(l,button("All lessons",navy,v->library()),10);return;
        }
        JSONArray q=item.optJSONArray("quiz").optJSONArray(step);
        add(l,label("Question "+(step+1)+" of 3",14,muted,false),20);
        add(l,label(q.optString(0),24,navy,true),12);
        LinearLayout choices=box(false);add(l,choices,12);
        JSONArray answers=q.optJSONArray(1);
        for(int i=0;i<answers.length();i++){
            final int choice=i;
            Button option=button(answers.optString(i),white,v->{
                for(int j=0;j<choices.getChildCount();j++)choices.getChildAt(j).setEnabled(false);
                boolean correct=choice==q.optInt(2);
                rounded(v,correct?0xffb8f1d4:0xffffd9cd,14);
                add(l,label(correct?"Correct!":"Answer: "+answers.optString(q.optInt(2)),17,navy,true),20);
                add(l,button(step==2?"See result":"Next question",orange,x->quiz(step+1,score+(correct?1:0))),20);
            });add(choices,option,10);
        }
    }
    void back(){
        if(fullscreenVideo!=null){exitFullscreen();return;}
        if(mode.equals("quiz"))lesson(current);
        else if(mode.equals("lesson"))library();
        else if(mode.equals("library")){if(failed)finish();else online();}
        else if(web.canGoBack())web.goBack();
        else new AlertDialog.Builder(this).setMessage("Close COSKI?")
            .setNegativeButton("Stay",null).setPositiveButton("Close",(d,i)->finish()).show();
    }
    void exitFullscreen(){
        if(fullscreenVideo==null)return;
        content.removeView(fullscreenVideo);
        fullscreenVideo=null;
        header.setVisibility(View.VISIBLE);
        getWindow().getDecorView().setSystemUiVisibility(0);
        if(fullscreenCallback!=null){fullscreenCallback.onCustomViewHidden();fullscreenCallback=null;}
        if(mode.equals("online")&&web.getParent()==null)content.addView(web,-1,-1);
    }
    public void onBackPressed(){back();}
    protected void onPause(){if(video!=null)video.pause();web.onPause();super.onPause();}
    protected void onResume(){super.onResume();if(mode.equals("online"))web.onResume();}
    protected void onDestroy(){content.removeAllViews();web.destroy();super.onDestroy();}
}
