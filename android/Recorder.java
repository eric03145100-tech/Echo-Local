package app.echolocal.notes;
import android.app.*;
import android.content.*;
import android.media.*;
import android.os.*;
import java.io.*;
import java.nio.*;

public class Recorder extends Service {
 static volatile String state="待命", current="";
 static volatile boolean running;
 volatile boolean end,paused;
 public IBinder onBind(Intent i){return null;}
 Notification notice(){
  NotificationManager m=getSystemService(NotificationManager.class);
  m.createNotificationChannel(new NotificationChannel("rec","背景錄音",NotificationManager.IMPORTANCE_LOW));
  PendingIntent stop=PendingIntent.getService(this,2,new Intent(this,Recorder.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
  return new Notification.Builder(this,"rec").setContentTitle("Echo Local · "+state)
   .setContentText("點此返回錄音控制").setSmallIcon(android.R.drawable.ic_btn_speak_now)
   .setContentIntent(PendingIntent.getActivity(this,1,new Intent(this,Main.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE))
   .setOngoing(true).addAction(new Notification.Action.Builder((android.graphics.drawable.Icon)null,"停止並儲存",stop).build()).build();
 }
 public int onStartCommand(Intent i,int flags,int id){
  String a=i==null?"stop":i.getAction();
  if(!running&&"start".equals(a)){
   state="錄音中";end=false;paused=false;
   try{startForeground(12,notice());running=true;new Thread(this::capture).start();}
   catch(Exception e){running=false;state="無法啟動，請檢查權限";stopSelf();}
  }else if(!running)stopSelf();
  else if("stop".equals(a)){end=true;state="正在儲存";}
  else if(!end&&("pause".equals(a)||"resume".equals(a))){
   paused="pause".equals(a);state=paused?"已暫停":"錄音中";startForeground(12,notice());
  }
  return START_NOT_STICKY;
 }
 static void header(RandomAccessFile f,int n)throws IOException{
  ByteBuffer b=ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN);
  b.putInt(0x46464952).putInt(n+36).putInt(0x45564157).putInt(0x20746d66).putInt(16).putShort((short)1).putShort((short)1).putInt(16000).putInt(32000).putShort((short)2).putShort((short)16).putInt(0x61746164).putInt(n);
  f.seek(0);f.write(b.array());f.seek(44L+n);
 }
 void capture(){
  PowerManager.WakeLock lock=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Echo:record");
  AudioRecord mic=null;
  try{
   lock.acquire();
   int c=AudioFormat.CHANNEL_IN_MONO,p=AudioFormat.ENCODING_PCM_16BIT;
   mic=new AudioRecord(MediaRecorder.AudioSource.MIC,16000,c,p,Math.max(32000,AudioRecord.getMinBufferSize(16000,c,p)));
   mic.startRecording();
   if(mic.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IOException();
   byte[] buf=new byte[3200];
   while(!end){
    current="Echo-"+System.currentTimeMillis()+".wav";
    int n=0;
    try(RandomAccessFile f=new RandomAccessFile(new File(getFilesDir(),current),"rw")){
     header(f,0);
     while(!end&&n<115200000){
      int k=mic.read(buf,0,buf.length);
      if(k<=0)throw new IOException();
      if(paused)continue;
      f.write(buf,0,k);n+=k;
      if(n%32000<k)header(f,n);
     }
     header(f,n);f.getFD().sync();
    }
   }
   state="已儲存";
  }catch(Exception e){state="錄音中斷，請檢查麥克風與空間";}
  finally{
   if(mic!=null)mic.release();
   if(lock.isHeld())lock.release();
   new Handler(getMainLooper()).post(()->{running=false;current="";stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();});
  }
 }
 public void onDestroy(){end=true;super.onDestroy();}
}
