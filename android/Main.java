package app.echolocal.notes;
import android.app.Activity;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.provider.OpenableColumns;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;
public class Main extends Activity{
 static final String ROOT="https://appassets.androidplatform.net/";
 WebView view; PermissionRequest request;ValueCallback<Uri[]> picker;
 AudioPick preparing;
 File cachedAudio;
 File save; OutputStream stream;String title;volatile boolean exporting;
 public void onCreate(Bundle state){
  super.onCreate(state);view=new WebView(this);setContentView(view);
  view.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
  WebSettings s=view.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
  view.addJavascriptInterface(new Files(),"EchoFiles");
  view.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
    String u=r.getUrl().toString();
    if(r.isForMainFrame()&&(u.equals(ROOT+"index.html")||u.equals(ROOT+"lite.html")))return false;
    if(r.isForMainFrame()&&r.hasGesture()&&u.startsWith("https://")&&!u.startsWith(ROOT))try{startActivity(new Intent(Intent.ACTION_VIEW,r.getUrl()));}catch(Exception ignored){}
    return true;
   }
   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    String url=r.getUrl().toString();
    if(!url.startsWith(ROOT))return null;
    String path=r.getUrl().getPath().substring(1);
    try{
     if(path.contains(".."))throw new IOException();
     String t=path.endsWith(".js")||path.endsWith(".mjs")?"text/javascript":path.endsWith(".html")?"text/html":path.endsWith(".css")?"text/css":path.endsWith(".wasm")?"application/wasm":path.endsWith(".json")?"application/json":path.endsWith(".png")?"image/png":"application/octet-stream";
     return new WebResourceResponse(t,t.startsWith("text/")?"UTF-8":null,getAssets().open(path));
    }catch(Exception e){return new WebResourceResponse("text/plain","UTF-8",404,"Missing",null,null);}
   }
  });
  view.setWebChromeClient(new WebChromeClient(){
   public void onPermissionRequest(PermissionRequest r){
    if(!"https".equals(r.getOrigin().getScheme())||!"appassets.androidplatform.net".equals(r.getOrigin().getHost())||r.getOrigin().getPort()!=-1||!Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)||request!=null){r.deny();return;}
    if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
    else{request=r;requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},1);}
   }
   public void onPermissionRequestCanceled(PermissionRequest r){if(request==r)request=null;}
   public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(v.getUrl()==null||!v.getUrl().startsWith(ROOT)||picker!=null)return false;
    if(preparing!=null)preparing.cancel();
    picker=cb;Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE);
    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
    try{startActivityForResult(i,2);}catch(Exception e){picker=null;return false;}return true;
   }
  });
  view.loadUrl(ROOT+"index.html");
 }
 public void onRequestPermissionsResult(int c,String[] p,int[] g){
  if(c==8){if(g.length>0&&g[0]==0)control("start");else toast("需要麥克風權限");}
  if(c==1&&request!=null){if(g.length>0&&g[0]==0)request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});else request.deny();request=null;}
 }
 void toast(String s){runOnUiThread(()->Toast.makeText(this,s,Toast.LENGTH_LONG).show());}
 void control(String a){
  try{
   Intent i=new Intent(this,Recorder.class).setAction(a);
   if("start".equals(a))startForegroundService(i);else if(Recorder.running)startService(i);
  }catch(Exception e){toast("無法啟動背景錄音");}
 }
 String selected;
 void panel(){
  ArrayList<String> rows=new ArrayList<>();
  if(Recorder.running){rows.add("已暫停".equals(Recorder.state)?"繼續":"暫停");rows.add("停止並儲存");}
  else rows.add("開始背景錄音");
  String[] list=fileList();Arrays.sort(list,Collections.reverseOrder());
  for(String n:list)if(n.matches("Echo-[0-9]+[.]wav")&&!n.equals(Recorder.current))rows.add("匯出 "+n);
  new android.app.AlertDialog.Builder(this).setTitle("背景錄音 · "+Recorder.state)
   .setItems(rows.toArray(new String[0]),(d,j)->{
    String a=rows.get(j);
    if(a.startsWith("匯出 ")){
     selected=a.substring(3);
     startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("audio/wav").putExtra(Intent.EXTRA_TITLE,selected),9);
    }else if(j==1)control("stop");
    else if(a.equals("開始背景錄音")){
     String mic=android.Manifest.permission.RECORD_AUDIO;
     requestPermissions(android.os.Build.VERSION.SDK_INT>=33?new String[]{mic,"android.permission.POST_NOTIFICATIONS"}:new String[]{mic},8);
    }else control(a.equals("暫停")?"pause":"resume");
   }).setNegativeButton("關閉",null).show();
 }
 class Files{
  @JavascriptInterface public String status(){return Recorder.state;}
  @JavascriptInterface public void background(){runOnUiThread(()->panel());}
  @JavascriptInterface public synchronized boolean start(String name){
   if(exporting||stream!=null)return false;
   try{title=name.replaceAll("[^a-zA-Z0-9_.一-龥-]","_");save=File.createTempFile("export",".tmp",getCacheDir());stream=new FileOutputStream(save);return true;}catch(Exception e){return false;}
  }
  @JavascriptInterface public synchronized boolean write(String data){
   try{stream.write(android.util.Base64.decode(data,0));return true;}catch(Exception e){return false;}
  }
  @JavascriptInterface public synchronized void abort(){if(!exporting)reset();}
  @JavascriptInterface public synchronized void finish(){
   try{stream.close();stream=null;exporting=true;runOnUiThread(()->{
    try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(title.endsWith(".zip")?"application/zip":"application/octet-stream").putExtra(Intent.EXTRA_TITLE,title),3);}
    catch(Exception e){reset();toast("請安裝系統檔案管理器");}
   });}catch(Exception e){reset();}
  }
 }
 synchronized void reset(){try{if(stream!=null)stream.close();}catch(Exception ignored){}if(save!=null)save.delete();save=null;stream=null;exporting=false;}
 // Some document providers hand out an unsized pipe. WebView's File.slice()
 // needs a length and random access to find the M4A index at the end.
 static void discardAudio(File file){
  if(file!=null){file.delete();file.getParentFile().delete();}
 }
 static boolean swept;
 static synchronized void clearOldPicks(File cache){
  if(swept)return;
  swept=true;
  // A process kill can skip onDestroy. Only remove our own abandoned memo copies.
  File[] dirs=cache.listFiles(f->f.getName().matches("echo-memo-[a-f0-9-]{36}"));
  if(dirs!=null)for(File dir:dirs){
   File[] items=dir.listFiles(f->f.getName().toLowerCase(Locale.ROOT).endsWith(".m4a"));
   if(items!=null)for(File f:items)f.delete();
   dir.delete();
  }
 }
 class AudioPick implements Runnable {
  final Uri uri;
  final ValueCallback<Uri[]> callback;
  final CancellationSignal signal=new CancellationSignal();
  volatile InputStream reading;
  File copy;
  android.app.AlertDialog progress;
  AudioPick(Uri uri,ValueCallback<Uri[]> cb){this.uri=uri;callback=cb;}
  void start(){
   preparing=this;
   view.postDelayed(()->{
    if(preparing!=this||isFinishing()||isDestroyed())return;
    progress=new android.app.AlertDialog.Builder(Main.this).setMessage("正在開啟所選檔案…")
     .setNegativeButton("取消",(d,w)->cancel()).setOnCancelListener(d->cancel()).show();
   },700);
   new Thread(this,"Echo audio picker").start();
  }
  void cancel(){
   if(preparing!=this)return;
   preparing=null;
   if(progress!=null)progress.dismiss();
   new Thread(()->{
    signal.cancel();
    InputStream in=reading;
    if(in!=null)try{in.close();}catch(IOException ignored){}
   }).start();
   callback.onReceiveValue(null);
  }
  Uri prepare() throws IOException {
   ContentResolver resolver=getContentResolver();
   String name=null;
   long length=-1;
   String[] columns={OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
   try(Cursor c=resolver.query(uri,columns,null,null,null,signal)){
    if(c!=null&&c.moveToFirst()){
     int n=c.getColumnIndex(columns[0]),s=c.getColumnIndex(columns[1]);
     if(n>=0)name=c.getString(n);
     if(s>=0&&!c.isNull(s))length=c.getLong(s);
    }
   }catch(IllegalArgumentException|UnsupportedOperationException ignored){return uri;}
   if(name==null||name.isEmpty()){
    String type=resolver.getType(uri);
    if(!"audio/mp4".equals(type)&&!"audio/x-m4a".equals(type))return uri;
    name="錄音.m4a";
   }
   if(!name.toLowerCase(Locale.ROOT).endsWith(".m4a"))return uri;
   try(AssetFileDescriptor fd=resolver.openAssetFileDescriptor(uri,"r",signal)){
    if(fd==null)throw new IOException();
    if(length>0&&fd.getStartOffset()==0&&fd.getParcelFileDescriptor().getStatSize()==length)return uri;
    signal.throwIfCanceled();
    File dir=new File(getCacheDir(),"echo-memo-"+UUID.randomUUID());
    name=name.replaceAll("[/\\\\\\p{Cntrl}]","_");
    if(name.length()>80)name="錄音.m4a";
    if(!dir.mkdir())throw new IOException();
    copy=new File(dir,name);
    long size=0,limit=dir.getUsableSpace()-16L*1024*1024;
    try(InputStream in=fd.createInputStream();OutputStream out=new FileOutputStream(copy)){
     reading=in;
     byte[] buf=new byte[128*1024];
     while(true){
      signal.throwIfCanceled();
      int n=in.read(buf);
      if(n<0)break;
      if(n==0)throw new IOException();
      size+=n;
      if(size>limit)throw new IOException();
      out.write(buf,0,n);
     }
    }finally{reading=null;}
    if(size==0||(length>0&&size!=length))throw new IOException();
   }
   // Only this private copy goes to the picker callback. No file URL navigation.
   return Uri.fromFile(copy);
  }
  public void run(){
   Uri result;
   try{clearOldPicks(getCacheDir());result=prepare();}catch(Exception e){result=null;}
   final Uri chosen=result;
   runOnUiThread(()->{
    if(preparing!=this){discardAudio(copy);return;}
    preparing=null;
    if(progress!=null)progress.dismiss();
    if(chosen==null||isFinishing()||isDestroyed()||view.getUrl()==null||!view.getUrl().startsWith(ROOT)){
     discardAudio(copy);
     callback.onReceiveValue(null);
     if(!isFinishing()&&!isDestroyed())toast("無法開啟檔案。請先下載到裝置，確認可用空間後再試。");
     return;
    }
    discardAudio(cachedAudio);cachedAudio=copy;
    callback.onReceiveValue(new Uri[]{chosen});
   });
  }
 }
 protected void onDestroy(){
  if(preparing!=null)preparing.cancel();
  if(picker!=null){picker.onReceiveValue(null);picker=null;}
  discardAudio(cachedAudio);
  super.onDestroy();
 }
 protected void onActivityResult(int c,int result,Intent data){
  super.onActivityResult(c,result,data);
  if(c==2&&picker!=null){
   ArrayList<Uri> files=new ArrayList<>();
   if(result==RESULT_OK&&data!=null){
    if(data.getClipData()!=null)for(int j=0;j<data.getClipData().getItemCount();j++)files.add(data.getClipData().getItemAt(j).getUri());
    else if(data.getData()!=null)files.add(data.getData());
   }
   ValueCallback<Uri[]> cb=picker;picker=null;
   for(Uri uri:files)if(uri==null||!"content".equals(uri.getScheme())||uri.getAuthority()==null){
    cb.onReceiveValue(null);return;
   }
   if(files.size()==1)new AudioPick(files.get(0),cb).start();
   else cb.onReceiveValue(files.isEmpty()?null:files.toArray(new Uri[0]));
  }
  if(c==9&&result==RESULT_OK&&data!=null&&selected!=null){
   String name=selected;
   new Thread(()->{
    try(InputStream in=openFileInput(name);OutputStream out=getContentResolver().openOutputStream(data.getData(),"w")){
     byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)out.write(b,0,n);out.flush();
    }catch(Exception e){toast("匯出失敗");return;}
    toast("已匯出，可用「匯入檔案」開啟");
   }).start();
  }
  if(c==3){
   if(result!=RESULT_OK||data==null){reset();return;}
   new Thread(()->{
    try(InputStream in=new FileInputStream(save);OutputStream out=getContentResolver().openOutputStream(data.getData(),"w")){
     byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)out.write(b,0,n);out.flush();
    }catch(Exception e){toast("寫入失敗，請檢查儲存空間");return;}finally{reset();}
    toast("已寫入所選位置");
   }).start();
  }
 }
 public void onBackPressed(){new android.app.AlertDialog.Builder(this).setMessage("離開將中斷頁內錄音。背景服務可繼續運行。確定離開？").setPositiveButton("離開",(d,w)->finish()).setNegativeButton("取消",null).show();}
}
