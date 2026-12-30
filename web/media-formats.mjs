// File pickers on Windows, Android and iOS can supply a blank or generic MIME type.
const audio = 'aac ac3 ac4 aif aiff aifc alac amr ape au awb bwf caf dsf dss dts dtshd eac3 flac gsm iamf m4a m4b m4r mka mlp mp1 mp2 mp3 mpa mpc oga ogg oma opus qcp ra sbc shn snd spx tak thd truehd tta voc vqf w64 wav wave weba wma wv xwma'.split(' ')
const video = '3g2 3gp 3gpp 3gpp2 asf avi divx dv f4v flv gxf m2t m2ts m4v mkv mov mp4 mpe mpeg mpg mts mxf nut ogm ogv qt rm rmvb ts vob webm wmv wtv'.split(' ')
export const mediaAccept=['audio/*','video/*',...audio.concat(video).map(ext=>'.'+ext)].join(',')
export function mediaType(file){
  if(!file)return ''
  const {name='',type=''}=file
  if(/\.(?:m3u8?|mpd|pls|xspf|asx|ram)$/i.test(name)||/mpegurl|dash\+xml|scpls/i.test(type))return ''
  const ext=/\.([^.]+)$/.exec(name)?.[1].toLowerCase()
  if(audio.includes(ext))return 'audio'
  if(video.includes(ext))return 'video'
  return /^(audio|video)\//i.exec(type)?.[1].toLowerCase()||''
}
